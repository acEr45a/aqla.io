// Run against local Vite. The fixture blocks external connections and all writes.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { openSyntheticMember, origin } from "./member-browser-fixture.mjs";

const browser = await chromium.launch();
try {
  for (const width of [1366, 320]) {
    const { page, errors } = await openSyntheticMember(browser, width, { role: "admin" });
    const button = name => page.getByRole("button", { name, exact: true });
    const visible = text => page.getByText(text).first().waitFor();
    await page.addInitScript(() => {
      localStorage.setItem("aqla_admin_device_id", "fixture-device");
      window.accessTest = { mail: [], calls: [], allow: true };
    });
    await page.goto(origin + "/admin", { timeout: 60000 });
    await button("Send code").waitFor();
    await page.evaluate(async () => {
      const { supabase } = await import("/src/lib/supabase.js");
      const invoke = supabase.functions.invoke.bind(supabase.functions);
      const from = supabase.from.bind(supabase);
      window.results = [null, { sent: true, email_dispatched: false }, "limit", { sent: true }];
      window.mail = [];
      window.log = [{ id: "unknown" }, { id: "old", status: "delivered" }];
      supabase.functions.invoke = async (name, options) => {
        if (!["send-email", "sendAdminOtp"].includes(name)) return invoke(name, options);
        if (name === "send-email") window.mail.push(options.body);
        const data = window.results.shift();
        if (data === "limit") return { error: { context: { status: 429 } } };
        if (data === "offline") throw new Error("Network unavailable");
        return { data };
      };
      supabase.from = table => table !== "email_digests" ? from(table) : {
        select() { return this; },
        order() { return this; },
        limit() { return window.readFailure ? { error: {} } : { data: [...window.log] }; },
        insert([row]) {
          if (window.writeFailure) return { error: {} };
          window.log.unshift({ id: String(window.log.length), ...row });
          return { error: null };
        },
      };
    });
    for (const message of [/Could not confirm/, /Could not confirm/, /Please wait/]) {
      await button("Send code").click();
      await visible(message);
      assert.equal(await page.getByPlaceholder("000000").count(), 0);
    }
    await button("Send code").click();
    await page.getByPlaceholder("000000").fill("123456");
    await button("Enter admin console").click();
    await button("Emails").click();
    await visible("Unknown");
    assert.doesNotMatch(await page.locator("body").innerText(), /user@aqla.io|Invalid Date/);
    await button("Paste registration email").click();
    const subject = page.getByPlaceholder("Subject", { exact: true });
    await page.getByText(/Send to all members/).click();
    const send = button("Send email");
    const accepted = { success: true, sent_count: 1 };
    for (const result of [null, "offline", { success: true }, { ...accepted, sent_count: 0 }, { ...accepted, success: false }]) {
      await page.evaluate(value => window.results.push(value), result);
      await send.click();
      await visible(/Could not confirm the send/);
      assert.equal(await subject.inputValue(), "Welcome to AQLA");
      assert.equal(await page.evaluate(() => window.log.length), 2);
    }
    await page.evaluate(value => window.results.push(value), { ...accepted, errors: ["private@example.invalid"] });
    await send.click();
    await visible(/Some addresses failed/);
    assert.equal(await subject.inputValue(), "Welcome to AQLA");
    assert.equal(await page.evaluate(() => window.log[0].status), "partial");
    assert.doesNotMatch(await page.locator("body").innerText(), /private@example.invalid/);
    // A different draft simulates a new send, not a retry to the same audience.
    await subject.fill("Second draft");
    await page.evaluate(value => window.results.push(value), accepted);
    await send.click();
    await visible(/Accepted by the provider for 1 address/);
    assert.equal(await subject.inputValue(), "");
    assert.equal(await page.evaluate(() => window.log[0].status), "accepted");
    await button("Paste registration email").click();
    await page.getByText(/Send to all members/).click();
    await page.evaluate(value => {
      window.writeFailure = window.readFailure = true;
      window.results.push(value);
    }, accepted);
    await send.click();
    await visible(/email log could not be updated/);
    await visible("Email log unavailable.");
    assert.equal(await page.evaluate(() => window.mail.length), 8);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    assert.deepEqual(errors, []);
    console.log("Admin OTP, manual email, partial acceptance and log failures passed", width);
    await page.close();
  }
} finally {
  await browser.close();
}
