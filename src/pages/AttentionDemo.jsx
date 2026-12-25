import React, { useLayoutEffect, useRef, useState } from "react";
import { makeDigits, summarize } from "@/lib/attentionDemo";
import SaveExperiment, { startExperiment, useExperimentIdentity } from "@/components/experiments/SaveExperiment";

const displayMs = 850;
const gapMs = 200;
const focusStyle = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary";

function ResponseCount({ label, count, total, description }) {
  return (
    <div>
      <dt className="font-medium">{label}</dt>
      <dd className="my-1 text-4xl tabular-nums">
        {count}<span className="text-xl text-muted-foreground"> of {total}</span>
      </dd>
      <dd className="leading-snug text-muted-foreground">{description}</dd>
    </div>
  );
}

export default function AttentionDemo({ onClose }) {
  const { owner, key } = useExperimentIdentity();
  return <DigitController key={key} owner={owner} onClose={onClose} />;
}

function DigitController({ owner, onClose }) {
  const experiment = useRef(null);
  const [run, setRun] = useState(null);
  const dialog = useRef(null);
  const pad = useRef(null);
  const heading = useRef(null);
  const [digits, setDigits] = useState(makeDigits);
  const [phase, setPhase] = useState("ready");
  const [index, setIndex] = useState(0);
  const answers = useRef([]);
  const pressed = useRef(false);
  const running = phase === "digit" || phase === "gap";

  useLayoutEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);

  useLayoutEffect(() => {
    dialog.current.scrollTop = 0;
    (running ? pad : heading).current.focus({ preventScroll: true });
  }, [running, phase === "done"]);

  useLayoutEffect(() => {
    if (!running) return;
    const interrupt = () => {
      answers.current = [];
      setPhase("interrupted");
    };
    const hidden = () => { if (document.hidden) interrupt(); };
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("blur", interrupt);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("blur", interrupt);
    };
  }, [running]);

  useLayoutEffect(() => {
    if (!running) return;
    const showing = phase === "digit";
    if (showing) pressed.current = false;
    const duration = showing ? displayMs : gapMs;
    const deadline = performance.now() + duration;
    const timer = setTimeout(() => {
      if (document.hidden || performance.now() > deadline + 250) {
        answers.current = [];
        setPhase("interrupted");
      } else if (showing) {
        answers.current.push(pressed.current);
        setPhase("gap");
      } else if (index === digits.length - 1) {
        setRun(experiment.current?.complete(summarize(digits, answers.current)) ?? null);
        setPhase("done");
      } else {
        setIndex(index + 1);
        setPhase("digit");
      }
    }, duration);
    return () => clearTimeout(timer);
  }, [phase, index, digits, running]);

  function begin() {
    experiment.current = startExperiment("digit", owner);
    setRun(null);
    answers.current = [];
    setDigits(makeDigits());
    setIndex(0);
    setPhase("digit");
  }

  function respond(method) {
    if (pressed.current || phase !== "digit") return;
    pressed.current = true;
    experiment.current?.recordInput(method);
  }
  const result = phase === "done" ? run?.summary ?? summarize(digits, answers.current) : null;
  return (
    <dialog ref={dialog} data-lenis-prevent="" onCancel={e => { e.preventDefault(); onClose(); }}
      aria-label="Timed attention demonstration"
      className="fixed inset-0 m-auto max-h-[94dvh] w-[min(94vw,34rem)] overflow-y-auto overscroll-contain rounded-3xl border border-border bg-background p-5 text-foreground backdrop:bg-black/80 sm:px-8 [@media(max-height:450px)]:py-2">
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="text-muted-foreground">{run ? "AQLA Labs · Digit demo" : "AQLA Labs · Unsaved"}</span>
        <button onClick={onClose} className={`min-h-11 rounded-lg px-2 text-primary hover:underline ${focusStyle}`}>{running ? "Stop" : "Close"}</button>
      </div>
      {running ? (
        <div className="text-center">
          <p className="text-sm">Respond to every digit except 3</p>
          <button ref={pad} type="button" aria-label="Respond"
            onKeyDown={event => {
              if (event.code === "Space" || event.key === "Enter") {
                event.preventDefault();
                if (!event.repeat) respond("keyboard");
              }
            }}
            onPointerDown={event => { if (event.button === 0) respond("pointer"); }}
            onClick={event => { if (event.detail === 0) respond("keyboard"); }}
            className={`my-4 flex min-h-[min(43dvh,18rem)] w-full touch-manipulation select-none flex-col items-center justify-center gap-4 rounded-2xl bg-card [@media(max-height:450px)]:my-2 [@media(max-height:450px)]:gap-1 ${focusStyle}`}>
            <span aria-live="polite" className="text-8xl font-light tabular-nums [@media(max-height:450px)]:text-7xl">{phase === "digit" ? digits[index] : " "}</span>
            <span className="text-sm text-muted-foreground">Tap here or press Space</span>
          </button>
          <p className="text-sm tabular-nums text-muted-foreground">{index + 1} / {digits.length}</p>
        </div>
      ) : result ? (
        <>
          <h2 ref={heading} tabIndex={-1} className="mt-3 text-3xl tracking-tight">Your responses</h2>
          <dl className="my-5 grid grid-cols-2 gap-4 border-y border-border py-5">
            <ResponseCount label="False alarms" count={result.falseAlarms} total={result.falseAlarms + result.correctRejections} description="Pressed on a 3" />
            <ResponseCount label="Misses" count={result.misses} total={result.misses + result.hits} description="Skipped another digit" />
          </dl>
          <p className="leading-relaxed">Only four digits required you to hold back. One extra press on a 3 changes the false alarm rate by 25 percentage points. This run alone cannot establish an attention problem.</p>
          <details className="my-4">
            <summary className={`cursor-pointer rounded-lg py-3 font-medium text-primary hover:underline ${focusStyle}`}>Review all 36 trials</summary>
            <table className="w-full text-left tabular-nums">
              <thead><tr><th>Trial</th><th>Digit</th><th>Action</th><th>Outcome</th></tr></thead>
              <tbody>{digits.map((digit, i) => {
                const hit = answers.current[i];
                return <tr key={i} className="border-t border-border"><td className="py-2">{i+1}</td><td>{digit}</td><td>{hit ? "Press" : "Hold"}</td><td>{digit === 3 ? hit ? "False alarm" : "Correct hold" : hit ? "Hit" : "Miss"}</td></tr>;
              })}</tbody>
            </table>
          </details>
          {run && <SaveExperiment run={run} onOpenStory={onClose} />}
          <button className={`min-h-12 w-full rounded-full bg-primary font-medium text-primary-foreground ${focusStyle}`}
            onClick={() => { setRun(null); setPhase("ready"); }}>New run</button>
        </>
      ) : (
        <>
          <h2 ref={heading} tabIndex={-1} className="mt-3 text-3xl tracking-tight">{phase === "interrupted" ? "Run interrupted" : "Can you stop on 3?"}</h2>
          {phase === "interrupted" && <p role="alert" className="mt-3 border-l-2 border-primary pl-3">Focus or timing changed. The partial run was discarded. Restart from the first digit when you’re ready.</p>}
          <p className="mt-3 leading-relaxed">Tap the response area or press Space once while each digit is visible. On <strong className="text-primary">3</strong>, hold back and do nothing.</p>
          <ol aria-label="Example responses" className="my-5 grid grid-cols-3 divide-x divide-border rounded-2xl bg-card py-4 text-center">
            {[8, 3, 5].map(digit => (
              <li key={digit} className={digit === 3 ? "text-primary" : "text-muted-foreground"}>
                <span className="mb-1 block text-5xl font-light">{digit}</span>
                {digit === 3 ? "Hold" : "Press"}
              </li>
            ))}
          </ol>
          <p className="mb-5 text-sm text-muted-foreground">36 digits · About 38 seconds. Stay in this window. Press Escape to exit at any time.</p>
          <button className={`min-h-12 w-full rounded-full bg-primary font-medium text-primary-foreground ${focusStyle}`} onClick={begin}>{phase === "interrupted" ? "Restart timed run" : "Begin timed run"}</button>
        </>
      )}
    </dialog>
  );
}
