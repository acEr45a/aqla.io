const keys = (value, fields) =>
  value &&
  typeof value === "object" &&
  Object.keys(value).sort().join(" ") === fields;
const count = (n) => Number.isInteger(n) && n >= 0;
const group = (g) =>
  keys(g, "correct median unanswered wrong") &&
  [g.correct, g.wrong, g.unanswered].every(count) &&
  g.correct + g.wrong + g.unanswered === 12 &&
  (g.correct
    ? Number.isFinite(g.median) && g.median >= 0 && g.median < 1200
    : g.median === null);

export function validRun(row, owner) {
  if (
    !owner ||
    !keys(row, "completed_at id input_method kind protocol summary user_id") ||
    row.user_id !== owner ||
    typeof row.id !== "string" ||
    !row.id ||
    typeof row.completed_at !== "string" ||
    !Number.isFinite(Date.parse(row.completed_at)) ||
    !["keyboard", "pointer", "mixed", "unknown"].includes(row.input_method) ||
    row.protocol !== 1
  )
    return false;
  const s = row.summary;
  if (row.kind === "arrow")
    return (
      keys(s, "conflicting matching") &&
      group(s.matching) &&
      group(s.conflicting)
    );
  return (
    row.kind === "digit" &&
    keys(s, "correctRejections falseAlarms hits misses") &&
    Object.values(s).every(count) &&
    s.hits + s.misses === 32 &&
    s.falseAlarms + s.correctRejections === 4
  );
}

export function previousRun(rows, index) {
  const run = rows[index];
  if (!["keyboard", "pointer"].includes(run.input_method)) return null;
  return (
    rows
      .slice(index + 1)
      .find(
        (other) =>
          other.user_id === run.user_id &&
          other.kind === run.kind &&
          other.protocol === run.protocol &&
          other.input_method === run.input_method &&
          Date.parse(other.completed_at) < Date.parse(run.completed_at),
      ) ?? null
  );
}

export function arrowGap({ matching, conflicting }) {
  return Math.min(matching.correct, conflicting.correct) < 6
    ? null
    : conflicting.median - matching.median;
}
