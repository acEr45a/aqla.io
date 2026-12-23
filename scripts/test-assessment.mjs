import assert from "node:assert/strict";
import { CHAPTERS } from "../src/lib/assessmentData.js";
import { computeDomains, isCompleteAssessment, primaryBottleneck } from "../src/lib/scoring.js";
import { createSubmission } from "../src/lib/assessmentSubmission.js";

const questions = CHAPTERS.flatMap(ch => ch.questions);
assert.equal(questions.length, 20);
const answers = Object.freeze(Object.fromEntries(questions.map(q => [q.key, q.options?.[0].value ?? 5])));
assert.equal(isCompleteAssessment(answers), true);
for (let view = 0; view < 2; view++) {
  assert.deepEqual(computeDomains(answers).map(d => d.score), [46, 50, 57, 50, 50, 62, 50, 49]);
}
function invalid(input) {
  assert.equal(isCompleteAssessment(input), false);
  assert.deepEqual(computeDomains(input), []);
}
for (const input of [null, undefined, [], {}, "bad", Object.create(answers)]) invalid(input);
for (const q of questions) {
  const partial = { ...answers };
  delete partial[q.key];
  invalid(partial);
  for (const value of q.options ? [null, "unknown", {}] : [null, "5", 0, 11, 4.2, NaN]) {
    invalid({ ...answers, [q.key]: value });
  }
}
assert.equal(primaryBottleneck([]), null);

let owner = "owner";
let stored;
let readError = true;
let commit = false;
const writes = [];
const client = {
  auth: { getUser: async () => ({ data: { user: { id: owner } } }) },
  from(table) {
    assert.equal(table, "assessments");
    const filters = {};
    return {
      select() { return this; },
      eq(key, value) { filters[key] = value; return this; },
      maybeSingle() {
        assert.deepEqual(filters, { created_by_id: "owner", id: writes[0].id });
        return readError ? { error: new Error("offline") } : { data: stored };
      },
      insert(row) { writes.push(structuredClone(row)); return this; },
      single() {
        if (commit) stored = writes.at(-1);
        throw new Error("lost response");
      },
    };
  },
};
const submit = createSubmission(client, owner);
await assert.rejects(createSubmission(client, "previous")(answers), /Account changed/);
await assert.rejects(submit({}));
assert.equal(writes.length, 0);
const pending = submit(answers);
assert.equal(submit(answers), pending);
await assert.rejects(pending, /offline/);
await assert.rejects(submit(answers), /offline/);
assert.equal(writes.length, 1);
assert.equal(writes[0].created_by_id, owner);
readError = false;
commit = true;
assert.equal(await submit(answers), writes[0].id);
assert.deepEqual(writes[1], writes[0]);
assert.equal(await submit(answers), stored.id);
stored.responses = { ...answers, restored: 9 };
await assert.rejects(submit(answers), /verified/);
owner = "other";
await assert.rejects(submit(answers), /Account changed/);
assert.equal(writes.length, 2);
console.log("Assessment validation, repeat scoring, submission and retry fixtures passed.");
