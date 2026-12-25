import React, { useId, useLayoutEffect, useRef, useState } from "react";
import { arrowGap } from "@/lib/experimentModel";
import "./ExperimentTrend.css";

const measures = {
  falseAlarms: { label: "Pressed on 3", total: 4 },
  misses: { label: "Missed other digits", total: 32 },
};
const day = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });
const timestamp = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "medium" });

function signed(value) {
  const sign = value < 0 ? "−" : value > 0 ? "+" : "";
  const magnitude = Math.abs(value);
  return sign + (magnitude && magnitude < 1 ? "<1" : Math.round(magnitude));
}

export default function ExperimentTrend({ rows, run, onSelect, disabled }) {
  if (!["keyboard", "pointer"].includes(run.input_method)) return null;
  const compatible = rows.filter(row =>
    row.user_id === run.user_id && row.kind === run.kind &&
    row.protocol === run.protocol && row.input_method === run.input_method
  ).reverse();
  if (compatible.length < 2) return null;
  return <TrendPlot rows={compatible} run={run} onSelect={onSelect} disabled={disabled} />;
}

function TrendPlot({ rows, run, onSelect, disabled }) {
  const [metric, setMetric] = useState("falseAlarms");
  const heading = useId();
  const viewport = useRef(null);
  const active = useRef(null);
  const arrow = run.kind === "arrow";
  const measure = measures[metric];
  const values = rows.map(({ summary }) => arrow ? arrowGap(summary) : summary[metric]);
  const limit = arrow
    ? values.reduce((max, n) => n === null ? max : Math.max(max, Math.ceil(Math.abs(n) / 10) * 10), 10)
    : measure.total;
  const ticks = arrow ? [limit, 0, -limit] : [limit, limit / 2, 0];
  const selected = rows.findIndex(row => row.id === run.id);
  const first = values.findIndex(value => value !== null);
  const showChange = first >= 0 && first < selected && values[selected] !== null &&
    Date.parse(rows[first].completed_at) < Date.parse(run.completed_at);
  const points = values.map((value, i) => ({
    x: `${100 * (i + 0.5) / rows.length}%`,
    y: value === null ? null : `${(arrow ? 50 : 100) * (1 - value / limit)}%`,
    label: value === null ? "Unavailable" : arrow ? signed(value) + " ms" : `${value} of ${limit}`,
  }));

  // Reveal list selections without scrolling the entire Story page.
  useLayoutEffect(() => {
    const box = viewport.current;
    const point = active.current;
    if (!point) return;
    function reveal() {
      const left = point.offsetLeft;
      if (left < box.scrollLeft || left + point.offsetWidth > box.scrollLeft + box.clientWidth) {
        box.scrollLeft = left + (point.offsetWidth - box.clientWidth) / 2;
      }
    }
    reveal();
    if (typeof ResizeObserver === "undefined") return;
    let width = box.clientWidth;
    const observer = new ResizeObserver(() => {
      if (box.clientWidth === width) return;
      width = box.clientWidth;
      reveal();
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, [selected, rows.length, run.id]);

  return (
    <section data-experiment-trend="" className="mind-trend" aria-labelledby={heading}>
      <div className="mind-trend-head">
        <h4 id={heading}>{arrow ? "Median time difference (ms)" : "Digit errors by run"}</h4>
        {!arrow && <div role="group" aria-label="Digit measure" className="mind-trend-switch">
          {Object.entries(measures).map(([key, item]) =>
            <button key={key} type="button" disabled={disabled} aria-pressed={metric === key}
              onClick={() => setMetric(key)}>{item.label}</button>
          )}
        </div>}
      </div>
      <p>{run.input_method === "keyboard" ? "Keyboard" : "Touch or mouse"} · Protocol {run.protocol} · {rows.length} runs</p>
      {arrow && <p>Conflicting minus matching, using correct responses. Positive values mean slower responses to conflicting arrows.</p>}
      <div className="mind-trend-frame">
        <svg className="mind-trend-scale" width="52" height="180" aria-hidden="true">
          {ticks.map((tick, i) =>
            <text key={tick} x="47" y={16 + i * 74} textAnchor="end" dominantBaseline="middle">
              {arrow ? signed(tick) : tick}
            </text>
          )}
        </svg>
        <div className="mind-trend-scroll" ref={viewport}>
          <div className="mind-trend-series" style={{ minWidth: `${rows.length * 88}px` }}>
            <svg aria-hidden="true" width="100%" height="148">
              {ticks.map((tick, i) =>
                <line key={tick} x2="100%" y1={74 * i} y2={74 * i} className={tick === 0 ? "reference" : "guide"} />
              )}
              {points.map(({ x, y }, i) => i > 0 && y !== null && points[i - 1].y !== null &&
                <line key={rows[i].id} x1={points[i - 1].x} y1={points[i - 1].y} x2={x} y2={y} />
              )}
              {points.map(({ x, y }, i) => y !== null &&
                <circle key={rows[i].id} cx={x} cy={y} r={selected === i ? 7 : 4.5} />
              )}
            </svg>
            {rows.map((row, i) => (
              <button key={row.id} ref={i === selected ? active : null} type="button"
                data-run-id={row.id} data-value={values[i] ?? "withheld"}
                disabled={disabled} aria-pressed={i === selected}
                aria-label={`Run ${i + 1}, ${timestamp.format(new Date(row.completed_at))}, ${arrow ? "time difference" : measure.label}, ${points[i].label}`}
                onClick={() => onSelect(row.id)}>
                <strong>{points[i].label}</strong>
                <time dateTime={row.completed_at}>{day.format(new Date(row.completed_at))}</time>
              </button>
            ))}
          </div>
        </div>
      </div>
      <p role="status">Selected run {selected + 1} · {timestamp.format(new Date(run.completed_at))} · {arrow ? "Difference" : measure.label} {points[selected].label}</p>
      {showChange && (
        <p data-run-change="">
          Change since run {first + 1} ({day.format(new Date(rows[first].completed_at))}):{" "}
          <strong>{signed(values[selected] - values[first])}{arrow ? " ms" : ""}</strong>
          {" "}({points[first].label} to {points[selected].label}).
        </p>
      )}
      <p>Runs are equally spaced, oldest first. Practice and device timing can affect results.</p>
      {values.includes(null) && <p>Gaps mark runs with fewer than six correct answers in either group.</p>}
    </section>
  );
}
