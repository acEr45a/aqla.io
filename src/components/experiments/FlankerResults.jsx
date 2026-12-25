import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { arrows, interpretRun, summarizeTrials, WINDOW_MS } from "@/lib/flankerDemo";
import "./FlankerResults.css";
import SaveExperiment from "./SaveExperiment";

const ms = value => value === null ? "—" : `${Math.round(value)} ms`;
function comparison(delta) {
  if (delta === null) return "Comparison withheld. We need six correct answers per group.";
  if (delta === 0) return "The two medians matched in this run.";
  const magnitude = Math.abs(delta) < 1 ? "under 1 ms" : ms(Math.abs(delta));
  return `The median correct response was ${magnitude} ${delta > 0 ? "slower" : "faster"} with conflicting arrows.`;
}

function TrialPlot({ rows, selected, select }) {
  const [grouped, group] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    if (grouped) return;
    const events = ["pointerdown", "keydown", "click"];
    function cancel() {
      clearTimeout(timer);
      events.forEach(event => window.removeEventListener(event, cancel, true));
    }
    const timer = setTimeout(() => { cancel(); group(true); }, 900);
    events.forEach(event => window.addEventListener(event, cancel, true));
    return cancel;
  }, []); // Only the initial transition is automatic.
  const order = grouped ? [...rows].sort((a,b) => Number(a.condition === "conflicting") - Number(b.condition === "conflicting")) : rows;

  return <div className="fr-plot">
    <div className="fr-line">
      <h2>Replay a trial</h2>
      <div className="fr-switch">
        {["In order", "By condition"].map((label, i) =>
          <button key={label} aria-pressed={grouped === Boolean(i)} onClick={() => group(Boolean(i))}>{label}</button>)}
      </div>
    </div>
    <div className="fr-strip" aria-hidden="true">
      {rows.map(r => <span data-kind={r.condition} key={r.index} className={selected === r.index ? "chosen" : ""}/>)}
    </div>
    <p>● Matching · ■ Conflicting · × Wrong · – Unanswered</p>
    <p>Correct response time</p>
    <div className="fr-chart">
      {(grouped ? ["Matching", "Conflicting"] : ["Trials 1–12", "Trials 13–24"]).map(label =>
        <div className="fr-axis" key={label}>
          <strong>{label}</strong><span>{WINDOW_MS} ms</span><span>0 ms</span>
        </div>)}
      {rows.map(r => {
        const i = order.indexOf(r);
        return <button key={r.index} data-trial={r.index + 1} data-kind={r.condition}
          aria-pressed={selected === r.index}
          aria-label={`Trial ${r.index + 1}, ${r.condition}, ${r.outcome} ${ms(r.rt)}`}
          style={{ left: (i % 12) * 100 / 12 + "%", top: i < 12 ? 0 : "50%" }}
          onClick={() => select(r.index)}>
          {r.outcome === "correct" ? <i style={{ bottom: 100 * r.rt / WINDOW_MS + "%" }}/> :
            <b>{r.outcome === "wrong" ? "×" : "–"}</b>}
          <small>{r.index + 1}</small>
        </button>;
      })}
    </div>
    <p>Trial number · Select a mark to see your answer.</p>
  </div>;
}

