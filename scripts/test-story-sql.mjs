import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { createStoryClient } from '../src/lib/storyClient.js';
// Deliberately no URL/credentials argument: only a disposable in-memory engine.
if (process.argv.length > 2 || process.env.STORY_DATABASE_URL) throw new Error('This test accepts no database URLs or CLI arguments.');
const modulePath = process.env.STORY_PGLITE_MODULE;
let PGlite;
try { ({ PGlite } = await import(modulePath ? pathToFileURL(modulePath).href : '@electric-sql/pglite')); }
catch { throw new Error('Install test-only @electric-sql/pglite outside repo and set STORY_PGLITE_MODULE to its dist/index.js. No database was contacted.'); }
const database = new PGlite();
try {
  await database.exec(`create role anon nologin; create role authenticated nologin; create role service_role nologin;
    create schema auth; create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid$$;
    grant usage on schema auth, public to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;`);
  await database.exec(await readFile(new URL('../docs/story/schema.draft.sql', import.meta.url), 'utf8'));
  await database.exec(await readFile(new URL('../docs/story/security-tests.sql', import.meta.url), 'utf8'));
  // Exercise actual SQL DTOs through the browser factory, beyond isolated mocks.
  // Baseline tables are unrelated to this draft and intentionally empty fixtures.
  const userId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  await database.query('insert into auth.users(id) values ($1)', [userId]);
  await database.exec('set role authenticated');
  await database.query("select set_config('request.jwt.claim.sub',$1,false)", [userId]);
  const adapter = {
    auth: { getUser: async () => ({ data: { user: { id: userId } } }) },
    from() { return { select() { return this; }, eq() { return this; }, order() { return this; }, limit: async () => ({ data: [] }) }; },
    async rpc(_name, { operation, payload }) {
      try { return { data: (await database.query('select public.aqla_story($1,$2::jsonb) as snapshot', [operation, JSON.stringify(payload)])).rows[0].snapshot }; }
      catch (error) { return { error }; }
    },
  };
  const client = createStoryClient({ supabase: adapter });
  const id = number => `${String(number).padStart(8, '0')}-0000-4000-8000-000000000000`;
  assert.equal((await client.getStory({ timeZone: 'UTC' })).status, 'ready');
  const input = { kind: 'learning', durationMinutes: 50, label: '  Integration  ', requestId: id(1) };
  const started = await client.startSession(input);
  const sessionId = started.activeSession.id;
  assert.equal(started.activeSession.label, 'Integration');
  assert.equal(started.activeSession.status, 'running');
  assert.equal((await client.pauseSession({ sessionId, requestId: id(2) })).activeSession.status, 'paused');
  assert.equal((await client.resumeSession({ sessionId, requestId: id(3) })).activeSession.status, 'running');
  assert.equal((await client.finishSession({ sessionId, requestId: id(4) })).events[0].kind, 'learning_completed');
  assert.equal((await client.startSession(input)).activeSession, null, 'old cached start replay is followed by current read');
  assert.equal((await client.logRecovery({ kind: 'water', requestId: id(5) })).events.length, 2);
  const discarded = await client.startSession({ kind: 'focus', durationMinutes: 90, requestId: id(6) });
  const ended = await client.discardSession({ sessionId: discarded.activeSession.id, requestId: id(7) });
  assert.equal(ended.activeSession, null);
  assert.equal(ended.events.length, 2);
  console.log('Story SQL tests passed: real embedded PostgreSQL schema, RPC, role privileges and RLS.');
  console.log('Story SQL/client integration passed: actual SQL DTOs through injected client; baseline reads use empty fixtures.');
  console.log('Not proven: two-connection race, deployed Supabase grants/auth integration or production migration compatibility.');
} finally { await database.close(); }
