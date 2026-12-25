// Local Vite integration test. Keep the actual AuthProvider, router and member
// views. Replace the Supabase module before it can initialize any connection.
import { chromium } from "playwright";
import assert from "node:assert/strict";

import { origin, openSyntheticMember } from "./member-browser-fixture.mjs";
const browser = await chromium.launch();
const results = [];
try {
  for (const route of ["/mind", "/trust"]) {
    const { page, errors } = await openSyntheticMember(browser);
    await page.goto(origin + route);
    const dialog = page.getByRole("alertdialog");
    if (route === "/mind") {
      await page.getByText("Private timer A").waitFor();
      await page.getByText("Private event A").waitFor();
      await page
        .getByText(/Private baseline A/)
        .first()
        .waitFor();
      await page.getByRole("button", { name: "Discard", exact: true }).click();
      await dialog.waitFor();
      await page.evaluate(() => {
        window.delayA = true;
        window.dispatchEvent(new Event("online"));
      });
      await page.waitForFunction(() => !!window.releaseA);
    } else {
      await page.getByRole("button", { name: "Review deletion" }).click();
      await dialog.waitFor();
    }
    const before = await page.evaluate(() => window.testWrites.length);
    await page.evaluate(() => window.switchAccount(0));
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
    assert.ok(await dialog.isVisible(), "Refreshing the same account should preserve its dialog");
    await page.evaluate(() => window.switchAccount(1));
    await page.getByText("member1@example.invalid", { exact: true }).first().waitFor();
    await dialog.waitFor({ state: "detached" });
    const pageText = () => page.locator("body").innerText();
    const result = {
      route,
      closed: !(await dialog.count()),
      sidebarUpdated: (await pageText()).includes("member1@example.invalid"),
    };
    if (route === "/mind") {
      await page.waitForFunction(() => !!window.failB);
      result.clearedWhileLoading = !(await pageText()).includes("Private ");
      await page.evaluate(() => window.releaseA());
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      );
      result.clearedAfterStaleResponse = !(await pageText()).includes("Private ");
      await page.evaluate(() => window.failB());
      await page.getByText("Session and recovery history unavailable.").waitFor();
      result.failedSafely =
        (await pageText()).includes("Session and recovery history unavailable.") && !(await pageText()).includes("Private ");
      await page.getByRole("button", { name: "Baseline", exact: true }).click();
      await page.locator(".mind-baseline").waitFor();
      result.baselineCleared = !(await pageText()).includes("Private baseline A");
    }
    assert.equal(await page.evaluate(() => window.testWrites.length), before, "Switching must not repeat writes");
    const writes = await page.evaluate(() => window.testWrites.filter(([table]) => table !== "site_visits"));
    assert.deepEqual(writes, []);
    assert.deepEqual(errors, []);
    await page.close();
    results.push(result);
    console.log("Synthetic switch", result);
  }
  assert.ok(
    results.every((row) => Object.values(row).every(Boolean)),
    "Account-specific UI survived a change of user.",
  );
} finally {
  await browser.close();
}
