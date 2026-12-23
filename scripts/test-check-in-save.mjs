import assert from "node:assert/strict";
import { createCheckInSave } from "../src/lib/checkInSave.js";

let owner = "a", online = false, committed;
const writes = [];
const client = {
  auth: { getUser: async () => ({ data: { user: { id: owner } } }) },
  from(table) {
    assert.equal(table, "daily_check_ins");
    const filters = {};
    return {
      select() { return this; },
      eq(k, v) { filters[k] = v; return this; },
      insert(row) { writes.push(row); return this; },
      async single() {
        if (online) committed = writes.at(-1);
        throw new Error("Connection dropped");
      },
      async maybeSingle() {
        assert.equal(filters.created_by_id, "a");
        assert.equal(filters.id, writes.at(-1).id);
        return { data: committed };
      },
    };
  },
};
const submit = createCheckInSave(client, "a");
const answers = { date: "2026-01-01", clarity: 7 };
const attempt = submit(answers);
assert.equal(submit(answers), attempt);
await assert.rejects(attempt);
assert.equal(writes.length, 1);
owner = "b";
await assert.rejects(submit(answers), /Account changed/);
assert.equal(writes.length, 1);
owner = "a";
online = true;
const id = await submit(answers);
assert.equal(id, writes[0].id);
assert.equal(await submit(answers), id);
assert.equal(writes.length, 2);
assert.equal(committed.created_by_id, "a");
console.log("Check-in save, lost response, retry and owner changes passed");
