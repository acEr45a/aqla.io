import { PULSE_POLL_MS } from '../../shared/pulse/contracts.js';

export const PULSE_CONSENT_EVENT = 'aqla:pulse-consent';
export const PULSE_CONSENT_STORAGE = 'aqla:pulse-consent-revision';
export const pulseEnabled = (env = {}) => env.VITE_PULSE_ENABLED === 'true';
export const pulsePreview = (env = {}, search = '') => env.DEV === true && new URLSearchParams(search).get('preview') === '1';

export function announcePulseConsent(target = globalThis.window) {
  target?.dispatchEvent(new Event(PULSE_CONSENT_EVENT));
  try { target?.localStorage?.setItem(PULSE_CONSENT_STORAGE, `${Date.now()}:${Math.random()}`); } catch { /* Storage can be unavailable. */ }
}

export function createPulseClient({ enabled = false, preview = false, fetchImpl = globalThis.fetch, getSession = async () => null, endpoint = '/api/pulse' } = {}) {
  const allowed = () => enabled && !preview;
  async function request(action, body, signal, eligible = () => true) {
    if (!allowed()) throw new Error(preview ? 'Preview is read-only.' : 'The Pulse is not enabled.');
    const headers = { Accept: 'application/json' };
    if (action !== 'snapshot') {
      const session = await getSession();
      if (!session?.access_token) throw new Error('Sign in to manage Pulse sharing.');
      headers.Authorization = `Bearer ${session.access_token}`;
    }
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    if (!eligible()) throw new DOMException('Interaction expired', 'AbortError');
    if (body) headers['Content-Type'] = 'application/json';
    const response = await fetchImpl(`${endpoint}${body ? '' : `?action=${action}`}`, {
      method: body ? 'POST' : 'GET', headers, signal, cache: 'no-store',
      ...(body ? { body: JSON.stringify({ action, ...body }) } : {}),
    });
    let data;
    try { data = await response.json(); } catch { throw new Error('The Pulse returned an invalid response. Try again.'); }
    if (!response.ok) throw new Error(data?.error?.message || 'The Pulse is unavailable. Try again.');
    return data;
  }
  async function withConsent(action, body, signal, eligible = () => true) {
    const consent = await request('consent', undefined, signal);
    if (consent?.enabled !== true) return { sent: false };
    await request(action, body, signal, eligible);
    return { sent: true };
  }
  return {
    snapshot: (signal) => request('snapshot', undefined, signal),
    consent: (signal) => request('consent', undefined, signal),
    setConsent: async (enabled, signal) => {
      const result = await request('consent', { enabled }, signal);
      if (typeof result?.enabled !== 'boolean') throw new Error('Sharing could not be confirmed. Reload your preference.');
      return result;
    },
    reportActivity: (signal, eligible) => withConsent('activity', { source: 'website' }, signal, eligible),
    reportCompletion: (recordId, signal) => typeof recordId === 'string' && recordId
      ? withConsent('completion', { source: 'website', recordType: 'game_session', recordId }, signal)
      : Promise.resolve({ sent: false }),
  };
}

// Only actual interactions call this controller. There is deliberately no heartbeat timer.
export function createActivityReporter({ client, enabled = false, visible = () => true, now = Date.now, throttleMs = 60000 } = {}) {
  let lastSent = -Infinity;
  let lastAttempt = -Infinity;
  let lastInteraction = -Infinity;
  let pending = null;
  let stopped = false;
  let generation = 0;
  return {
    async interaction(event) {
      if (!enabled || stopped || event?.isTrusted !== true || !visible()) return false;
      lastInteraction = now();
      if (pending || now() - lastSent < throttleMs || now() - lastAttempt < throttleMs) return false;
      lastAttempt = now();
      const revision = generation;
      const controller = new AbortController();
      pending = controller;
      try {
        if (now() - lastInteraction > 300000 || !visible()) return false;
        const result = await client.reportActivity(controller.signal, () => !stopped && visible() && now() - lastInteraction <= 300000 && generation === revision);
        if (generation !== revision || controller.signal.aborted) return false;
        if (result.sent) lastSent = now();
        return result.sent;
      } catch { return false; }
      finally { if (pending === controller) pending = null; }
    },
    invalidate() { generation++; pending?.abort(); pending = null; },
    stop() { stopped = true; generation++; pending?.abort(); pending = null; },
  };
}

export async function reportSavedGameCompletion({ record, client, enabled = false } = {}) {
  if (!enabled || typeof record?.id !== 'string' || !record.id) return false;
  try { return (await client.reportCompletion(record.id)).sent === true; }
  catch { return false; }
}

// Visibility changes cancel both the next poll and an in-flight request.
export function createSnapshotPoller({ load, onData, onError, delay = PULSE_POLL_MS, schedule = setTimeout, cancel = clearTimeout } = {}) {
  let active = false;
  let timer;
  let controller;
  let epoch = 0;
  async function tick() {
    if (!active) return;
    const revision = epoch;
    controller = new AbortController();
    try {
      const data = await load(controller.signal);
      if (active && revision === epoch) onData(data);
    } catch (error) {
      if (active && revision === epoch && error.name !== 'AbortError') onError(error);
    } finally {
      if (active && revision === epoch) timer = schedule(tick, delay);
    }
  }
  return {
    setActive(next) {
      if (active === next) return;
      active = next; epoch++; cancel(timer); controller?.abort();
      if (active) void tick();
    },
    retry() { if (active) { epoch++; cancel(timer); controller?.abort(); void tick(); } },
    stop() { active = false; epoch++; cancel(timer); controller?.abort(); },
  };
}
