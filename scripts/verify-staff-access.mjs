import assert from "node:assert/strict";
import { chromium } from "playwright";
import { openSyntheticMember, origin } from "./member-browser-fixture.mjs";
const b = await chromium.launch();
async function open(role, path, settings = {}) {
  const { page, errors } = await openSyntheticMember(
    b,
    role === "admin" ? 1366 : 390,
    { role },
  );
  page.errors = errors;
  await page.addInitScript((opts) => {
    localStorage.setItem("aqla_admin_device_id", "fixture-device");
    window.accessTest = {
      mail: [],
      calls: [],
      resume: [],
      allow: true,
      ...opts,
    };
  }, settings);
  await page.goto(origin + path);
  return page;
}
async function close(p) {
  assert.deepEqual(p.errors, []);
  await p.close();
}
async function denied(p, guest = false) {
  await p.waitForURL(
    (url) => url.pathname === (guest ? "/login" : "/dashboard"),
  );
  await p.locator("h1").first().waitFor();
  assert.equal(await p.getByText("Verify it's you").count(), 0);
  assert.equal(await p.locator('a[href="/admin"],a[href="/inbox"]').count(), 0);
  const status = await p.evaluate(() => ({
    mail: window.accessTest.mail,
    calls: window.accessTest.calls.filter((x) =>
      ["verifyAdminAccess", "sendAdminOtp", "send-email"].includes(x),
    ),
  }));
  assert.deepEqual(status, { calls: [], mail: [] });
  await close(p);
}
async function code(p) {
  await p.getByRole("button", { name: "Send code", exact: true }).click();
  await p.getByPlaceholder("000000").fill("123456");
  await p.getByRole("button", { name: "Enter admin console" }).click();
}
try {
  for (const role of ["guest", "user", "clinician"]) {
    for (const path of ["/inbox", "/admin", "/super-admins"])
      await denied(await open(role, path), role === "guest");
    console.log("Denied before mailbox or OTP", role);
  }
  await denied(await open("admin", "/inbox", { noRole: true }));
  const slow = await open("admin", "/inbox", { delayProfile: true });
  await slow.waitForFunction(() => window.accessTest.resume.length > 0);
  await slow.evaluate(() => window.switchAccount(1));
  await slow.evaluate(() => window.accessTest.resume.forEach((f) => f()));
  await denied(slow);
  for (const role of ["admin", "super_admin"]) {
    const p = await open(role, "/inbox");
    await p.getByText("Verify it's you").waitFor();
    assert.deepEqual(await p.evaluate(() => window.accessTest.mail), []);
    await code(p);
    await p.waitForFunction(() => window.accessTest.mail.includes("subscribe"));
    await p.evaluate(() => window.switchAccount(1));
    await p.waitForURL("**/dashboard");
    await p.waitForFunction(() =>
      window.accessTest.mail.includes("unsubscribe"),
    );
    assert.equal(await p.getByText("0 conversations").count(), 0);
    await close(p);
    const a = await open(role, "/super-admins", { trusted: true });
    await a.waitForURL("**/admin");
    await a.waitForFunction(() =>
      window.accessTest.calls.includes("verifyAdminAccess"),
    );
    await a.getByRole("heading", { name: "AQLA Backend Manager" }).waitFor();
    await a.getByRole("button", { name: "Emails", exact: true }).click();
    await a.waitForFunction(() => window.accessTest.mail.includes("subscribe"));
    await a.evaluate(() => window.switchAccount(null));
    await a.waitForURL("**/login**");
    await a.waitForFunction(() =>
      window.accessTest.mail.includes("unsubscribe"),
    );
    await close(a);
    console.log("Staff OTP, switch and trusted flow", role);
  }
  for (const trusted of [true, false]) {
    const p = await open("admin", "/inbox", { trusted, delay: true });
    if (!trusted) await code(p);
    await p.waitForFunction(() => window.accessTest.resume.length > 0);
    await p.evaluate(() => window.switchAccount(1));
    await p.waitForURL("**/dashboard");
    await p.evaluate(() => window.accessTest.resume.forEach((fn) => fn()));
    await p.evaluate(() => window.switchAccount(0));
    await p.evaluate(() => {
      window.accessTest.trusted = false;
      window.accessTest.delay = false;
    });
    await p.locator('a[href="/inbox"]').first().click();
    await p.getByText("Verify it's you").waitFor();
    assert.deepEqual(await p.evaluate(() => window.accessTest.mail), []);
    await close(p);
  }
  const reject = await open("admin", "/inbox", { trusted: true, allow: false });
  await reject.getByText("Verify it's you").waitFor();
  assert.deepEqual(await reject.evaluate(() => window.accessTest.mail), []);
  await close(reject);
  console.log(
    "Late verification, missing roles, delayed profile and failed trust passed",
  );
} finally {
  await b.close();
}
