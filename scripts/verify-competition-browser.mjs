// Run after npm run build. Uses only dist/ and a fresh, disposable Chromium
// profile. No server, credentials, account, network fallback or external URLs.
import assert from "node:assert/strict";
import { readFile, realpath } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const output = await realpath(fileURLToPath(new URL("../dist/", import.meta.url)));
const shell = await readFile(resolve(output, "index.html"));
const origin = "http://127.0.0.1:5173";
const contentTypes = {
  ".js": "application/javascript",
  ".css": "text/css",
  ".woff2": "font/woff2",
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".json": "application/json",
};

async function check(browser, { width, height, webgl, reduced, touch }) {
  const context = await browser.newContext({
    viewport: { width, height },
    serviceWorkers: "block",
    colorScheme: touch ? "light" : "dark",
    hasTouch: touch,
    reducedMotion: reduced ? "reduce" : "no-preference",
  });
  const errors = [];
  const scripts = new Set();
  let blocked = 0;
  await context.route("**/*", async (route) => {
    const request = route.request();
    const { origin: host, pathname } = new URL(request.url());
    if (host !== origin || request.method() !== "GET" || pathname.startsWith("/api/")) {
      blocked++;
      return route.abort();
    }
    if (request.resourceType() === "document") return route.fulfill({ body: shell, contentType: "text/html" });
    if (pathname.endsWith(".js")) scripts.add(pathname);
    const contentType = contentTypes[extname(pathname)];
    if (!contentType) return route.abort();
    try {
      const path = await realpath(resolve(output, "." + decodeURIComponent(pathname)));
      if (!path.startsWith(output + sep)) return route.abort();
      return route.fulfill({ path, contentType });
    } catch {
      errors.push(`Missing local asset ${pathname}`);
      return route.abort();
    }
  });
  await context.routeWebSocket("**/*", (socket) => {
    blocked++;
    return socket.close();
  });
  if (!webgl)
    await context.addInitScript(() => {
      const getContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...options) {
        return type.startsWith("webgl") ? null : getContext.call(this, type, ...options);
      };
    });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on("pageerror", (error) => errors.push((error.stack || error.message).slice(0, 540)));
  page.on("console", (message) => {
    if (
      message.type() === "error" &&
      /THREE\.WebGLProgram|shader error|uncaught|hydration/i.test(message.text())
    ) {
      errors.push(message.text().slice(0, 160));
    }
  });
  const fits = async () => {
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), page.viewportSize().width);
    assert.deepEqual(errors, []);
  };
  const button = (root, name) => root.getByRole("button", { name, exact: true });
  const activate = async (target) => {
    if (touch) await target.tap();
    else {
      await target.focus();
      await page.keyboard.press("Enter");
    }
  };
  try {
    // Start with a cold guide visit. A warm navigation from / could mask a
    // large renderer preload by satisfying it from an already-loaded module.
    await page.goto(origin + "/docs");
    await page.locator("#demo-title").waitFor();
    assert.deepEqual(
      [...scripts].filter((s) =>
        /vendor-three|three\.module|react-three-fiber|CognitiveBrain|PulseMapView|PulseGlobe/.test(s),
      ),
      [],
    );
    await fits();

    await page.locator('#experiment a[href="/experiment"]').click();
    await page.getByText("Does it take longer to answer when the surrounding arrows point the other way?", { exact: true }).waitFor({ timeout: 3500 });
    const phase = value => page.locator('main[data-phase="' + value + '"]');
    await phase("intro").waitFor();
    const guestStorage = () => page.evaluate(() => [Object.entries(localStorage), Object.entries(sessionStorage)]);
    const initialStorage = await guestStorage();
    const initialBlocked = blocked;
    await fits();
    for (const action of ["Start practice", "Right", "Next example", "Left", "Begin timed run"]) {
      await activate(button(page, action));
      await fits();
    }
    await phase("stimulus").waitFor();
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    await phase("interrupted").waitFor();
    await activate(button(page, "Restart timed run"));
    await phase("stimulus").waitFor();
    if (!touch && webgl && !reduced) {
      const stimuli = [];
      for (let i = 1; i <= 24; i++) {
        const trial = page.locator('main[data-phase="stimulus"][data-trial="' + i + '"]');
        const line = (await trial.locator("[data-arrows]").textContent()).replace(/\s/g, "");
        assert.match(line, /^[←→]{5}$/);
        stimuli.push(line);
        const left = line[2] === "←";
        // Hold Enter on a direction for trial 22. The repeat in trial 23
        // must be ignored. Leave that row blank and deliberately miss trial 24.
        if (i === 22) {
          await button(page, left ? "Left" : "Right").focus();
          await page.keyboard.down("Enter");
          continue;
        }
        if (i === 23) {
          await page.keyboard.down("Enter");
          await page.keyboard.up("Enter");
          continue;
        }
        if (i === 24) {
          await page.keyboard.press(left ? "ArrowRight" : "ArrowLeft");
          continue;
        }
        await page.keyboard.press(left ? "ArrowLeft" : "ArrowRight");
        if (i === 1) await page.keyboard.press(left ? "ArrowRight" : "ArrowLeft");
      }
      assert.equal(new Set(stimuli).size, 4);
      for (const line of new Set(stimuli)) assert.equal(stimuli.filter(s => s === line).length, 6);
      const results = page.locator("[data-flanker-results]");
      await results.waitFor();
      await fits();
      await activate(button(results, "In order"));
      await results.locator('[data-trial="2"]').click();
      await activate(button(results, "By condition"));
      assert.match(await results.locator("[data-replay]").innerText(), /trial\s+0?2\b/i);
      await activate(button(results, "What if this trial were missing?"));
      await activate(button(results, "Reset comparison"));
      await results.getByText("Review all 24 trials", { exact: true }).click();
      const records = await results.locator("tbody tr").allInnerTexts();
      assert.equal(records.length, 24);
      assert.ok(records.slice(0, 22).every(text => /correct/i.test(text)));
      assert.match(records[23], /wrong|incorrect/i);
      assert.match(records[22], /unanswered|no response/i);
      await results.locator("[data-story-preview]").waitFor();
      await activate(button(results, "Try again"));
      await phase("intro").waitFor();
      assert.equal(await results.count(), 0);
      console.log("Arrow experiment passed, including replay, sensitivity, wrong and unanswered trials");
    } else {
      if (touch) await button(page, "Left").tap();
      await page.keyboard.press("Escape");
      await page.waitForURL(origin + "/docs#experiment");
    }
    assert.deepEqual(await guestStorage(), initialStorage);
    assert.equal(blocked, initialBlocked, "Unexpected remote request in the arrow experiment");

    await page.goto(origin);
    await page.locator(webgl ? '[data-renderer-state="webgl"]' : '[data-renderer-state="static"]').waitFor();
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await page.locator('.cog-hero a[href="/experiment"]').count(), 1);
    assert.ok(await page.evaluate(() => document.fonts.check("400 16px Outfit")));
    assert.equal(await page.locator("canvas").count(), webgl ? 1 : 0);
    assert.deepEqual(
      [...scripts].filter((s) => /PulseMapView|PulseGlobe/.test(s)),
      [],
    );
    assert.ok(
      await page
        .locator(".cog-hero h1")
        .evaluate((h) => h.clientHeight <= 3.1 * parseFloat(getComputedStyle(h).lineHeight)),
    );
    await fits();
    if (!webgl) {
      assert.ok(await page.locator(".cog-poster").evaluate((img) => img.complete && img.naturalWidth > 0));
      assert.equal(await page.locator(".cog-visual-controls").count(), 0);
    }
    if (touch || reduced || !webgl) {
      assert.ok(await page.locator(".cog-narrative.is-native").count());
    } else {
      const cue = page.locator(".cog-scroll-cue");
      await activate(cue);
      await page.waitForFunction(
        () => document.activeElement === document.querySelector(".cog-mind-chapter button"),
      );
      const learning = button(page.locator(".cog-mind-chapter"), "Learning");
      await activate(learning);
      assert.equal(await learning.getAttribute("aria-pressed"), "true");
      await activate(cue);
      await page.waitForFunction(() => document.activeElement === document.querySelector(".cog-hero button"));
    }
    const demo = button(page.locator(".cog-hero"), "Digit demo");
    const dialog = page.getByRole("dialog");
    const storage = () => page.evaluate(() => [Object.entries(localStorage), Object.entries(sessionStorage)]);
    const before = await storage();
    const attempts = blocked;
    await activate(demo);
    await dialog.waitFor();
    assert.ok(
      await dialog.evaluate((el) => el.contains(document.activeElement) && el.scrollWidth <= el.clientWidth),
    );
    await activate(button(dialog, "Begin timed run"));
    await button(dialog, "Respond").waitFor();
    if (!touch && webgl && !reduced) {
      // Exercise the real browser clock once. Repeating a held key over the
      // next digit must not turn a single press into two answers.
      await page.keyboard.down("Space");
      await dialog.getByText("2 / 36", { exact: true }).waitFor();
      await page.keyboard.down("Space");
      await page.keyboard.up("Space");
      await dialog.getByText("Your responses", { exact: true }).waitFor({ timeout: 46000 });
      await activate(dialog.locator("summary"));
      const rows = await dialog.locator("tbody tr").evaluateAll((trials) =>
        trials.map((row) => [...row.cells].map((cell) => cell.textContent)),
      );
      assert.equal(rows.length, 36);
      assert.equal(rows.filter(([, digit]) => digit === "3").length, 4);
      for (const [i, [number, digit, action, outcome]] of rows.entries()) {
        assert.equal(number, String(i + 1));
        assert.match(digit, /^[1-9]$/);
        assert.equal(action, i === 0 ? "Press" : "Hold");
        const expected = digit === "3" ? ["False alarm", "Correct hold"] : ["Hit", "Miss"];
        assert.equal(outcome, expected[i === 0 ? 0 : 1]);
      }
      const firstWasThree = rows[0][1] === "3";
      assert.deepEqual(await dialog.locator("dl div dd:first-of-type").allTextContents(), [
        firstWasThree ? "1 of 4" : "0 of 4",
        firstWasThree ? "32 of 32" : "31 of 32",
      ]);
      console.log("36 real-time trials, held-key suppression, individual outcomes and both counts passed");
      await activate(button(dialog, "New run"));
      await activate(button(dialog, "Begin timed run"));
      await button(dialog, "Respond").waitFor();
    }
    if (touch) await button(dialog, "Respond").tap();
    else await page.keyboard.press("Space");
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    await dialog.getByText("Run interrupted").waitFor();
    await activate(button(dialog, "Restart timed run"));
    await button(dialog, "Respond").waitFor();
    await dialog.getByText("1 / 36", { exact: true }).waitFor();
    assert.equal(await dialog.getByText("Hold", { exact: true }).count(), 0);
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "detached" });
    assert.ok(await demo.evaluate((button) => button === document.activeElement));
    assert.equal(blocked, attempts, "The guest demonstration attempted a remote or non-asset request");
    assert.deepEqual(await storage(), before);
    await fits();

    await page.goto(origin + "/#attention");
    await page.waitForFunction(
      () => Math.abs(document.querySelector("#attention")?.getBoundingClientRect().top) < 10,
    );
    await page.locator('#attention a[href="/docs"]').click();
    const method = page.getByText("Method, source and limits");
    await page.locator("details[open] a[href*='manly_etal_1999']").waitFor();
    await method.click();
    assert.equal(await page.locator("details[open]").count(), 0);
    await method.click();
    assert.ok(await page.locator("details[open] a[href*='manly_etal_1999']").isVisible());
    await fits();
    await page.locator('a[href="/#attention"]').first().click();
    await page.waitForFunction(
      () => Math.abs(document.querySelector("#attention")?.getBoundingClientRect().top) < 10,
    );
    const dock = page.locator(".cog-dock");
    await button(dock, "Learning").click();
    await button(dock, "90 min").click();
    assert.match(await page.locator(".cog-timeline").innerText(), /Learning · 90 minutes/);
    await page.locator('.cog-timeline a[href="/docs#how-it-works"]').click();
    await page.locator('a[href="/#your-story"]').click();
    await page.waitForFunction(() => document.activeElement?.id === "your-story");
    await fits();
    const pulseLink = page.locator(".pulse-teaser__link");
    if ((await pulseLink.getAttribute("href")) === "/docs#pulse") {
      await pulseLink.click();
      await page.waitForFunction(() => document.activeElement?.id === "pulse");
      assert.ok(await page.locator("#pulse").evaluate((el) => el.getBoundingClientRect().top < innerHeight));
      await page.locator('a[href="/#pulse"]').click();
      await page.waitForFunction(() => location.pathname === "/" && document.activeElement?.id === "pulse");
    }
    const closingDemo = button(page.locator(".cog-closing"), "Digit demo");
    await closingDemo.click();
    await dialog.waitFor();
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "detached" });
    assert.ok(await closingDemo.evaluate((el) => document.activeElement === el));
    if (!touch && webgl && !reduced) {
      for (const nextWidth of [820, width]) {
        await page.setViewportSize({ width: nextWidth, height });
        await page.waitForTimeout(500);
        assert.ok(await closingDemo.evaluate((el) => document.activeElement === el), "Resize replayed a previous hash");
        await fits();
      }
    }
    await page.locator(".cog-closing a").click();
    await page.locator('a[href="/register?returnTo=%2Fstart"]').waitFor();
    assert.equal(await page.locator("canvas").count(), 0);
    await fits();
    if (!touch && webgl && !reduced) {
      // Leave during asynchronous renderer startup. A detached Fiber root
      // must not subscribe to a cleared DOM ref when it finishes mounting.
      for (const delay of [0, 4, 16]) {
        await page.goto(origin);
        await page.locator(".cognitive-brain canvas").first().waitFor({ state: "attached" });
        await page.evaluate((ms) => {
          setTimeout(() => document.querySelector(".cog-closing a")?.click(), ms);
        }, delay);
        await page.locator('a[href="/register?returnTo=%2Fstart"]').waitFor();
        await page.waitForTimeout(550);
        assert.equal(await page.locator("canvas").count(), 0);
        await fits();
      }
    }
    for (const route of ["/mind?preview=1", "/map", "/community?preview=1"]) {
      await page.goto(origin + route);
      await page.waitForURL(origin + "/login**");
      await page.locator("input[type=email]").first().waitFor();
      await fits();
    }
    console.log("Production guest walkthrough passed", { width, height, webgl, reduced, touch });
  } finally {
    await context.close();
  }
}

const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] });
try {
  for (const viewport of [
    { width: 1366, height: 768, webgl: true, reduced: false, touch: false },
    { width: 390, height: 844, webgl: true, reduced: false, touch: true },
    { width: 320, height: 640, webgl: true, reduced: true, touch: false },
    { width: 1280, height: 720, webgl: false, reduced: false, touch: false },
  ])
    await check(browser, viewport);
} finally {
  await browser.close();
}
