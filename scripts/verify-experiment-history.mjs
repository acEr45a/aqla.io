import { chromium } from "playwright";
import assert from "node:assert/strict";
import {
  openSyntheticMember,
  origin as base,
} from "./member-browser-fixture.mjs";
const b = await chromium.launch();
try {
  const { page: p, errors } = await openSyntheticMember(b);
  const rows = [];
  let fail = true;
  let offline = false;
  await p.exposeFunction(
    "experimentRequest",
    ({ op, row, id, owner, user_id }) => {
      assert.equal(owner, row?.user_id ?? user_id);
      if (op === "insert") {
        if (rows.some((x) => x.id === row.id))
          return { error: { code: "23505" } };
        rows.unshift(row);
        if (fail) {
          fail = false;
          return { error: { message: "lost reply" } };
        }
        return { data: row };
      }
      if (op === "delete")
        return {
          data: rows.splice(
            rows.findIndex((x) => x.id === id && x.user_id === owner),
            1,
          )[0],
        };
      if (offline) return { error: { message: "offline" } };
      const visible = rows.filter((x) => x.user_id === owner);
      return {
        data: id ? visible.find((x) => x.id === id) : visible,
        count: visible.length,
      };
    },
  );
  const btn = (name) => p.getByRole("button", { name, exact: true });
  const link = (name) => p.getByRole("link", { name, exact: true });
  await p.clock.install();
  await p.goto(base + "/mind#experiments");
  for (let run = 0; run < 2; run++) {
    await link(
      run ? "Repeat arrow experiment" : "Start arrow experiment",
    ).click();
    await btn("Start practice").click();
    for (const name of ["Right", "Next example", "Left"])
      await btn(name).click();
    await p.clock.pauseAt(new Date(await p.evaluate(() => Date.now() + 1000)));
    await btn("Begin timed run").click();
    for (let i = 0; i < 24; i++) {
      const s = await p.locator("[data-arrows]").textContent();
      await p.clock.runFor(300 + i * 5);
      await p.keyboard.press(
        s.trim().split(/\s+/)[2] === "←" ? "ArrowLeft" : "ArrowRight",
      );
      await p.clock.runFor(900 - i * 5);
      await p.clock.runFor(300);
    }
    await p.clock.resume();
    assert.equal(rows.length, run);
    await btn("Save to my Story").click();
    if (!run) await btn("Retry save").click();
    await link("View my Story").click();
    await p.locator(".mind-run-list time").first().waitFor();
    assert.equal(rows.length, run + 1);
    console.log(rows[0].kind, rows[0].input_method);
    await p.reload();
    await p.locator(".mind-run-list time").first().waitFor();
  }
  for (const width of [1366, 390, 320]) {
    await p.setViewportSize({ width, height: 800 });
    const plot = p.locator("[data-experiment-trend]");
    await plot.waitFor();
    assert.equal(await plot.locator("[data-run-id]").count(), 2);
    const first = plot.locator("[data-run-id]").first();
    await first.press("Enter");
    assert.equal(await first.getAttribute("aria-pressed"), "true");
    const list = p.locator(".mind-run-list button");
    assert.equal(await list.last().getAttribute("aria-pressed"), "true");
    await list.first().click();
    assert.equal(await first.getAttribute("aria-pressed"), "false");

    assert(
      await p
        .locator("#experiments")
        .evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
    );
    await p.getByText("Earlier", { exact: true }).waitFor();
  }
  await btn("Digits").click();
  for (let run = 0; run < 2; run++) {
    await btn(run ? "Repeat digit experiment" : "Start digit experiment").click();
    await p.clock.pauseAt(new Date(await p.evaluate(() => Date.now() + 1000)));
    await btn("Begin timed run").click();
    let skipped = 0;
    let threes = 0;
    for (let i = 0; i < 36; i++) {
      await p.clock.runFor(250);
      const digit = await p.locator('dialog span[aria-live="polite"]').textContent();
      assert.match(digit, /^[0-9]$/);
      if (run || (digit === "3" ? threes++ === 0 : skipped++ >= 3))
        await p.keyboard.press("Space");
      await p.clock.runFor(600);
      await p.clock.runFor(200);
    }
    await p.clock.resume();
    await btn("Save to my Story").click();
    await link("View my Story").click();
    await btn("Repeat digit experiment").waitFor();
    assert.equal(rows.length, 3 + run);
    assert.equal(rows[0].summary.falseAlarms, run ? 4 : 1);
    assert.equal(rows[0].summary.misses, run ? 0 : 3);
  }
  const earlier = (row, days) => ({
    ...row,
    id: crypto.randomUUID(),
    completed_at: new Date(
      Date.parse(row.completed_at) - days * 86400000,
    ).toISOString(),
  });
  offline = true;
  await p.reload();
  await p.locator("#experiments [role=alert]").waitFor();
  offline = false;
  await p.locator("#experiments").getByRole("button", { name: "Retry" }).click();
  await btn("Repeat digit experiment").waitFor();
  const points = p.locator("[data-experiment-trend] [data-run-id]");
  await points.first().waitFor();
  assert.equal(await points.first().getAttribute("data-value"), "1");
  assert.equal(await points.count(), 2);
  assert.equal(await points.last().getAttribute("data-value"), "4");
  const change = p.locator("[data-run-change] strong");
  assert.equal(await change.textContent(), "+3");
  await points.first().click();
  assert.equal(await change.count(), 0);
  await points.last().click();
  await btn("Missed other digits").click();
  assert.equal(await change.textContent(), "\u22123");
  assert.equal(await points.last().getAttribute("data-value"), "0");
  assert.equal(await points.first().getAttribute("data-value"), "3");
  await btn("Delete run").click();
  await btn("Confirm deletion").click();
  await points.first().waitFor({ state: "detached" });
  await btn("Delete run").click();
  await btn("Confirm deletion").click();
  await btn("Start digit experiment").waitFor();
  assert.equal(rows.length, 2);
  const group = { correct: 12, wrong: 0, unanswered: 0, median: 310 };
  rows.push(
    { ...earlier(rows[0], 1), input_method: "pointer" },
    {
      ...earlier(rows[0], 2),
      summary: {
        matching: group,
        conflicting: { ...group, correct: 5, wrong: 7 },
      },
    },
    {
      ...earlier(rows[0], 3),
      summary: { matching: group, conflicting: group },
    },
  );
  await p.reload();
  await points.first().waitFor();
  assert.equal(await points.count(), 4);
  assert.equal(await points.first().getAttribute("data-value"), "0");
  assert.equal(await points.nth(1).getAttribute("data-value"), "withheld");
  for (const width of [1366, 390, 320]) {
    await p.setViewportSize({ width, height: 800 });
    await p.waitForFunction(() => {
      const selected = document.querySelector('[data-run-id][aria-pressed="true"]');
      const frame = selected.closest(".mind-trend-scroll").getBoundingClientRect();
      const point = selected.getBoundingClientRect();
      return point.left >= frame.left - 1 && point.right <= frame.right + 1;
    });
  }
  await btn("Arrows").click();
  await p.locator(".mind-run-list time").first().waitFor();
  await p.evaluate(() => window.switchAccount(1));
  await link("Start arrow experiment").waitFor();
  assert.equal(await p.locator(".mind-run-list time").count(), 0);
  assert.deepEqual(errors, []);
  console.log(
    "Member save retry reload repeat compare digits delete and account switch passed",
  );
} finally {
  await b.close();
}
