import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { readTasks } from "../src/lib/taskResults.js";
import { validCheckIns } from "../src/lib/checkInSummary.js";

const samples = {
  reaction_time: { mean_rt_ms: 347 },
  sustained_attention: { omissions: 3, false_alarms: 1, hits: 27, correct_rejections: 5 },
  memory_recall: { longest_forward: 6, longest_backward: 4 },
  working_memory: { hits: 4, falseAlarms: 2 },
  task_switching: { correct: 12, rounds: 20 },
  visual_spatial: { correct: 9, rounds: 12 },
  verbal_fluency: { count: 17 },
};
const rows = Object.entries(samples).map(([test_type, raw_results]) => ({
  created_by_id: "member", valid: true, test_type, raw_results, completed_date: "2025-06-06T12:00:00Z",
}));
function read(data, error) {
  const query = {
    from(table) { assert.equal(table, "cognitive_tests"); return this; },
    select() { return this; },
    eq(key, value) {
      assert.equal(value, { created_by_id: "member", valid: true }[key]);
      return this;
    },
    order() { return { data, error }; },
  };
  return readTasks(query, "member");
}
await assert.rejects(read(null, new Error("offline")));
await assert.rejects(read(null));
assert.deepEqual(await read([]), {});
assert.deepEqual(await read([
  { ...rows[0], created_by_id: "other" },
  { ...rows[0], valid: false },
  { ...rows[0], raw_results: { game_id: "game", mean_rt_ms: 345 } },
  { ...rows[0], raw_results: {} },
]), {});
const partial = await read(rows.slice(0, 1));
assert.equal(partial.reaction_time.result, "347 ms average");
const complete = await read(rows);
assert.equal(Object.keys(complete).length, 7);
assert.match(complete.sustained_attention.result, /3\/30 omissions.*1\/6 false alarms/);
const row = { clarity: 7, energy: 5, sleep_quality: 6, stress: 4 };
const dates = ["2025-06-01", "2025-06-02", "2025-06-02", "2025-06-08", "2025-06-09"];
const week = validCheckIns(dates.map(date => ({ ...row, date })), 7, new Date(2025, 5, 8));
assert.equal(new Set(week.map(item => item.date)).size, 2);
for (const page of ["CognitiveTests"]) {
  const source = await readFile(new URL("../src/pages/" + page + ".jsx", import.meta.url), "utf8");
  assert.doesNotMatch(source, /BrainDomain|brain_domains|BLEND|protocolFit|WeeklySummary|FormulaLogisticsCard/);
}
console.log("Task ownership, raw outcomes, empty and failed reads, week counts and page checks passed.");
