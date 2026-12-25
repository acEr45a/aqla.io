// Display associations only. Session duration does not measure neural activity.
export const STORY_REGIONS = Object.freeze({
  focus: 'Focus', memory: 'Memory', mental_energy: 'Mental energy',
  stress_regulation: 'Stress regulation', sleep_recovery: 'Sleep & recovery',
  cognitive_resilience: 'Cognitive resilience', lifestyle_protection: 'Lifestyle protection',
  learning_capacity: 'Learning capacity',
});
export const RECOVERY_KINDS = Object.freeze(['break', 'daylight', 'movement', 'water', 'screen_free']);
export const SESSION_DURATIONS = Object.freeze([25, 50, 90]);
export const regionForKind = kind => kind === 'focus' ? 'focus' : kind === 'learning' ? 'learning_capacity' : 'sleep_recovery';
const time = value => typeof value === 'number' ? value : Date.parse(value);
const finite = value => typeof value === 'number' && Number.isFinite(value) ? value : null;

export function getSessionTiming(session, serverNow = Date.now()) {
  if (!session) return null;
  const target = Math.max(0, Number(session.durationMinutes) * 60 || 0);
  let active = Math.max(0, finite(session.activeSeconds) ?? 0);
  // deadlineAt is authoritative and already excludes all persisted pause gaps.
  if (session.status === 'running' && session.deadlineAt && Number.isFinite(time(session.deadlineAt)) && Number.isFinite(time(serverNow))) {
    active = target - Math.max(0, (time(session.deadlineAt) - time(serverNow)) / 1000);
  }
  active = Math.min(target, Math.max(0, active));
  return { activeSeconds: active, remainingSeconds: Math.max(0, target - active),
    status: ['running', 'paused', 'ready_to_finish'].includes(session.status) && active >= target ? 'ready_to_finish' : session.status };
}

export function getRangeBounds(range = 'today', timeZone = 'UTC', now = Date.now()) {
  if (!['today', '7d', '30d'].includes(range) || !Number.isFinite(time(now))) throw new RangeError('Invalid story range.');
  let formatter;
  try { formatter = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }); }
  catch { throw new RangeError('Invalid time zone.'); }
  const localDate = instant => {
    const parts = Object.fromEntries(formatter.formatToParts(new Date(instant)).map(p => [p.type, p.value]));
    return `${parts.year}-${parts.month}-${parts.day}`;
  };
  const today = localDate(time(now));
  const shift = days => new Date(Date.parse(`${today}T12:00:00Z`) + days * 86400000).toISOString().slice(0, 10);
  // Find calendar midnight rather than subtracting 24h: DST days can be 23/25h.
  const midnight = date => {
    const center = Date.parse(`${date}T00:00:00Z`);
    let low = center - 36 * 3600000, high = center + 36 * 3600000;
    while (high - low > 1) {
      const middle = Math.floor((low + high) / 2);
      if (localDate(middle) < date) low = middle; else high = middle;
    }
    return new Date(high).toISOString();
  };
  return { start: midnight(shift(range === 'today' ? 0 : range === '7d' ? -6 : -29)), end: midnight(shift(1)), range, timeZone: formatter.resolvedOptions().timeZone };
}

export function normalizeDomain(row) {
  const key = row.domain_key;
  return { ...row, key, label: row.domain_name || STORY_REGIONS[key] || 'Recorded domain', score: finite(row.score) };
}

const recordedProvenance = row => Object.fromEntries(['data_sources', 'confidence', 'created_at', 'updated_at', 'completed_date', 'valid', 'test_type', 'normalized_score']
  .filter(key => row[key] !== undefined).map(key => [key, row[key]]));

export function buildBaselineEvents(baseline) {
  const events = [];
  for (const row of baseline.domains || []) {
    const occurredAt = row.updated_at || row.created_at;
    if (!Number.isFinite(time(occurredAt))) continue;
    events.push({ id: `domain:${row.id}`, kind: 'baseline_recorded', occurredAt,
      regionKey: row.key || row.domain_key, label: `${row.label || row.domain_name || 'Domain'} baseline recorded`, activeSeconds: null,
      recoveryKind: null, source: 'recorded_baseline', provenance: recordedProvenance(row) });
  }
  for (const row of baseline.assessments || []) {
    // Only recorded completion fields count as a completed questionnaire.
    const occurredAt = row.completed_date || row.completed_at;
    if (!Number.isFinite(time(occurredAt))) continue;
    events.push({ id: `assessment:${row.id}`, kind: 'assessment_completed', occurredAt, regionKey: null,
      label: 'Questionnaire completed', activeSeconds: null, recoveryKind: null, source: 'questionnaire', provenance: recordedProvenance(row) });
  }
  // Test rows remain in baseline.tests with their raw provenance. They are not
  // relabelled as questionnaires or used to reconstruct historic domain scores.
  return events;
}

export function filterStoryEvents(events, bounds, regionKey = null) {
  const start = time(bounds.start), end = time(bounds.end);
  return events.filter(event => time(event.occurredAt) >= start && time(event.occurredAt) < end && (!regionKey || event.regionKey === regionKey))
    .sort((a, b) => time(b.occurredAt) - time(a.occurredAt) || a.id.localeCompare(b.id));
}

export function formatActiveTime(value) {
  const seconds = Math.max(0, Math.floor(finite(value) ?? 0));
  if (seconds < 60) return seconds ? `${seconds} sec` : 'Under 1 sec';
  return `${Math.floor(seconds / 60)} min`;
}

export function buildStorySummary(events = []) {
  const focus = events.filter(event => event.kind === 'focus_completed');
  const learning = events.filter(event => event.kind === 'learning_completed');
  const recovery = events.filter(event => event.kind === 'recovery_logged');
  const seconds = rows => rows.reduce((sum, event) => sum + Math.max(0, finite(event.activeSeconds) ?? 0), 0);
  const focusSeconds = seconds(focus);
  const learningSeconds = seconds(learning);
  const completedSessions = focus.length + learning.length;
  const assessmentCount = events.filter(event => event.kind === 'assessment_completed').length;
  const baselines = events.filter(event => event.kind === 'baseline_recorded').length;
  const count = (number, label, plural = label + 's') => `${number} ${number === 1 ? label : plural}`;
  const facts = [];
  if (completedSessions) facts.push(count(completedSessions, 'session'), formatActiveTime(focusSeconds + learningSeconds) + ' active');
  if (recovery.length) facts.push(count(recovery.length, 'recovery entry', 'recovery entries'));
  if (assessmentCount) facts.push(count(assessmentCount, 'questionnaire'));
  if (baselines) facts.push(count(baselines, 'baseline record'));
  return { focusSeconds, learningSeconds, completedSessions, recoveryCount: recovery.length, assessmentCount,
    text: facts.join(' · ') || 'No recorded events in this range.' };
}
