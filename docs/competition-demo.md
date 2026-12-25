# AQLA competition demonstration

**Can you ignore the arrows around the one that matters?** AQLA lets you test that question, inspect your own responses and compare another attempt later.

## The 90-second guest walkthrough

Open [the arrow experiment](http://127.0.0.1:5173/experiment) before the presentation. Run it once to check the keyboard or touch controls. Start fresh for the audience. Guest results are unsaved.

| Time | What to do |
| --- | --- |
| 0–15 seconds | Choose **Start practice**. Ask the judge which way the middle arrow points. Try both examples. Predict whether conflicting arrows will slow responses or increase errors. |
| 15–51 seconds | Choose **Begin timed run**. Respond once per row using the left and right keys or buttons. Keep the window focused for all 24 trials. |
| 51–70 seconds | In **Your run**, compare the 12 matching and 12 conflicting trials. Read the correct, wrong and unanswered counts before comparing median times. Only correct answers contribute to timing. |
| 70–90 seconds | Under **Replay a trial**, select a correct response and choose **What if this trial were missing?** Explain whether excluding it changes the comparison. If there are no correct answers, inspect a missed or incorrect trial instead. |

A positive time difference means correct responses were slower with conflicting arrows in this run. A negative difference means they were faster. A tie is a valid result. With fewer than six correct responses in either condition, report counts and explain why the comparison is withheld. Avoid claiming a general attention score or a diagnosis.

## Where the cognitive story comes in

For a longer demonstration, use a dedicated test account with a working backend. Sign in **before** starting. Choose **Save to my Story** and wait for confirmation. Reload [Your Mind](http://127.0.0.1:5173/mind#experiments), select the saved run and choose **Repeat arrow experiment**. Use the same controls throughout both attempts. Save the second run, reload and check that each appears once.

Ask what changed in speed and accuracy. Practice, distractions and device latency are plausible explanations. A difference alone cannot establish a change in ability. The brain illustration organizes logged activities. Its lighting does not measure neural activity.

## If something goes wrong

- If timing or focus changes, restart the timed run. Do not present a partial result.
- If the comparison is unavailable, show trial counts. Avoid mixing input methods or comparing different tasks.
- If sign-in or saving is unavailable, stay with the guest walkthrough. If a save is uncertain, check Story before retrying. Never present a sample timeline as a participant record.
- For a second task, open [the digit demo](http://127.0.0.1:5173/#attention). Respond to each digit except 3. Report false alarms out of four and misses out of 32 separately.

## Rehearsal checks

From the repository root with dependencies and Playwright Chromium installed, run the following in order.

1. Run `npm run typecheck` and `npm run build`.
2. Run `node scripts/test-public-metadata.mjs dist` and `node scripts/verify-competition-browser.mjs`. The guest check serves built files inside Chromium with external requests blocked.
3. Run `node scripts/verify-competition-member.mjs`. It uses a temporary loopback server on port 5197 and synthetic accounts. For the Story check, install test-only PGlite separately and point `STORY_PGLITE_MODULE` at its dist/index.js if it is outside the module search path. To run only the saved experiment checks, use `node scripts/verify-competition-member.mjs experiment-history`.
4. For the live presentation on this computer, run `npm run dev -- --host 127.0.0.1 --port 5173 --strictPort` if the preview is stopped.

Local checks cannot verify hosted sign-in, email delivery, production database permissions or the competition rules. Confirm those separately before relying on them.
