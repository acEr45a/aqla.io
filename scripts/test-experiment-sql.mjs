import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

// Disposable PostgreSQL only. No connection strings or application credentials.
if (process.argv.length > 2 || process.env.STORY_DATABASE_URL) throw new Error("No database arguments allowed.");
const modulePath = process.env.STORY_PGLITE_MODULE;
const { PGlite } = await import(modulePath ? pathToFileURL(modulePath).href : "@electric-sql/pglite");
const db = new PGlite();
const owner = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const other = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const id = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const group = { correct: 10, wrong: 1, unanswered: 1, median: 301.125 };
const arrow = { matching: group, conflicting: { correct: 0, wrong: 0, unanswered: 12, median: null } };
const digit = { hits: 31, misses: 1, falseAlarms: 2, correctRejections: 2 };
const signIn = user => db.query("select set_config('request.jwt.claim.sub', $1, false)", [user]);
const save = (summary, { user = owner, kind = "arrow", protocol = 1, method = "keyboard" } = {}) =>
  db.query(`insert into public.experiment_runs (user_id,id,kind,protocol,input_method,completed_at,summary)
    values ($1,$2,$3,$4,$5,now(),$6::jsonb)`, [user, id, kind, protocol, method, JSON.stringify(summary)]);
const read = async () => (await db.query("select summary from public.experiment_runs")).rows;
const remove = async () => (await db.query("delete from public.experiment_runs returning user_id")).rows;

try {
  await db.exec(`create role anon nologin; create role authenticated nologin; create role service_role nologin;
    create schema auth; create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema auth, public to anon, authenticated;`);
  await db.query("insert into auth.users values ($1),($2)", [owner, other]);
  await db.exec(await readFile(new URL("../docs/story/experiment-runs.draft.sql", import.meta.url), "utf8"));
  await db.exec("set role anon");
  await assert.rejects(read(), { code: "42501" });
  await assert.rejects(save(arrow), { code: "42501" });
  await assert.rejects(remove(), { code: "42501" });
  await db.exec("set role authenticated");
  await assert.rejects(save(arrow), { code: "42501" });
  await signIn(owner);
  await assert.rejects(save(arrow, { user: other }), { code: "42501" });
  for (const options of [{ kind: "other" }, { protocol: 2 }, { method: "browser" }]) {
    await assert.rejects(save(arrow, options), { code: "23514" });
  }
  for (const invalid of [
    null, {}, { matching: group }, { ...arrow, trials: [] },
    ...[{ median: null }, { median: undefined }, { median: -1 }, { median: 1200 }, { median: "1" },
      { correct: "10" }, { wrong: 0.5, unanswered: 1.5 }, { wrong: -1, unanswered: 3 },
      { correct: 9 }, { answers: [] }].map(change => ({ ...arrow, matching: { ...group, ...change } })),
    { ...arrow, conflicting: { ...arrow.conflicting, median: 0 } },
  ]) await assert.rejects(save(invalid), { code: "23514" });
  for (const change of [{ hits: 30 }, { misses: null }, { hits: 33, misses: -1 },
    { falseAlarms: "2" }, { correctRejections: 1 }, { digits: [] }]) {
    await assert.rejects(save({ ...digit, ...change }, { kind: "digit" }), { code: "23514" });
  }
  await save(arrow);
  await assert.rejects(save(arrow), { code: "23505" });
  await assert.rejects(db.query("update public.experiment_runs set completed_at = now()"), { code: "42501" });
  await signIn(other);
  assert.deepEqual(await read(), []);
  assert.deepEqual(await remove(), []);
  await save(digit, { user: other, kind: "digit", method: "pointer" });
  assert.deepEqual(await read(), [{ summary: digit }]);
  assert.deepEqual(await remove(), [{ user_id: other }]);
  await signIn(owner);
  assert.deepEqual(await read(), [{ summary: arrow }]);
  await db.exec("reset role");
  await db.query("delete from auth.users where id = $1", [owner]);
  assert.deepEqual(await read(), []);
  console.log("Experiment draft passed embedded PostgreSQL checks for summaries, privileges, RLS, owner keys and deletion.");
} finally {
  await db.close();
}
