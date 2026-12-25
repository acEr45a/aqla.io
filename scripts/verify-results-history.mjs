import assert from "node:assert/strict";
import { chromium } from "playwright";
import { openSyntheticMember, origin } from "./member-browser-fixture.mjs";

const browser = await chromium.launch();
try {
  for (const width of [320, 1366]) {
    const { page, errors } = await openSyntheticMember(browser, width);
    await page.goto(origin + "/progress");
    await page.getByText("No complete check-ins in this period.").waitFor();
    await page.getByText("No task results with usable measurements to show.").waitFor();
    const link = name => page.getByRole("link", { name, exact: true });
    const button = name => page.getByRole("button", { name, exact: true });
    await link("Reports and plans").click();
    await page.getByText("No reports yet.").waitFor();
    await page.evaluate(async () => {
      const { supabase } = await import("/src/lib/supabase.js");
      const original = supabase.from;
      const owner = (await supabase.auth.getUser()).data.user.id;
      window.mode = "fail";
      supabase.from = table => {
        const rows = {
          email_digests: [
            { kind: "manual", subject: "Manual mail", sent_date: "2025-01-08" },
            { kind: "weekly", subject: "Week A", period_key: "week-2025-01-01", sent_date: "2025-01-08" },
          ],
          pdf_archives: [{ kind: "daily", title: "Daily A", date: "2025-01-02" }],
          daily_check_ins: ["01", "02", "07", "08"].map(day => ({
            date: "2025-01-" + day, clarity: 6, energy: 7, sleep_quality: 6,
            stress: day === "07" && window.mode === "partial" ? null : 3,
          })),
          cognitive_tests: [], game_sessions: [], health_profiles: [],
        }[table];
        if (!rows) return original(table);
        const query = {
          select() { return query; }, order() { return query; }, limit() { return query; },
          eq() { return query; }, gte() { return query; }, lt() { return query; }, lte() { return query; },
          then(resolve) {
            const data = rows.map(row => ({ ...row, created_by_id: window.mode === "other" ? "other" : owner }));
            resolve({ data, count: data.length, error: window.mode === "fail" ? {} : null });
          },
        };
        return query;
      };
    });
    await link("← Results").click();
    await page.getByText(/load your check-ins/).waitFor();
    await page.getByText(/load your task results/).waitFor();
    await page.evaluate(() => { window.mode = "other"; });
    await link("Reports and plans").click();
    await button("Retry").waitFor();
    await page.evaluate(() => { window.mode = "partial"; });
    await button("Retry").click();
    await button("Download PDF for Week A").click();
    await page.getByText(/This period needs at least three/).waitFor();
    assert.equal(await page.getByText("Manual mail").count(), 0);
    await page.evaluate(() => { window.mode = "complete"; });
    for (const [name, file] of [["Week A", "AQLA-Weekly-Report-2025-01-01.pdf"], ["Daily A", "AQLA-Daily-Plan-2025-01-02.pdf"]]) {
      const waiting = page.waitForEvent("download");
      await button("Download PDF for " + name).click();
      const download = await waiting;
      assert.equal(download.suggestedFilename(), file);
      assert.equal(await download.failure(), null);
      await download.delete();
    }
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await link("← Results").click();
    await link("Experiment history").click();
    await page.waitForURL(origin + "/mind#experiments");
    await page.locator("#experiments").waitFor();
    assert.deepEqual(errors, []);
    console.log(width, "Results, History, retry, ownership, period checks and PDF downloads passed");
    await page.close();
  }
} finally {
  await browser.close();
}
