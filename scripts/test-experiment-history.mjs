import assert from "node:assert/strict";
import { experimentStore } from "../src/lib/experimentClient.js";
import { validRun, previousRun, arrowGap } from "../src/lib/experimentModel.js";

const owner = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const group = { correct: 10, unanswered: 1, wrong: 1, median: 400 };
const row = {
  user_id: owner,
  id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  kind: "arrow",
  protocol: 1,
  input_method: "keyboard",
  completed_at: "2026-01-01T12:00:00Z",
  summary: { matching: group, conflicting: { ...group, median: 455.5 } },
};
const older = {
  ...row,
  id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
  completed_at: "2025-12-01T10:00:00Z",
};
assert.equal(arrowGap(row.summary), 55.5);
assert.equal(arrowGap({ matching: { correct: 5 }, conflicting: group }), null);
assert.equal(validRun(row, owner), true);
assert.equal(validRun({ ...row, prediction: "private" }, owner), false);
assert.equal(
  validRun({ ...row, summary: { ...row.summary, trials: [] } }, owner),
  false,
);
assert.equal(
  validRun(
    {
      ...row,
      kind: "digit",
      summary: { hits: 31, misses: 1, falseAlarms: 0, correctRejections: 4 },
    },
    owner,
  ),
  true,
);
for (const mismatch of [
  { user_id: "another-account" },
  { completed_at: row.completed_at },
  { input_method: "pointer" },
  { kind: "digit" },
  { protocol: 2 },
]) {
  assert.equal(previousRun([row, { ...older, ...mismatch }, older], 0), older);
}
for (const input_method of ["mixed", "unknown"]) {
  assert.equal(
    previousRun(
      [
        { ...row, input_method },
        { ...older, input_method },
      ],
      0,
    ),
    null,
  );
}
let identity = owner;
let response = row;
let switchUser = false;
const query = {
  select() {
    return this;
  },
  order() {
    return this;
  },
  eq() {
    return this;
  },
  insert() {
    return {
      select: () => ({ single: async () => ({ error: { code: "23505" } }) }),
    };
  },
  single: async () => ({ data: response }),
  range: async () => {
    if (switchUser) identity = "other";
    return { data: [response], count: 1 };
  },
};
const client = experimentStore({
  auth: { getUser: async () => ({ data: { user: { id: identity } } }) },
  from: () => query,
});
assert.equal(await client.save(row), row);
assert.deepEqual(await client.list(owner), [row]);
const history = Array.from({ length: 205 }, (_, i) => ({
  ...row,
  id: "cccccccc-cccc-4ccc-8ccc-" + String(i).padStart(12, "0"),
  completed_at: new Date(Date.parse(row.completed_at) - i * 60000).toISOString(),
}));
const singlePage = query.range;
const offsets = [];
query.range = async (start, end) => {
  offsets.push(start);
  return { data: history.slice(start, end + 1), count: history.length };
};
assert.deepEqual(await client.list(owner), history);
assert.deepEqual(offsets, [0, 100, 200]);
history[200] = history[0];
await assert.rejects(client.list(owner));
query.range = singlePage;
response = {
  ...row,
  summary: { ...row.summary, matching: { ...group, median: 399 } },
};
await assert.rejects(client.save(row));
response = { ...row, user_id: "other" };
await assert.rejects(client.list(owner));
response = row;
switchUser = true;
await assert.rejects(client.list(owner));
await assert.rejects(client.save(row));
await assert.rejects(client.remove(owner, row.id));
console.log(
  "Private experiment model, duplicate verification and account isolation passed.",
);
