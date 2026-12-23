import { localDateKey } from "./dateKey.js";

export function checkInWindow(days, now = new Date()) {
  const first = new Date(now);
  first.setDate(first.getDate() - days + 1);
  return { start: localDateKey(first), end: localDateKey(now) };
}

function calendarDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d\d-\d\d$/.test(value)) return false;
  const date = new Date(value + "T12:00:00");
  return localDateKey(date) === value;
}

export function validCheckIns(rows, days, now = new Date()) {
  const { start, end } = checkInWindow(days, now);
  return (rows ?? []).filter(row => row && row.valid !== false &&
    calendarDate(row.date) && row.date >= start && row.date <= end &&
    ["clarity", "sleep_quality", "energy", "stress"].every(key =>
      Number.isInteger(row[key]) && row[key] >= 1 && row[key] <= 10))
    .sort((a, b) => a.date.localeCompare(b.date) ||
      (Date.parse(a.created_at) || 0) - (Date.parse(b.created_at) || 0));
}

export function average(rows, key) {
  return rows.length ? rows.reduce((sum, row) => sum + row[key], 0) / rows.length : null;
}

// Input is the chronological output of validCheckIns.
export function clarityComparison(rows) {
  if (rows.length < 5) return null;
  const size = Math.floor(rows.length / 2);
  const earlier = average(rows.slice(0, size), "clarity");
  const later = average(rows.slice(-size), "clarity");
  return { size, earlier, later, difference: later - earlier };
}

function counts(...values) {
  return values.every(value => Number.isSafeInteger(value) && value >= 0);
}

export function taskOutcome(type, raw) {
  if (!raw || raw.game_id != null) return null;
  switch (type) {
    case "reaction_time":
      return Number.isFinite(raw.mean_rt_ms) && raw.mean_rt_ms > 0
        ? ["Reaction time", raw.mean_rt_ms + " ms average"] : null;
    case "sustained_attention": {
      const missed = raw.omissions ?? raw.misses;
      const alarms = raw.false_alarms ?? raw.commission_errors;
      if (!counts(missed, alarms)) return null;
      const fraction = (errors, correct) => counts(correct) && errors + correct > 0
        ? errors + "/" + (errors + correct) : String(errors);
      return ["Sustained attention", fraction(missed, raw.hits) + " omissions · " +
        fraction(alarms, raw.correct_rejections) + " false alarms"];
    }
    case "memory_recall":
      return counts(raw.longest_forward, raw.longest_backward)
        ? ["Digit span", "Longest recall in digits · " + raw.longest_forward + " forward · " + raw.longest_backward + " backward"] : null;
    case "working_memory":
      return counts(raw.hits, raw.falseAlarms)
        ? ["Working memory", raw.hits + " hits · " + raw.falseAlarms + " false alarms"] : null;
    case "task_switching":
    case "visual_spatial":
      return counts(raw.correct, raw.rounds) && raw.rounds > 0 && raw.correct <= raw.rounds
        ? [type === "task_switching" ? "Task switching" : "Visual–spatial", raw.correct + " of " + raw.rounds + " correct"] : null;
    case "verbal_fluency":
      return counts(raw.count) ? ["Verbal fluency", raw.count + " distinct entries"] : null;
    default:
      return null;
  }
}

export function taskHistory(rows, now = new Date()) {
  const latest = new Map();
  for (const row of rows) {
    if (row?.valid !== true) continue;
    const outcome = taskOutcome(row.test_type, row.raw_results);
    const stamp = row.completed_date || row.created_at;
    if (!outcome || typeof stamp !== "string" || !calendarDate(stamp.slice(0, 10))) continue;
    const time = new Date(stamp.length === 10 ? stamp + "T00:00:00" : stamp);
    if (!Number.isFinite(time.getTime()) || time > now) continue;
    const date = localDateKey(time);
    const key = date + row.test_type;
    if (!latest.has(key) || latest.get(key).time < time) {
      latest.set(key, { key, type: row.test_type, date, time, name: outcome[0], result: outcome[1] });
    }
  }
  return Array.from(latest.values()).sort((a, b) => b.time.getTime() - a.time.getTime());
}
