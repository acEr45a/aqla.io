import assert from "node:assert/strict";
import { chromium } from "playwright";
import { openSyntheticMember, origin } from "./member-browser-fixture.mjs";

const browser = await chromium.launch();
try {
  for (const [width, colorScheme] of [[320, "light"], [1366, "dark"]]) {
    for (const [role, paths] of [
      ["guest", ["/", "/start", "/login", "/register", "/experiment", "/docs", "/privacy", "/terms", "/forgot-password", "/missing-page"]],
      ["user", ["/dashboard", "/mind", "/community", "/games", "/tests", "/settings", "/help-center", "/trust", "/account-management", "/science", "/protocols", "/history", "/assessment", "/analysis", "/protocol", "/toolkit", "/progress", "/evidence-library"]],
      ["admin", ["/admin", "/inbox"]],
    ]) {
      const { page, errors } = await openSyntheticMember(browser, width, { role });
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await page.addInitScript(() => {
        localStorage.setItem("aqla_admin_device_id", "fixture-device");
        window.accessTest = { mail: [], calls: [], trusted: true, allow: true, sent: [], saved: [] };
      });
      for (const path of paths) {
        page.setDefaultTimeout(30000);
        await page.goto(origin + path, { timeout: 90000, waitUntil: "domcontentloaded" });
        await page.waitForFunction(() => document.body.innerText.trim().length > 60 && !document.querySelector(".aqla-wait"));
        await page.evaluate(() => document.fonts.ready);
        await page.waitForFunction(() => document.fonts.check("16px Outfit"));
        const state = await page.evaluate(() => {
          const body = getComputedStyle(document.body);
          const title = document.querySelector("h1") ?? document.querySelector("main h2,main");
          return {
            path: location.pathname,
            title: title?.innerText.slice(0, 30),
            font: getComputedStyle(title ?? document.body).fontFamily,
            background: body.backgroundColor,
            scheme: body.colorScheme,
            overflow: document.documentElement.scrollWidth - innerWidth,
          };
        });
        console.log(width, path, state.title?.replaceAll("\n"," ") ?? "no title", state.overflow);
        assert.equal(state.path, path);
        assert.match(state.font, /Outfit/);
        assert.equal(state.background, "rgb(11, 16, 19)");
        assert.equal(state.scheme, "dark");
        assert.equal(state.overflow, 0, path);
        assert.deepEqual(errors, []);
        if (path === "/settings") {
          await page.evaluate(async () => {
            const { toast } = await import("/src/components/ui/use-toast.jsx");
            toast({ title: "Unsaved change", description: "Please try again.", variant: "destructive" });
          });
          const close = page.getByRole("button", { name: "Dismiss notification" });
          await close.focus();
          await page.keyboard.press("Enter");
          await close.waitFor({ state: "hidden" });
        }
      }
      await page.close();
    }
  }
} finally {
  await browser.close();
}
