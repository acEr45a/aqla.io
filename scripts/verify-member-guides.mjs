import { chromium } from "playwright";
import assert from "node:assert/strict";
import { openSyntheticMember, origin } from "./member-browser-fixture.mjs";

const browser = await chromium.launch();
try {
  for (const width of [320, 1366]) {
    const { page, errors } = await openSyntheticMember(browser, width);
    page.setDefaultNavigationTimeout(60000);
    const role = (type, name) => page.getByRole(type, { name, exact: true }).first();
    async function heading(name) {
      await role("heading", name).waitFor();
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name);
    }
    await page.goto(origin + "/protocol");
    await heading("No active plan");
    await role("link", "Explore protocols").click();
    await heading("Protocol families");
    for (const path of ["/science", "/evidence-library"]) {
      await page.goto(origin + path);
      await heading("Evidence library");
    }
    for (const name of ["Cognitive tests", "Lifestyle factors"]) {
      const tab = role("button", name);
      await tab.click();
      assert.equal(await tab.getAttribute("aria-pressed"), "true");
    }
    await page.goto(origin + "/settings");
    await page.locator("#daily_reminder").waitFor();
    // Simulate another tab saving an unrelated preference after initial load.
    await page.evaluate(async () => {
      const { supabase } = await import("/src/lib/supabase.js");
      const from = supabase.from.bind(supabase);
      const id = (await supabase.auth.getUser()).data.user.id;
      window.prefs = { preserve: true };
      supabase.from = table => table !== "profiles" ? from(table) : {
        select() { return this; },
        eq() { return this; },
        update({ preferences }) { window.prefs = preferences; return this; },
        maybeSingle() { return { data: { id, preferences: window.prefs } }; },
      };
    });
    await page.locator("#daily_reminder").click();
    await page.getByText("Saved", { exact: true }).first().waitFor();
    assert.equal(await page.evaluate(() => window.prefs.preserve), true);
    await role("link", "Account management").click();
    await heading("Your account");
    await page.locator("#display_name").fill("Fixture");
    await role("button", "Save profile").click();
    await page.waitForFunction(() => window.prefs.display_name === "Fixture");
    assert.equal(await page.evaluate(() => window.prefs.preserve), true);
    await page.goto(origin + "/help-center");
    await heading("Help Center");
    await page.locator("summary").filter({ hasText: "Report an issue" }).click();
    await page.locator("#issue-detail").waitFor();
    assert(await role("button", "Submit report").isDisabled());
    assert.deepEqual(errors, []);
    await page.close();
    console.log("Member guides passed at", width);
  }
} finally {
  await browser.close();
}
