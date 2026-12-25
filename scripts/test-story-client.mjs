import assert from 'node:assert/strict';
import { createStoryClient, StoryError } from '../src/lib/storyClient.js';
const userId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const requestId = '11111111-1111-4111-8111-111111111111';
const secondId = '22222222-2222-4222-8222-222222222222';
const snapshot = { serverNow: '2026-10-21T12:00:00Z', activeSession: null, events: [], status: 'ready', storyMessage: null };
function fixture() {
  const state = { calls: [], queries: [], rows: {}, errors: {}, rpcError: null, noUser: false, delay: false, responses: [], throwTable: null };
  const adapter = {
    auth: { getUser: async () => ({ data: { user: state.noUser ? null : { id: userId } } }) },
    from(table) {
      if (state.throwTable === table) throw new Error('query construction failed');
      const query = { table, filters: [] }; state.queries.push(query);
      return { select() { return this; }, eq(key, value) { query.filters.push([key, value]); return this; }, order() { return this; },
        limit() { return Promise.resolve({ data: state.rows[table] || [], error: state.errors[table] }); } };
    },
    async rpc(name, args) { state.calls.push({ name, ...args }); if (state.rpcHandler) return state.rpcHandler(args); if (state.delay) await new Promise(resolve => setTimeout(resolve, 10)); return state.responses.shift() || { data: snapshot, error: state.rpcError }; },
  };
  return { state, client: createStoryClient({ supabase: adapter, now: () => Date.parse(snapshot.serverNow) }) };
}
let { state, client } = fixture();
let result = await client.getStory({ timeZone: 'UTC' });
assert.equal(result.status, 'ready'); assert.equal(result.baseline.status, 'empty');
assert.ok(state.queries.every(query => query.filters.some(([key, value]) => key === 'created_by_id' && value === userId)));
state.rows.brain_domains = [{ id: 'domain', domain_key: 'focus', score: 71, data_sources: ['Original composite'], updated_at: snapshot.serverNow }];
state.errors.assessments = { code: '42P01' };
result = await client.getStory({ timeZone: 'UTC' });
assert.equal(result.baseline.status, 'unavailable'); assert.equal(result.baseline.domains[0].score, 71); assert.equal(result.status, 'ready');
state.rpcError = { code: 'PGRST202', message: 'private backend details must not escape' };
result = await client.getStory({ timeZone: 'UTC' });
assert.equal(result.status, 'unavailable'); assert.equal(result.baseline.domains.length, 1); assert.ok(!result.storyMessage.includes('private backend'));
await assert.rejects(client.getStory({ range: 'all' }), { code: 'invalid_operation' });
await assert.rejects(client.logRecovery({ kind: 'gps', requestId }), { code: 'invalid_operation' });
await assert.rejects(client.startSession({ kind: 'focus', durationMinutes: 999, requestId }), { code: 'invalid_operation' });
await assert.rejects(client.startSession({ kind: 'focus', durationMinutes: 25, requestId: 'bad' }), { code: 'invalid_operation' });
state.noUser = true;
await assert.rejects(client.getStory(), { code: 'unauthenticated' });

({ state, client } = fixture());
state.delay = true;
const input = { kind: 'focus', durationMinutes: 25, label: 'Write', requestId };
const [first, duplicate] = await Promise.all([client.startSession(input), client.startSession(input)]);
assert.deepEqual(first, duplicate); assert.equal(state.calls.length, 2); assert.equal(state.calls[0].name, 'aqla_story');
assert.equal(state.calls[1].operation, 'get');
const pending = client.startSession(input);
await assert.rejects(client.startSession({ ...input, label: 'Different' }), { code: 'conflict' }); await pending;
state.rpcError = { message: 'fetch failed' };
await assert.rejects(client.finishSession({ sessionId: userId, requestId: secondId }), { code: 'unavailable' });
const count = state.calls.length;
await assert.rejects(client.logRecovery({ kind: 'water', requestId }), { code: 'reconciliation_required' });
assert.equal(state.calls.length, count);
await client.getStory({ timeZone: 'UTC' }); // failed reread does not unlock transitions
await assert.rejects(client.logRecovery({ kind: 'water', requestId }), { code: 'reconciliation_required' });
state.rpcError = null;
await client.getStory({ timeZone: 'UTC' });
assert.equal((await client.logRecovery({ kind: 'water', requestId })).status, 'ready');
assert.ok(new StoryError('unavailable', 'Safe message') instanceof Error);

// Replayed mutation snapshot may be stale after another device's transition.
({ state, client } = fixture());
const newer = { ...snapshot, serverNow: '2026-10-21T12:05:00Z', activeSession: { id: userId, status: 'paused', kind: 'focus', label: 'Write',
  durationMinutes: 25, startedAt: snapshot.serverNow, updatedAt: snapshot.serverNow, finishedAt: null, activeSeconds: 10, remainingSeconds: 1490, deadlineAt: null } };
state.responses.push({ data: snapshot }, { data: newer });
assert.equal((await client.startSession(input)).activeSession.status, 'paused');
// A successful write whose confirmation response is lost remains unconfirmed.
state.responses.push({ data: snapshot }, { error: { message: 'confirmation lost' } });
await assert.rejects(client.logRecovery({ kind: 'break', requestId: secondId }), { code: 'unavailable' });
await assert.rejects(client.logRecovery({ kind: 'water', requestId }), { code: 'reconciliation_required' });
await client.getStory({ timeZone: 'UTC' });
assert.equal((await client.logRecovery({ kind: 'water', requestId })).status, 'ready');
state.rpcError = { code: 'PGRST301' };
await assert.rejects(client.getStory(), { code: 'unauthenticated' });
({ state, client } = fixture());
state.throwTable = 'brain_domains';
assert.equal((await client.getStory()).baseline.status, 'unavailable');
state.responses.push({ data: { ...snapshot, activeSession: { status: 'running' } } });
assert.equal((await client.getStory()).status, 'unavailable');

// A successful read captured before an uncertain write cannot reconcile it.
({ state, client } = fixture());
let releaseOldRead;
let capturedRead;
const readCaptured = new Promise(resolve => { capturedRead = resolve; });
state.rpcHandler = ({ operation }) => {
  if (operation === 'get') {
    capturedRead();
    return new Promise(resolve => { releaseOldRead = () => resolve({ data: snapshot }); });
  }
  return Promise.resolve({ error: { message: 'write response lost' } });
};
const oldRead = client.getStory({ timeZone: 'UTC' });
await readCaptured;
await assert.rejects(client.logRecovery({ kind: 'water', requestId }), { code: 'unavailable' });
releaseOldRead();
await oldRead;
await assert.rejects(client.logRecovery({ kind: 'break', requestId: secondId }), { code: 'reconciliation_required' });
state.rpcHandler = null;
await client.getStory({ timeZone: 'UTC' });
assert.equal((await client.logRecovery({ kind: 'break', requestId: secondId })).status, 'ready');
console.log('Story client tests passed');
