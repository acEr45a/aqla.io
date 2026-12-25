import React, { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import {
  listExperimentRuns,
  deleteExperimentRun,
} from "@/lib/experimentClient";
import { arrowGap, previousRun } from "@/lib/experimentModel";
import AttentionDemo from "@/pages/AttentionDemo";
import ExperimentTrend from "./ExperimentTrend";
import "./ExperimentHistory.css";

const methods = {
  keyboard: "Keyboard",
  pointer: "Touch or mouse",
  mixed: "Mixed controls",
  unknown: "No response",
};
const date = (row) =>
  new Date(row.completed_at).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "medium",
  });
const labels = { arrow: "Arrows", digit: "Digits" };
function metrics(run) {
  const s = run.summary;
  if (run.kind === "digit")
    return [
      ["Pressed on 3", s.falseAlarms, " / 4"],
      ["Missed other digits", s.misses, " / 32"],
    ];
  const { matching: a, conflicting: b } = s;
  return [
    ["Time difference", arrowGap(s), " ms"],
    ["Matching median", a.correct >= 6 ? a.median : null, " ms"],
    ["Conflicting median", b.correct >= 6 ? b.median : null, " ms"],
    ["Wrong · matching", a.wrong, " / 12"],
    ["Wrong · conflicting", b.wrong, " / 12"],
    ["No answer · matching", a.unanswered, " / 12"],
    ["No answer · conflicting", b.unanswered, " / 12"],
  ];
}
function display(n, unit, delta = false) {
  if (n === null) return "—";
  const sign = n < 0 ? "−" : delta && n > 0 ? "+" : "";
  return sign + (n && Math.abs(n) < 1 ? "<1" : Math.round(Math.abs(n))) + unit;
}
function Comparison({ run, prior }) {
  const before = prior && metrics(prior);
  return (
    <div>
      <h3>{date(run)}</h3>
      <p>
        {methods[run.input_method]} · Protocol {run.protocol}
      </p>
      {prior ? (
        <p>Compared with {date(prior)} using the same controls.</p>
      ) : (
        <p>
          {["mixed", "unknown"].includes(run.input_method)
            ? "Use one input method throughout a run to compare it with others."
            : "No earlier run with the same controls and protocol."}
        </p>
      )}
      <table>
        <caption className="sr-only">
          {labels[run.kind]} results. Change is selected minus earlier.
        </caption>
        <thead>
          <tr>
            <th scope="col">Measure</th>
            <th scope="col">Selected</th>
            {prior && (
              <>
                <th scope="col">Earlier</th>
                <th scope="col">Change</th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {metrics(run).map(([label, n, unit], i) => {
            const old = before?.[i][1];
            return (
              <tr key={label}>
                <th scope="row">{label}</th>
                <td>{display(n, unit)}</td>
                {prior && (
                  <>
                    <td>{display(old, unit)}</td>
                    <td>
                      {display(
                        n === null || old === null ? null : n - old,
                        unit === " ms" ? unit : "",
                        true,
                      )}
                    </td>
                  </>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
      {run.kind === "arrow" && (
        <p>
          Time difference is the conflicting median minus the matching median.
          Positive means slower on conflicting rows. Each median needs six
          correct answers. A dash means too few. Changes use unrounded times.
        </p>
      )}
      <p>
        Practice and device changes can affect results. Use the same device next
        time.
      </p>
    </div>
  );
}

function History({ owner }) {
  const location = useLocation();
  const heading = useRef(null);
  const [choice, choose] = useState(null);
  const [selected, select] = useState(null);
  const [records, setRecords] = useState(null);
  const [issue, setIssue] = useState(false);
  const [revision, refresh] = useState(0);
  const [digit, open] = useState(false);
  const [removing, remove] = useState(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (location.hash === "#experiments") {
      heading.current.focus({ preventScroll: true });
      heading.current.scrollIntoView({ block: "start" });
    }
  }, [location.key, location.hash]);
  useEffect(() => {
    let active = true;
    setIssue(false);
    setRecords(null);
    listExperimentRuns(owner)
      .then((rows) => {
        if (!active) return;
        setRecords(rows);
        choose((current) => current ?? rows[0]?.kind ?? "arrow");
        select(null);
      })
      .catch(() => {
        if (active) setIssue(true);
      });
    return () => {
      active = false;
    };
  }, [owner, revision]);
  const kind = choice ?? "arrow";
  const rows = records?.filter((r) => r.kind === kind) ?? [];
  const index = Math.max(
    0,
    rows.findIndex((r) => r.id === selected),
  );
  const run = rows[index];
  function pick(id) {
    select(id);
    remove(null);
    setFailed(false);
  }
  async function discard() {
    setBusy(true);
    setFailed(false);
    try {
      await deleteExperimentRun(owner, run.id);
      setRecords(records.filter((r) => r.id !== run.id));
      pick(null);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      id="experiments"
      className="mind-runs"
      aria-labelledby="experiment-heading"
    >
      <div className="mind-section-heading">
        <div>
          <h2 id="experiment-heading" tabIndex={-1} ref={heading}>
            Your experiments
          </h2>
          <p>Only you · All dates · Newest first</p>
        </div>
        <div className="cog-segment" role="group" aria-label="Experiment">
          {Object.entries(labels).map(([key, label]) => (
            <button
              key={key}
              disabled={busy}
              aria-pressed={kind === key}
              onClick={() => {
                choose(key);
                pick(null);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <h3>
        {kind === "arrow"
          ? "Do conflicting arrows slow you down?"
          : "Can you stop on 3?"}
      </h3>
      {issue ? (
        <p role="alert">
          Experiment history unavailable.{" "}
          <button onClick={() => refresh((n) => n + 1)}>Retry</button>
        </p>
      ) : !records ? (
        <p role="status">Loading saved runs…</p>
      ) : !run ? (
        <p>
          Finish a run and choose “Save to my Story” to start a record here.
        </p>
      ) : (
        <>
          <ExperimentTrend
            rows={rows}
            run={run}
            onSelect={pick}
            disabled={busy}
          />
          <div className="mind-runs-grid">
            <div className="mind-run-list" role="group" aria-label="Saved runs">
              {rows.map((r) => (
                <button
                  key={r.id}
                  disabled={busy}
                  aria-pressed={r.id === run.id}
                  onClick={() => pick(r.id)}
                >
                  <time dateTime={r.completed_at}>{date(r)}</time>
                  <span>
                    {methods[r.input_method]} ·{" "}
                    {kind === "arrow"
                      ? display(arrowGap(r.summary), " ms") + " difference"
                      : r.summary.falseAlarms + " of 4 pressed on 3"}
                  </span>
                </button>
              ))}
            </div>
            <Comparison run={run} prior={previousRun(rows, index)} />
          </div>
        </>
      )}
      <div className="mind-run-actions">
        {kind === "arrow" ? (
          <Link to="/experiment" state={{ from: "/mind#experiments" }}>
            {run ? "Repeat" : "Start"} arrow experiment
          </Link>
        ) : (
          <button onClick={() => open(true)}>
            {run ? "Repeat" : "Start"} digit experiment
          </button>
        )}
        {run &&
          (removing === run.id ? (
            <>
              <span>Delete this run permanently?</span>
              <button disabled={busy} onClick={discard}>
                Confirm deletion
              </button>
              <button disabled={busy} onClick={() => pick(run.id)}>
                Cancel
              </button>
            </>
          ) : (
            <button onClick={() => remove(run.id)}>Delete run</button>
          ))}
      </div>
      {failed && (
        <p role="alert">
          Deletion unconfirmed.{" "}
          <button
            onClick={() => {
              pick(null);
              refresh((n) => n + 1);
            }}
          >
            Reload history
          </button>
        </p>
      )}
      {digit && (
        <AttentionDemo
          onClose={() => {
            open(false);
            refresh((n) => n + 1);
          }}
        />
      )}
    </section>
  );
}

export default function ExperimentHistory() {
  const { user, isAuthenticated } = useAuth();
  const location = useLocation();
  return isAuthenticated && user?.id ? (
    <History key={user.id + location.key} owner={user.id} />
  ) : null;
}
