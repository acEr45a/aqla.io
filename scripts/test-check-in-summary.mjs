import assert from "node:assert/strict";
import { average, checkInWindow, validCheckIns, clarityComparison, taskHistory, taskOutcome } from "../src/lib/checkInSummary.js";

for (const zone of ["Asia/Muscat", "America/New_York"]) {
  process.env.TZ = zone;
  const now = new Date(2026, 2, 11, 12);
  assert.deepEqual(checkInWindow(30, now), { start: "2026-02-10", end: "2026-03-11" });
  const sample = (date, clarity = 5) => ({ date, clarity, energy: 7, sleep_quality: 8, stress: 6 });
  const clean = rows => validCheckIns(rows, 30, now);
  const series = values => values.map((value, i) => sample("2026-03-0" + (i + 1), value));
  const rising = series([1, 2, 3, 8, 9, 10]);
  const diff = rows => clarityComparison(clean(rows)).difference;
  assert.equal(diff(rising), 7);
  assert.equal(diff([...rising].reverse()), 7);
  assert.equal(diff(series([10, 9, 8, 3, 2, 1])), -7);
  assert.equal(diff(series([5, 5, 5, 5, 5])), 0);
  assert.equal(diff(series([1, 2, 10, 8, 9])), 7);
  assert.equal(clarityComparison(clean(rising.slice(0, 4))), null);
  assert.equal(average([], "clarity"), null);
  assert.equal(average(rising, "clarity"), 5.5);
  assert.deepEqual(clean([
    sample("2026-02-09"), sample("2026-02-10"), sample("2026-02-30"),
    sample("2026-03-11"), sample("2026-03-12"), null, {},
    { ...rising[0], valid: false }, { ...rising[1], stress: null },
    ...[0, 11, 1.1, "1", NaN].map(n => sample("2026-03-09", n)),
  ]), [sample("2026-02-10"), sample("2026-03-11")]);
  const sameDay = ["10", "08"].map(hour => ({ ...rising[0], created_at: "2026-03-01T" + hour + ":00:00Z" }));
  assert.deepEqual(clean(sameDay), [...sameDay].reverse());

  const task = { valid: true, test_type: "reaction_time", completed_date: "2026-03-01T10:00:00", raw_results: { mean_rt_ms: 311 } };
  const history = taskHistory([task, { ...task, completed_date: "2026-03-01T11:00:00", raw_results: { mean_rt_ms: 400 } },
    { ...task, completed_date: "2026-03-12" }, { ...task, completed_date: "2026-02-30" },
    { ...task, completed_date: "2026-03-02", valid: false }, { ...task, raw_results: {} }], now);
  assert.equal(history.length, 1);
  assert.equal(history[0].result, "400 ms average");
  assert.equal(history[0].type, "reaction_time");
}
assert.equal(taskOutcome("reaction_time", { mean_rt_ms: 300, game_id: "game" }), null);
assert.equal(taskOutcome("sustained_attention", { misses: 2, hits: 8, false_alarms: 1, correct_rejections: 3 })[1], "2/10 omissions · 1/4 false alarms");
assert.equal(taskOutcome("sustained_attention", { omissions: 0, false_alarms: 0 })[1], "0 omissions · 0 false alarms");
assert.equal(taskOutcome("memory_recall", { longest_forward: -1, longest_backward: 0 }), null);
assert.equal(taskOutcome("task_switching", { rounds: 10, correct: 11 }), null);
console.log("Check-in and task history fixtures passed");
