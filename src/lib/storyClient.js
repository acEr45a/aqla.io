import { buildBaselineEvents, filterStoryEvents, getRangeBounds, normalizeDomain, RECOVERY_KINDS, SESSION_DURATIONS } from '../../shared/story/model.js';

export class StoryError extends Error {
  constructor(code, message) { super(message); this.name = 'StoryError'; this.code = code; }
}
const messages = {
  unauthenticated: 'Sign in to load your private story.', conflict: 'The session changed. Refresh your story before continuing.',
  invalid_operation: 'Check the session details and try again.', unavailable: 'Story storage is unavailable. Please try again later.',
  reconciliation_required: 'Refresh your story to confirm the last action before continuing.',
};
function classify(error) {
  if (error instanceof StoryError) return error;
  const marker = String(error?.message || '');
  const code = ['28000', 'PGRST301', 'PGRST302'].includes(error?.code) || error?.status === 401 || /STORY_UNAUTHENTICATED/.test(marker) ? 'unauthenticated'
    : error?.code === '23505' || /STORY_CONFLICT/.test(marker) ? 'conflict'
      : ['22023', '22P02'].includes(error?.code) || /STORY_INVALID/.test(marker) ? 'invalid_operation' : 'unavailable';
  return new StoryError(code, messages[code]);
}
const uuid = value => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
const defaultZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
const validDate = value => typeof value === 'string' && Number.isFinite(Date.parse(value));
const nonnegative = value => typeof value === 'number' && Number.isFinite(value) && value >= 0;
function validSnapshot(data) {
  if (!data || data.status !== 'ready' || !validDate(data.serverNow) || !Array.isArray(data.events) || data.activeSession === undefined) return false;
  const session = data.activeSession;
  if (session !== null && (!uuid(session.id) || !['focus', 'learning'].includes(session.kind) || typeof session.label !== 'string'
    || !SESSION_DURATIONS.includes(session.durationMinutes) || !['running', 'paused', 'ready_to_finish'].includes(session.status)
    || !validDate(session.startedAt) || !validDate(session.updatedAt) || session.finishedAt !== null
    || !nonnegative(session.activeSeconds) || !nonnegative(session.remainingSeconds)
    || session.activeSeconds > session.durationMinutes * 60 || session.remainingSeconds > session.durationMinutes * 60
    || (session.deadlineAt !== null && !validDate(session.deadlineAt)) || (session.status === 'running' && session.deadlineAt === null))) return false;
  return data.events.every(event => uuid(event.id) && ['focus_completed', 'learning_completed', 'recovery_logged'].includes(event.kind)
    && validDate(event.occurredAt) && typeof event.label === 'string' && (event.activeSeconds === null || nonnegative(event.activeSeconds)));
}

