export const WINDOW_MS = 1200;
export const GAP_MS = 300;
const directions = ["left", "right"];
const conditions = ["matching", "conflicting"];

export function makeTrials(random = Math.random) {
  const trials = Array.from({ length: 24 }, (_, i) => ({
    target: directions[i % 2], condition: conditions[Math.floor(i / 12)],
  }));
  for (let i = trials.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [trials[i], trials[j]] = [trials[j], trials[i]];
  }
  return trials.map((trial, index) => ({ ...trial, index }));
}

export function arrows({ target, condition }) {
  const center = target === "left" ? "←" : "→";
  const side = condition === "matching" ? center : center === "←" ? "→" : "←";
  return [side, side, center, side, side].join(" ");
}

export function recordTrial({ index, target, condition }, answer, rt) {
  if (!Number.isInteger(index) || index < 0 || index > 23 ||
      !directions.includes(target) || !conditions.includes(condition)) {
    throw new RangeError("Invalid trial.");
  }
  if (answer === null ? rt !== null :
    !directions.includes(answer) || !Number.isFinite(rt) || rt < 0 || rt >= WINDOW_MS) {
    throw new RangeError("Expected a direction and time inside the response window, or two nulls.");
  }
  const outcome = answer === null ? "unanswered" : answer === target ? "correct" : "wrong";
  return { index, target, condition, answer, rt, outcome };
}

function summarizeGroup(rows) {
  const times = rows.filter(row => row.outcome === "correct").map(row => row.rt).sort((a, b) => a - b);
  const correct = times.length;
  const wrong = rows.filter(row => row.outcome === "wrong").length;
  const mid = Math.floor(correct / 2);
  const median = correct ? (times[mid] + times[correct - 1 - mid]) / 2 : null;
  return { correct, wrong, unanswered: rows.length - correct - wrong, median };
}

export function summarizeTrials(rows, excludedIndex = null) {
  if (rows.length !== 24 || rows.some((row, index) => row.index !== index ||
    recordTrial(row, row.answer, row.rt).outcome !== row.outcome)) {
    throw new RangeError("Expected one complete run in trial order.");
  }
  const [matching, conflicting] = conditions.map(condition => {
    const group = rows.filter(row => row.condition === condition);
    if (group.length !== 12 || group.filter(row => row.target === "left").length !== 6) {
      throw new RangeError("Unbalanced run.");
    }
    return summarizeGroup(group.filter(row => row.index !== excludedIndex));
  });
  const difference = Math.min(matching.correct, conflicting.correct) < 6
    ? null : conflicting.median - matching.median;
  return { matching, conflicting, difference };
}

function predictionFeedback(prediction, { matching, conflicting, difference }, omitTiming) {
  const timing = difference === null ? "Too few correct answers to compare times."
    : difference === 0 ? "The median times matched."
    : `Your median response was ${difference > 0 ? "slower" : "faster"} with conflicting arrows.`;
  const mistakes = `Wrong answers · ${conflicting.wrong}/12 conflicting, ${matching.wrong}/12 matching.`;
  const timingDetail = omitTiming ? "" : ` ${timing}`;
  switch (prediction) {
    case "Slower responses":
      return `You predicted slower responses with conflicting arrows.${timingDetail}`;
    case "More mistakes":
      return `You predicted more mistakes with conflicting arrows. ${mistakes}`;
    case "Neither":
      return `You predicted neither slower responses nor more mistakes.${timingDetail} ${mistakes}`;
    default:
      return null;
  }
}

export function interpretRun(rows, prediction = null, { omitTiming = false } = {}) {
  const summary = summarizeTrials(rows);
  const feedback = predictionFeedback(prediction, summary, omitTiming);
  if (summary.difference === null) return { feedback, stability: null };

  // Include every trial in the denominator, even those outside the medians.
  let changed = 0, withheld = 0;
  let firstChange, firstWithheld;
  for (const { index } of rows) {
    const { difference } = summarizeTrials(rows, index);
    if (difference === null) {
      withheld++;
      firstWithheld ??= index;
    } else if (Math.sign(difference) !== Math.sign(summary.difference)) {
      changed++;
      firstChange ??= index;
    }
  }
  const exampleIndex = firstChange ?? firstWithheld ?? rows.findIndex(row => row.outcome === "correct");
  return { feedback, stability: { same: rows.length - changed - withheld, changed, withheld, exampleIndex } };
}
