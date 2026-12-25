import React, { useCallback, useLayoutEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, X } from "lucide-react";
import { arrows, GAP_MS, makeTrials, recordTrial, summarizeTrials, WINDOW_MS } from "@/lib/flankerDemo";
import { startExperiment, useExperimentIdentity } from "@/components/experiments/SaveExperiment";
import FlankerResults from "@/components/experiments/FlankerResults";
import "./FlankerDemo.css";

const examples = [
  { index: 0, target: "right", condition: "matching" },
  { index: 1, target: "left", condition: "conflicting" },
];
const maxDelay = 200;

// A held Enter can generate fresh native clicks even after focus changes.
function preventRepeatedActivation(event) {
  if (event.repeat && (event.key === "Enter" || event.key === " ")) event.preventDefault();
}

function ArrowRow({ trial }) {
  const sequence = arrows(trial);
  return (
    <div className="fl-row" data-arrows="" role="img" aria-label={sequence}>
      <span className="sr-only">{sequence}</span>
      {sequence.trim().split(/\s+/).map((arrow, index) => (
        <svg key={index} viewBox="0 0 100 100" aria-hidden="true">
          <path transform={arrow === "←" ? "rotate(180 50 50)" : undefined}
            fill="currentColor" d="M3 42H66L39 15L50 4L96 50L50 96L39 85L66 58H3Z" />
        </svg>
      ))}
    </div>
  );
}

