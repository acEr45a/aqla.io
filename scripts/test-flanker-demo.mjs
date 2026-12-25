import assert from "node:assert/strict";
import { arrows, makeTrials, recordTrial, summarizeTrials, interpretRun, WINDOW_MS, GAP_MS } from "../src/lib/flankerDemo.js";

const trials = makeTrials(() => 0.9999);
assert.equal((WINDOW_MS + GAP_MS) * trials.length, 36000);
assert.equal(arrows(trials[0]), "← ← ← ← ←");
assert.equal(arrows(trials[13]), "← ← → ← ←");
assert.equal(arrows(trials[12]), "→ → ← → →");
for (let i = 0; i < 100; i++) {
  const shuffled = makeTrials();
  assert.deepEqual(shuffled.map(t => t.index), trials.map(t => t.index));
  for (const {condition, target} of trials) {
    assert.equal(shuffled.filter(t => t.condition === condition && t.target === target).length, 6);
  }
}
for (const args of [[null, 0], ["left", null], ["right", -1], ["right", 1200], ["left", NaN], ["up", 1]]) {
  assert.throws(() => recordTrial(trials[0], ...args), RangeError);
}
const run = trials.map((t, i) => recordTrial(t, t.target, 100 + i));
assert.equal(summarizeTrials(run).difference, 12);
assert.equal(summarizeTrials(run, 0).difference, 11.5);
assert.equal(summarizeTrials(run).matching.median, 105.5);
assert.throws(() => summarizeTrials(run.slice(1)));
assert.throws(() => summarizeTrials([...run].reverse()));
assert.throws(() => summarizeTrials(run.map(t => ({ ...t, condition: "matching" }))));
assert.equal(summarizeTrials(run.map(t => ({ ...t, rt: 300 }))).difference, 0);
assert.equal(summarizeTrials(run.map(t => ({ ...t, rt: 500 - t.rt }))).difference, -12);
const sparse = run.map((t, i) => i < 5 ? recordTrial(t, null, null) : i === 5 ? recordTrial(t, "left", 1199.9) : t);
assert.deepEqual(summarizeTrials(sparse).matching, { correct: 6, wrong: 1, unanswered: 5, median: 108.5 });
assert.equal(summarizeTrials(sparse).difference, 9);
assert.equal(summarizeTrials(sparse, 7).difference, null);
const empty = summarizeTrials(trials.map(t => recordTrial(t, null, null)));
assert.equal(empty.difference, null);
assert.equal(empty.conflicting.median, null);
assert.equal(empty.matching.unanswered, 12);

const stable = { same: 24, changed: 0, withheld: 0, exampleIndex: 0 };
assert.deepEqual(interpretRun(run), { feedback: null, stability: stable });
assert.match(interpretRun(run, "Slower responses").feedback, /was slower/);
const reversed = run.map(t => ({ ...t, rt: 500 - t.rt }));
assert.match(interpretRun(reversed, "Slower responses").feedback, /was faster/);
assert.deepEqual(interpretRun(reversed).stability, stable);
const tied = run.map(t => ({ ...t, rt: 300 }));
assert.match(interpretRun(tied, "Neither").feedback, /median times matched.*0\/12 conflicting, 0\/12 matching/);
assert.deepEqual(interpretRun(tied).stability, stable);

// Raw medians differ even though both display as 300 ms.
const fractional = Object.freeze(run.map((t, i) =>
  Object.freeze({ ...t, rt: i < 6 ? 300 : i < 12 ? 300.5 : 300.375 })));
assert.equal(summarizeTrials(fractional).difference, 0.125);
assert.equal(summarizeTrials(fractional, 0).difference, -0.125);
assert.deepEqual(interpretRun(fractional).stability, { same: 18, changed: 6, withheld: 0, exampleIndex: 0 });
const fromTie = fractional.map(t => t.index < 12 ? t : { ...t, rt: 300.25 });
assert.deepEqual(interpretRun(fromTie).stability, { same: 12, changed: 12, withheld: 0, exampleIndex: 0 });
assert.deepEqual(interpretRun(sparse).stability, { same: 18, changed: 0, withheld: 6, exampleIndex: 6 });
const mixed = sparse.map(t => t.index < 12 ? t : { ...t, rt: t.index < 18 ? 108 : 110 });
assert.deepEqual(interpretRun(mixed).stability, { same: 12, changed: 6, withheld: 6, exampleIndex: 18 });
const insufficient = sparse.map(t => t.index === 6 ? recordTrial(t, null, null) : t);
assert.equal(interpretRun(insufficient).stability, null);
assert.match(interpretRun(insufficient, "Slower responses").feedback, /Too few/);
assert.match(interpretRun(insufficient, "More mistakes").feedback, /0\/12 conflicting, 1\/12 matching/);
assert.match(interpretRun(insufficient, "Neither").feedback, /Too few.*0\/12 conflicting, 1\/12 matching/);
assert.equal(interpretRun(run, "Slower responses", { omitTiming: true }).feedback,
  "You predicted slower responses with conflicting arrows.");
const concise = interpretRun(insufficient, "Neither", { omitTiming: true });
assert.doesNotMatch(concise.feedback, /Too few/);
assert.match(concise.feedback, /0\/12 conflicting, 1\/12 matching/);
console.log("Flanker demo checks passed.");
