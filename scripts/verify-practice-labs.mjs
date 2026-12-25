import assert from "node:assert/strict";
import { chromium } from "playwright";
import { openSyntheticMember, origin } from "./member-browser-fixture.mjs";

const browser = await chromium.launch();
try {
  for (const width of [320, 1366]) {
    const { page, errors } = await openSyntheticMember(browser, width);
    const button = name => page.getByRole("button", { name, exact: true });
    await page.clock.install();
    await page.goto(origin + "/toolkit");
    await button("Respond").waitFor();
    for (const choice of ["Respond", "Hold", "Respond", "Hold", "Respond", "Respond"])
      await button(choice).press("Enter");
    assert.deepEqual(await page.locator("main dl dd").allTextContents(), ["0 of 2", "0 of 4"]);
    await button("Try again").click();
    assert(await button("Respond").evaluate(el => document.activeElement === el));
    await button("Try timed demo").click();
    await page.getByRole("dialog").waitFor();
    await page.keyboard.press("Escape");
    await page.getByRole("dialog").waitFor({ state: "hidden" });
    await page.getByRole("link", { name: "Try the arrow experiment" }).click();
    await button("Start practice").waitFor();
    await page.goto(origin + "/toolkit");
    await page.evaluate(async () => {
      const { supabase } = await import("/src/lib/supabase.js");
      const original = supabase.from;
      window.attempts = [];
      let fail = true;
      supabase.from = table => table !== "cognitive_tests" ? original(table) : {
        select() { return this; }, eq() { return this; },
        order() {
          if (fail) { fail = false; return { error: {} }; }
          return { data: window.attempts };
        },
        insert(row) { window.attempts.push(row); return { error: null }; },
      };
    });
    await page.getByRole("link", { name: "Open practice tasks" }).click();
    await button("Reload results").click();
    await page.getByText("No saved task results yet.").waitFor();
    assert.equal(await button("Start").count(), 7);
    for (let i=0; i<7; i++) {
      await button("Start").nth(i).click();
      await button("Exit test").click();
    }
    assert.equal(await page.evaluate(() => window.attempts.length), 0);
    for (let i=0; i<2; i++) {
      await (i ? button("Retake") : button("Start").last()).click();
      await button("Start timer").click();
      const input = page.getByRole("textbox");
      for (const word of ["otter", "Otter", "cat"]) {
        await input.fill(word);
        await button("Add").click();
      }
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      for (let n=0; n<60; n++) await page.clock.fastForward(1000);
      await button("Retake").waitFor();
      await page.getByText(/2 distinct entries/).waitFor();
      const rows = await page.evaluate(() => window.attempts);
      assert.equal(rows.length, i+1);
      assert.deepEqual(rows[i].raw_results, {count: 2});
    }
    assert.deepEqual(errors, []);
    console.log(width, "Labs, seven task exits, retry, duplicate words and two count-only saves passed");
    await page.close();
  }
} finally {
  await browser.close();
}