function Directions({ respond }) {
  useLayoutEffect(() => {
    function key(event) {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      if (!event.repeat) respond(event.key === "ArrowLeft" ? "left" : "right", "keyboard");
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [respond]);

  return (
    <div className="fl-directions">
      {["left", "right"].map(direction => (
        <button key={direction}
          onPointerDown={event => {
            if (event.isPrimary && event.button === 0) respond(direction, "pointer");
          }}
          onClick={event => {
            // Pointer responses were already recorded on press. Keep keyboard and assistive clicks.
            if (event.detail === 0) respond(direction, "keyboard");
          }}>
          {direction === "left" ? <><ArrowLeft aria-hidden="true" /> Left</> : <>Right <ArrowRight aria-hidden="true" /></>}
        </button>
      ))}
    </div>
  );
}

function Header({ close, running = false }) {
  return (
    <header>
      <span><strong>AQLA</strong> Labs · Unsaved</span>
      <button onClick={close}>{running ? "Stop" : "Close"} <X size={18} aria-hidden="true" /></button>
    </header>
  );
}

function TimedRun({ close, interrupt, finish, experiment }) {
  const heading = useRef(null);
  const [trials] = useState(() => makeTrials());
  const [step, setStep] = useState(0);
  const index = Math.floor(step / 2);
  const visible = step % 2 === 0;
  const rows = useRef([]);
  const onset = useRef(null);
  const deadline = useRef(null);
  const response = useRef(null);

  useLayoutEffect(() => {
    heading.current.focus({ preventScroll: true });
    const hidden = () => { if (document.hidden) interrupt(); };
    window.addEventListener("blur", interrupt);
    window.addEventListener("pagehide", interrupt);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      window.removeEventListener("blur", interrupt);
      window.removeEventListener("pagehide", interrupt);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, [interrupt]);

  // Timestamp each committed display. Check late timer callbacks and late renders.
  useLayoutEffect(() => {
    const now = performance.now();
    if (document.hidden || (step > 0 && now > deadline.current + maxDelay)) {
      interrupt();
      return;
    }
    response.current = null;
    onset.current = visible ? now : null;
    const duration = visible ? WINDOW_MS : GAP_MS;
    deadline.current = now + duration;
    let timer;
    function advance() {
      const remaining = deadline.current - performance.now();
      if (document.hidden || remaining < -maxDelay) return interrupt();
      if (remaining > 0) {
        timer = setTimeout(advance, remaining);
        return;
      }
      onset.current = null;
      if (visible) rows.current.push(response.current ?? recordTrial(trials[index], null, null));
      if (step + 1 === trials.length * 2) finish(rows.current);
      else setStep(step + 1);
    }
    timer = setTimeout(advance, duration);
    return () => clearTimeout(timer);
  }, [step, visible, index, trials, interrupt, finish]);

  function respond(direction, method) {
    if (onset.current === null || response.current || document.hidden) return;
    const elapsed = performance.now() - onset.current;
    if (elapsed >= 0 && elapsed < WINDOW_MS) {
      response.current = recordTrial(trials[index], direction, elapsed);
      experiment?.recordInput(method);
    }
  }

  return (
    <main className="fl-page fl-run" data-phase={visible ? "stimulus" : "gap"} data-trial={index + 1}
      onKeyDownCapture={preventRepeatedActivation}>
      <Header close={close} running />
      <h1 ref={heading} tabIndex={-1} className="fl-index">Trial {index + 1} / {trials.length}</h1>
      <div className="fl-field">{visible && <ArrowRow trial={trials[index]} />}</div>
      <Directions respond={respond} />
    </main>
  );
}

export default function FlankerDemo() {
  const { owner, key } = useExperimentIdentity();
  return <ArrowController key={key} owner={owner} />;
}

function ArrowController({ owner }) {
  const { state } = useLocation();
  const navigate = useNavigate();
  const origin = state?.from === "/toolkit" ? "/toolkit#arrow-lab"
    : ["/docs#experiment", "/#attention", "/mind#experiments"].includes(state?.from) ? state.from : "/#home";
  const close = useCallback(() => navigate(origin, { replace: true }), [navigate, origin]);
  const [phase, setPhase] = useState("intro");
  const [prediction, setPrediction] = useState(null);
  const [example, setExample] = useState(0);
  const [answer, setAnswer] = useState(null);
  const [rows, setRows] = useState(null);
  const [experiment, setExperiment] = useState(null);
  const [run, setRun] = useState(null);
  const heading = useRef(null);
  const next = useRef(null);
  const trial = examples[example];
  const interrupt = useCallback(() => setPhase("interrupted"), []);
  const finish = useCallback(records => {
    if (experiment) {
      const { matching, conflicting } = summarizeTrials(records);
      setRun(experiment.complete({ matching, conflicting }));
    }
    setRows(records);
    setPhase("results");
  }, [experiment]);

  useLayoutEffect(() => {
    function escape(event) {
      if (event.key === "Escape" && !event.defaultPrevented) close();
    }
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [close]);

  useLayoutEffect(() => {
    if (phase === "results") return;
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, [phase, example]);

  useLayoutEffect(() => {
    if (answer) next.current?.focus();
  }, [answer]);

  function practice(index) {
    setExample(index);
    setAnswer(null);
    setPhase("practice");
  }
  function begin() {
    setExperiment(startExperiment("arrow", owner));
    setPhase("run");
  }
  function restart() {
    setExperiment(null);
    setRun(null);
    setRows(null);
    setPrediction(null);
    setAnswer(null);
    setExample(0);
    setPhase("intro");
  }

  if (phase === "results") {
    return <FlankerResults rows={rows} run={run} prediction={prediction} onRetry={restart} onClose={close} />;
  }
  if (phase === "run") {
    return <TimedRun close={close} interrupt={interrupt} finish={finish} experiment={experiment} />;
  }

  return (
    <main className="fl-page" data-phase={phase} onKeyDownCapture={preventRepeatedActivation}>
      <Header close={close} />
      {phase === "intro" ? (
        <div className="fl-intro">
          <div>
            <p className="fl-label">Arrow experiment</p>
            <h1 ref={heading} tabIndex={-1}>When the arrows disagree, <em>what changes for you?</em></h1>
            <p>Does it take longer to answer when the surrounding arrows point the other way?</p>
              <p>Follow the middle arrow. Press the left or right arrow key, or tap the matching button.</p>
          </div>
          <figure>
            <div className="fl-examples">
              <ArrowRow trial={examples[0]} />
              <ArrowRow trial={{ ...examples[1], target: "right" }} />
            </div>
            <figcaption>In both rows, the middle arrow points right.</figcaption>
          </figure>
          <fieldset>
            <legend>Your prediction <span>Optional</span></legend>
            <div className="fl-options">
              {["Slower responses", "More mistakes", "Neither"].map(option => (
                <button key={option} aria-pressed={prediction === option}
                  onClick={() => setPrediction(prediction === option ? null : option)}>{option}</button>
              ))}
            </div>
          </fieldset>
          <div className="fl-start">
            <button className="fl-primary" onClick={() => practice(0)}>Start practice <ArrowRight aria-hidden="true" /></button>
            <p>2 untimed examples, then 24 trials in 36 seconds. Afterward, compare speed and accuracy and replay individual trials.</p>
          </div>
        </div>
      ) : phase === "practice" ? (
        <section className="fl-stage">
          <p className="fl-label">Untimed practice · {example + 1} of 2</p>
          <h1 ref={heading} tabIndex={-1}>Which way does the middle arrow point?</h1>
          <ArrowRow trial={trial} />
          <div role="status">
            {answer && <p>{answer === trial.target ? "Correct." : `You chose ${answer}.`} The middle arrow points {trial.target}. The others {example ? "point the other way" : "match"}.</p>}
          </div>
          {!answer ? <Directions respond={direction => setAnswer(direction)} /> : example === 0 ? (
            <button ref={next} className="fl-primary" onClick={() => practice(1)}>Next example <ArrowRight aria-hidden="true" /></button>
          ) : (
            <>
              <p>Answer once per row within 1.2 seconds. Use the same controls throughout. Stay in this window for 36 seconds.</p>
              <div className="fl-actions">
                <button ref={next} className="fl-primary" onClick={begin}>Begin timed run</button>
                <button onClick={() => practice(0)}>Repeat practice</button>
              </div>
            </>
          )}
        </section>
      ) : (
        <section className="fl-stage">
          <h1 ref={heading} tabIndex={-1}>Run interrupted</h1>
          <p>Focus or timing changed. We discarded the partial run. Stay in this window for all 24 trials.</p>
          <div className="fl-actions">
            <button className="fl-primary" onClick={begin}>Restart timed run</button>
            <button onClick={() => practice(0)}>Repeat practice</button>
          </div>
        </section>
      )}
    </main>
  );
}
