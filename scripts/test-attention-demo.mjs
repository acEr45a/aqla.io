import assert from "node:assert/strict";
import { makeDigits, summarize } from "../src/lib/attentionDemo.js";

const practice = Object.freeze([4, 3, 8, 3, 6, 2]);
for (let mask = 0; mask < 64; mask++) {
  const answers = Object.freeze(practice.map((_, i) => Boolean(mask & (1 << i))));
  const hits = [0, 2, 4, 5].filter(i => answers[i]).length;
  const falseAlarms = [1, 3].filter(i => answers[i]).length;
  assert.deepEqual(summarize(practice, answers), {
    hits, misses: 4 - hits, falseAlarms, correctRejections: 2 - falseAlarms,
  });
}

for (let run = 0; run < 100; run++) {
  const digits = makeDigits();
  assert.equal(digits.length, 36);
  for (let digit = 1; digit <= 9; digit++) {
    assert.equal(digits.filter(value => value === digit).length, 4);
  }
  assert.deepEqual(summarize(digits, digits.map(d => d !== 3)), {
    hits: 32, misses: 0, falseAlarms: 0, correctRejections: 4,
  });
  assert.deepEqual(summarize(digits, digits.map(d => d === 3)), {
    hits: 0, misses: 32, falseAlarms: 4, correctRejections: 0,
  });
}

for (const [digits, answers] of [
  [null, []], [[3], null], ["3", [false]], [[3], "1"], [[], []],
  [[3], []], [[3], [true, false]], [Array(1), [false]], [[3], Array(1)],
]) assert.throws(() => summarize(digits, answers));

for (const digit of [0, -1, 10, 2.5, NaN, Infinity, null, "3", true]) {
  assert.throws(() => summarize([digit], [false]), RangeError);
}
for (const answer of [0, 1, null, undefined, "true", {}, []]) {
  assert.throws(() => summarize([3], [answer]), TypeError);
}
console.log("Attention demo passed all 64 practice combinations, 100 balanced runs and invalid inputs.");