export default function FlankerResults({ rows, run = null, prediction = null, onRetry, onClose }) {
  const heading = useRef(null);
  const replayHeading = useRef(null);
  const { feedback, stability } = useMemo(
    () => interpretRun(rows, prediction, { omitTiming: true }),
    [rows, prediction],
  );
  const [selected, setSelected] = useState(0);
  const [completed] = useState(() => run ? new Date(run.completed_at) : new Date());
  const [check, setCheck] = useState(false);
  const trial = rows[selected];
  const { matching, conflicting, difference } = summarizeTrials(rows);
  const unanswered = matching.unanswered + conflicting.unanswered;
  const wrong = matching.wrong + conflicting.wrong;
  const adjusted = check ? summarizeTrials(rows, selected).difference : null;
  useLayoutEffect(() => {
    heading.current.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: "instant" });
  }, []);
  function select(index) {
    setSelected(index);
    setCheck(false);
  }
  function inspectExample() {
    setSelected(stability.exampleIndex);
    setCheck(true);
    requestAnimationFrame(() => {
      replayHeading.current?.focus({ preventScroll: true });
      replayHeading.current?.scrollIntoView({ block: "start", behavior: "instant" });
    });
  }
  return <main className="fr-run" data-flanker-results="">
    <div className="fr-content">
      <header className="fr-line"><p>AQLA Labs · Arrow experiment</p><button onClick={onClose}>Close</button></header>
      <h1 ref={heading} tabIndex={-1}>Your run</h1>
      {feedback && <p>{feedback}</p>}
      <p className="fr-lead">{comparison(difference)}</p>
      <dl className="fr-stats">
        {[matching, conflicting].map((group, i) =>
          <div key={i} data-kind={i ? "conflicting" : "matching"}>
            <dt>{i ? "Conflicting" : "Matching"}</dt>
            <dd><strong>{ms(group.median)}</strong> {group.correct ? "median time for correct answers" : "No correct answers to time"}</dd>
            <dd>{group.correct} of 12 correct · {group.wrong} wrong · {group.unanswered} unanswered</dd>
          </div>)}
      </dl>
      {stability && (
        <section data-stability="" className="mb-6 space-y-2" aria-labelledby="stability-title">
          <h2 id="stability-title">Does one trial change the result?</h2>
          <p>We left out each trial in turn and checked whether responses to conflicting arrows were slower, faster or tied. Only correct answers affect the medians.</p>
          <ul className="flex flex-wrap gap-x-6 gap-y-1 tabular-nums">
            <li>{stability.same} unchanged</li>
            <li>{stability.changed} changed</li>
            <li>{stability.withheld} unavailable</li>
          </ul>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <button type="button" onClick={inspectExample}>Inspect trial {stability.exampleIndex + 1}</button>
            <p>{stability.changed
              ? "This is the first trial whose removal changed the outcome."
              : stability.withheld
                ? "This is the first trial whose removal left a group below six correct answers."
                : "Every check gave the same outcome. Here’s the first correct answer."}</p>
          </div>
        </section>
      )}
      <div className="fr-grid">
        <TrialPlot rows={rows} selected={selected} select={select}/>
        <aside data-replay="">
          <div aria-live="polite">
            <h2 ref={replayHeading} tabIndex={-1} className="scroll-mt-6 focus-visible:outline focus-visible:outline-offset-2 focus-visible:outline-primary">Trial {selected + 1} · {trial.condition}</h2>
            <div className="fr-arrows" aria-hidden="true">{arrows(trial)}</div>
            <p>Middle arrow pointed {trial.target}.</p>
            <p>{trial.answer ? `You chose ${trial.answer} in ${ms(trial.rt)}. ${trial.outcome === "correct" ? "Correct." : "Wrong."}` : "No answer in 1,200 ms."}</p>
          </div>
          <div className="fr-line">
            <button disabled={!selected} onClick={() => select(selected - 1)}>Previous</button>
            <button disabled={selected === 23} onClick={() => select(selected + 1)}>Next</button>
          </div>
          {trial.outcome === "correct" && <button className="fr-check" aria-expanded={check} onClick={() => setCheck(!check)}>
            {check ? "Reset comparison" : "What if this trial were missing?"}
          </button>}
          {check && <div role="status">
            <h3>Sensitivity check</h3>
            <p>Original · {comparison(difference)}</p>
            <p>Without trial {selected + 1} · {comparison(adjusted)}</p>
            {difference * adjusted < 0 && <p>Leaving out one trial reverses the direction.</p>}
            {difference !== null && adjusted !== null && Math.abs(difference - adjusted) < 1 &&
              <p>The difference changes by less than 1 ms.</p>}
          </div>}
        </aside>
      </div>
      <details>
        <summary>Review all 24 trials</summary>
        <div className="fr-table" tabIndex={0} role="region" aria-label="All responses">
          <table>
            <thead><tr>{["Trial","Arrows","Condition","Target","Answer","Time","Outcome"].map(label => <th key={label}>{label}</th>)}</tr></thead>
            <tbody>{rows.map(r => <tr key={r.index}>
              <th scope="row">{r.index + 1}</th><td>{arrows(r)}</td><td>{r.condition}</td><td>{r.target}</td>
              <td>{r.answer ?? "None"}</td><td>{ms(r.rt)}</td><td>{r.outcome}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </details>
      <p>We subtract the matching median from the conflicting median before rounding. We show the difference only with six or more correct answers per group. Practice and device delays affect timing. One run can’t measure your overall attention.</p>
      <section data-story-preview="">
        <p>{run ? "Private Story · This run" : "Story preview · This run · Unsaved"}</p>
        <time dateTime={completed.toISOString()}>{completed.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}</time>
        <h2>Middle arrow · {matching.correct + conflicting.correct} of 24 correct</h2>
        <p>{wrong} wrong · {unanswered} unanswered</p>
        <p>Repeat tomorrow with the same device and controls. {difference === null
          ? "Check whether you have enough correct answers to compare times."
          : "Do you see the same pattern in speed and accuracy?"}</p>
        {run ? <SaveExperiment run={run} /> :
          <p>Closing or trying again clears this run. It won’t appear in your private Story.</p>}
        <button onClick={onRetry}>Try again</button>
      </section>
    </div>
  </main>;
}