export function createStoryClient({ supabase, now = Date.now }) {
  let needsReconciliation = false;
  let reconciliationEpoch = 0;
  const pending = new Map();
  async function identity() {
    let result;
    try { result = await supabase.auth.getUser(); } catch (error) { throw classify(error); }
    if (result.error) throw classify(result.error);
    if (!result.data?.user?.id) throw new StoryError('unauthenticated', messages.unauthenticated);
    return result.data.user.id;
  }
  async function baselineFor(userId) {
    const tables = ['brain_domains', 'assessments', 'cognitive_tests'];
    const results = await Promise.allSettled(tables.map(table => Promise.resolve().then(() => supabase.from(table).select('*').eq('created_by_id', userId).order('created_at', { ascending: false }).limit(table === 'brain_domains' ? 64 : 500))));
    const values = results.map(result => result.status === 'fulfilled' && !result.value.error && Array.isArray(result.value.data) ? result.value.data : null);
    const failed = values.some(value => value === null);
    return { status: failed ? 'unavailable' : values.some(value => value?.length) ? 'ready' : 'empty',
      domains: (values[0] || []).map(normalizeDomain), assessments: values[1] || [], tests: values[2] || [],
      message: failed ? 'Some recorded baseline data could not be loaded. Available records are shown.'
        : values.some((value, index) => value.length >= (index === 0 ? 64 : 500)) ? 'Showing the latest recorded baseline records; older records are not included.' : null };
  }
  async function rpc(operation, payload) {
    try {
      const { data, error } = await supabase.rpc('aqla_story', { operation, payload });
      if (error) throw error;
      if (!validSnapshot(data)) throw new Error('Invalid story response');
      return data;
    } catch (error) { throw classify(error); }
  }
  function compose(story, baseline, range, timeZone) {
    const bounds = getRangeBounds(range, timeZone, story.serverNow);
    return { ...story, range, baseline, events: filterStoryEvents([...story.events, ...buildBaselineEvents(baseline)], bounds), storyMessage: story.storyMessage || null };
  }
  async function getStory({ range = 'today', timeZone = defaultZone() } = {}) {
    const readEpoch = reconciliationEpoch;
    try { timeZone = getRangeBounds(range, timeZone, now()).timeZone; } catch { throw new StoryError('invalid_operation', messages.invalid_operation); }
    const userId = await identity();
    const [storyResult, baseline] = await Promise.all([rpc('get', { range, timeZone }).then(data => ({ data }), error => ({ error })), baselineFor(userId)]);
    if (storyResult.error) {
      if (storyResult.error.code === 'unauthenticated') throw storyResult.error;
      return { serverNow: null, range, activeSession: null, events: filterStoryEvents(buildBaselineEvents(baseline), getRangeBounds(range, timeZone, now())),
        baseline, status: 'unavailable', storyMessage: storyResult.error.message };
    }
    if (readEpoch === reconciliationEpoch) needsReconciliation = false;
    return compose(storyResult.data, baseline, range, timeZone);
  }
  function mutate(operation, input = {}) {
    const { requestId, sessionId } = input;
    if (!uuid(requestId) || (['pause', 'resume', 'finish', 'discard'].includes(operation) && !uuid(sessionId))) return Promise.reject(new StoryError('invalid_operation', messages.invalid_operation));
    if (operation === 'start' && (!['focus', 'learning'].includes(input.kind) || !SESSION_DURATIONS.includes(input.durationMinutes) || (input.label != null && (typeof input.label !== 'string' || input.label.trim().length > 80)))) return Promise.reject(new StoryError('invalid_operation', messages.invalid_operation));
    if (operation === 'recovery' && !RECOVERY_KINDS.includes(input.kind)) return Promise.reject(new StoryError('invalid_operation', messages.invalid_operation));
    const timeZone = defaultZone();
    const payload = { ...input, timeZone, range: 'today' };
    const signature = JSON.stringify({ operation, payload });
    const prior = pending.get(requestId);
    if (prior) return prior.signature === signature ? prior.promise : Promise.reject(new StoryError('conflict', messages.conflict));
    if (needsReconciliation) return Promise.reject(new StoryError('reconciliation_required', messages.reconciliation_required));
    reconciliationEpoch++;
    const promise = (async () => {
      const userId = await identity();
      let story;
      try {
        await rpc(operation, payload);
        // A replay returns the original result by contract; subsequent transitions
        // may already exist. Confirm current server state before rendering it.
        story = await rpc('get', { range: 'today', timeZone });
      }
      catch (error) {
        if (['unavailable', 'conflict'].includes(error.code)) { needsReconciliation = true; reconciliationEpoch++; }
        throw error;
      }
      return compose(story, await baselineFor(userId), 'today', timeZone);
    })().finally(() => pending.delete(requestId));
    pending.set(requestId, { signature, promise });
    return promise;
  }
  return { getStory, startSession: input => mutate('start', input), pauseSession: input => mutate('pause', input),
    resumeSession: input => mutate('resume', input), finishSession: input => mutate('finish', input),
    discardSession: input => mutate('discard', input), logRecovery: input => mutate('recovery', input) };
}

// Lazy import keeps the pure injected factory usable in Node without browser env.
let singleton;
const defaultClient = async () => singleton || (singleton = import('./supabase.js').then(({ supabase }) => createStoryClient({ supabase })));
export const storyClient = Object.fromEntries(['getStory', 'startSession', 'pauseSession', 'resumeSession', 'finishSession', 'discardSession', 'logRecovery']
  .map(method => [method, async (...args) => (await defaultClient())[method](...args)]));
export default storyClient;
