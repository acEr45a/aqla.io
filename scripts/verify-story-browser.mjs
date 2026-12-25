// Exercise the actual Story interface, client, and review-only database draft.
// No real sign-in. PGlite is in process, has one DB connection, and is discarded.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { origin as base, openSyntheticMember } from "./member-browser-fixture.mjs";
if (process.argv.length > 2 || process.env.STORY_DATABASE_URL)
  throw new Error("This isolated test does not accept database URLs or CLI arguments.");
const modulePath = process.env.STORY_PGLITE_MODULE;
const { PGlite } = await import(modulePath ? pathToFileURL(modulePath).href : "@electric-sql/pglite");
const errors = [];
const db = new PGlite();
const userId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
let failWrite = false,
  failedRead = false,
  afterWrite = false;
const operations = [];
let b, p;
try {
  await db.exec(`create role anon nologin; create role authenticated nologin; create role service_role nologin;
    create schema auth; create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid$$;
    grant usage on schema auth, public to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;`);
  await db.exec(await readFile(new URL("../docs/story/schema.draft.sql", import.meta.url), "utf8"));
  await db.query("insert into auth.users(id) values ($1)", [userId]);
  async function enter() {
    await db.exec("set role authenticated");
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [userId]);
  }
  await enter();
  b = await chromium.launch();
  const connect = async (width = 1366) => {
    const { page, errors: localErrors } = await openSyntheticMember(b, width);
    errors.push(localErrors);
    await page.exposeFunction("storyRPC", async (name, { operation, payload }) => {
      assert.equal(name, "aqla_story");
      operations.push(operation);
      if (operation === "recovery" && failWrite) {
        failWrite = false;
        return { error: { message: "Simulated failed write" } };
      }
      if (operation === "get" && failedRead) {
        return { error: { message: "Simulated failed read" } };
      }
      try {
        const snapshot = (
          await db.query("select public.aqla_story($1,$2::jsonb) as snapshot", [
            operation,
            JSON.stringify(payload),
          ])
        ).rows[0].snapshot;
        if (operation === "recovery" && afterWrite) {
          afterWrite = false;
          return { error: { message: "Reply lost" } };
        }
        return { data: snapshot, error: null };
      } catch (e) {
        return { error: { code: e.code, message: e.message } };
      }
    });
    return page;
  };
  const button = (p, name) => p.getByRole("button", { name, exact: true });
  const dock = (p, name) => p.locator(".mind-dock").getByRole("button", { name, exact: true });
  const click = async (p, name) => dock(p, name).click();
  const events = (p) => p.locator(".mind-event-list button");
  const ready = async (p, n) => {
    await dock(p, n).waitFor();
    await p.waitForFunction(() => !!document.querySelector(".mind-dock button.cog-button:enabled"));
  };
  const waitCount = async (p, n) =>
    p.waitForFunction((n) => document.querySelectorAll(".mind-event-list button").length === n, n);

  const recovery = async (p, kind) => {
    await p.locator(".mind-recovery-button").click();
    await button(p, kind).click();
    await ready(p, "Start session");
  };
  const label = "Test reading session";
  p = await connect();
  await p.goto(base + "/start");
  await p.fill("#story-session-label", label);
  await p.locator(".story-onboarding-durations label").first().click();
  await button(p, "Prepare my session").click();
  await ready(p, "Start session");
  assert.equal(p.url(), base + "/mind");
  assert.equal(await p.inputValue(".mind-label input"), label);
  assert.equal(await p.inputValue(".mind-duration select"), "25");
  await button(p, "Go to timer").click();
  assert.ok(await p.locator(".mind-dock").evaluate((el) => el === document.activeElement));
  assert.ok(operations.every((v) => v === "get"));
  await click(p, "Start session");
  await ready(p, "Pause");
  assert.equal(await p.locator(".mind-status").count(), 0);
  assert.equal(await p.locator(".mind-pose").count(), 0);
  // A throttled or busy browser can skip a displayed second.
  await p.waitForFunction(() => {
    const clock = document.querySelector('[role="timer"]')?.getAttribute("aria-label");
    const seconds = /^24 minutes (\d+) seconds remaining$/.exec(clock || "")?.[1];
    return seconds != null && Number(seconds) <= 58;
  });
  await click(p, "Pause");
  await ready(p, "Resume");
  await p.reload();
  await ready(p, "Resume");
  const q = await connect(390);
  await q.goto(base + "/mind");
  await ready(q, "Resume");
  await click(q, "Resume");
  await ready(q, "Pause");
  await p.evaluate(() => window.dispatchEvent(new Event("online")));
  await ready(p, "Pause");
  await click(p, "Finish & save");
  await ready(p, "Start session");
  await waitCount(p, 1);
  await recovery(p, "Break");
  await waitCount(p, 2);
  assert.match(
    await p.locator(".mind-timeline .mind-section-heading").innerText(),
    /1 session · \d+ sec active · 1 recovery entry/,
  );
  await p.reload();
  await waitCount(p, 2);
  await q.close();
  await p.close();
  p = await connect(320);
  await p.goto(base + "/mind");
  await waitCount(p, 2);
  assert.ok((await events(p).allTextContents()).some((t) => t.includes(label)));
  console.log("PASS restored once new browser, start pause resume finish and Break, 2nd client, reconnect");

  await events(p).last().click();
  await waitCount(p, 1);
  await button(p, "All regions").click();
  await waitCount(p, 2);
  await button(p, "Baseline").click();
  await p.waitForSelector(".mind-baseline");
  await button(p, "Story").click();
  await waitCount(p, 2);
  await p.locator(".mind-label input").fill("s".repeat(80));
  await click(p, "Start session");
  await ready(p, "Pause");
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 320);

  await click(p, "Discard");
  await button(p, "Keep session").click();
  await click(p, "Discard");
  await button(p, "Discard session").click();
  await ready(p, "Start session");
  await waitCount(p, 2);
  failWrite = true;
  await recovery(p, "Water");
  await p.locator(".mind-workspace [role=alert]").waitFor();

  await waitCount(p, 2);
  assert.match(await p.locator(".mind-workspace [role=alert]").innerText(), /confirm the change/);
  console.log("PASS error survived refresh");
  await recovery(p, "Water");
  await waitCount(p, 3);
  assert.equal(await p.locator(".mind-workspace [role=alert]").count(), 0);
  afterWrite = true;
  await recovery(p, "Daylight");
  await waitCount(p, 4);
  assert.match(await p.locator(".mind-workspace [role=alert]").innerText(), /confirm the change/);
  console.log("PASS lost reply shown, event restored once");
  await p.reload();
  await waitCount(p, 4);
  failedRead = true;
  await p.evaluate(() => window.dispatchEvent(new Event("online")));
  await p.waitForSelector(".mind-dock-note");
  assert.ok(await dock(p, "Start session").isDisabled());
  failedRead = false;
  await button(p, "Refresh records").click();
  await waitCount(p, 4);
  await p.selectOption(".mind-duration select", "25");
  await click(p, "Start session");
  await ready(p, "Pause");
  await db.exec(
    `reset role;update public.story_sessions set started_at=started_at-interval '26 minutes' where status='running';update public.story_session_segments set started_at=started_at-interval '26 minutes' where ended_at is null;`,
  );
  await enter();
  await p.reload();
  await ready(p, "Finish & save");
  await p.getByText("Time reached.", { exact: false }).first().waitFor();
  await waitCount(p, 4);
  assert.equal(await dock(p, "Pause").count(), 0);
  await click(p, "Finish & save");
  await waitCount(p, 5);
  await ready(p, "Start session");
  assert.equal(await p.locator(".mind-workspace [role=alert]").count(), 0);
  assert.match(await events(p).first().innerText(), /25 min/);
  assert.deepEqual(errors.flat(), []);
  await p.locator(".mind-label input").fill("X".repeat(80));
  await click(p, "Start session");
  await ready(p, "Pause");
  await click(p, "Finish & save");
  await waitCount(p, 6);
  await events(p).first().click();
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 320);

  await p.locator(".mind-header-controls").getByText("7 days").click();
  await ready(p, "Start session");
  await p.locator(".mind-header-controls").getByText("30 days").click();
  await ready(p, "Start session");
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 320);
  assert.deepEqual(errors.flat(), []);
  assert.equal(operations.filter((v) => v === "finish").length, 3);
  console.log("PASS deadline capped at 25 min, recovery, discard, long labels and retry");
} finally {
  await b?.close();
  await db.close();
}
