// Balanced demo sequence. The assessment uses a different target schedule.
export function makeDigits() {
  const digits = Array.from({ length: 36 }, (_, i) => (i % 9) + 1);
  for (let i = digits.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [digits[i], digits[j]] = [digits[j], digits[i]];
  }
  return digits;
}

// Each answer records whether the participant responded during that trial.
export function summarize(digits, answers) {
  if (!Array.isArray(digits) || !Array.isArray(answers)) {
    throw new TypeError("Digits and answers must be arrays.");
  }
  if (!digits.length || digits.length !== answers.length) {
    throw new RangeError("Provide one answer per digit and at least one trial.");
  }

  const counts = { hits: 0, misses: 0, falseAlarms: 0, correctRejections: 0 };
  for (let i = 0; i < digits.length; i++) {
    const digit = digits[i];
    const responded = answers[i];
    if (!Number.isInteger(digit) || digit < 1 || digit > 9) {
      throw new RangeError("Each digit must be an integer from 1 to 9.");
    }
    if (typeof responded !== "boolean") throw new TypeError("Each answer must be a boolean.");

    if (digit === 3) {
      if (responded) counts.falseAlarms++;
      else counts.correctRejections++;
    } else if (responded) counts.hits++;
    else counts.misses++;
  }
  return counts;
}
