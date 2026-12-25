import React, { useRef, useState, useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowRight, RotateCcw } from "lucide-react";
import WorkspacePage from "@/components/common/WorkspacePage";
import AttentionDemo from "./AttentionDemo";
import { summarize } from "@/lib/attentionDemo";

const digits = [4, 3, 8, 3, 6, 2];
const target = 3;
const holds = digits.filter(digit => digit === target).length;

export default function Toolkit() {
  const { hash, key } = useLocation();
  const arrowLab = useRef(null);
  const [answers, setAnswers] = useState([]);
  const step = answers.length;
  const complete = step === digits.length;
  const { falseAlarms, misses } = complete ? summarize(digits, answers) : {};
  const [timed, setTimed] = useState(false);
  const retry = useRef(null);
  const respond = useRef(null);
  const started = useRef(false);

  useEffect(() => {
    if (hash !== "#arrow-lab") return;
    const frame = requestAnimationFrame(() => {
      arrowLab.current?.scrollIntoView({ block: "center", behavior: "instant" });
      arrowLab.current?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [hash, key]);

  useEffect(() => {
    if (complete) retry.current?.focus({ preventScroll: true });
    else if (!step && started.current) respond.current?.focus({ preventScroll: true });
  }, [complete, step]);

  return (
    <WorkspacePage eyebrow="Practice" title="AQLA Labs"
      description="Can you keep responding without pressing on 3? The six practice steps stay unsaved. After a timed run, choose Save to my Story and wait for confirmation to keep your summary.">
      <div className="mb-8 flex flex-wrap items-center gap-4">
        <button onClick={() => setTimed(true)} className="inline-flex min-h-12 items-center gap-3 rounded-full bg-primary px-6 font-medium text-primary-foreground">
          Try timed demo <ArrowRight size={16} />
        </button>
        <span className="text-sm text-muted-foreground">36 digits · 38 seconds</span>
      </div>
      {timed && <AttentionDemo onClose={() => setTimed(false)} />}
      <section aria-labelledby="lab-title" className="grid items-center gap-7 md:grid-cols-[2fr_3fr] md:gap-12">
        <div>
          <h2 id="lab-title" className="text-2xl font-light">Untimed practice</h2>
          <p className="mt-3 leading-relaxed text-muted-foreground">
            Choose <strong className="font-medium text-foreground">Respond</strong> for every digit except <strong className="text-primary">3</strong>. For a 3, choose <strong className="font-medium text-foreground">Hold</strong>.
          </p>
          <p className="mt-4 text-sm leading-relaxed text-muted-foreground">In the timed task, you hold by letting the digit pass without tapping. Here you decide when to move on.</p>
        </div>
        <div className="aqla-panel rounded-3xl p-4 sm:p-6">
          <div className="flex items-center gap-4">
            <div className="flex flex-1 gap-1.5" aria-hidden="true">
              {digits.map((_, i) => <span key={i} className={'h-1 flex-1 rounded-full ' + (i < step ? 'bg-primary' : 'bg-border')} />)}
            </div>
            <span className="text-xs tabular-nums text-muted-foreground">{step} of {digits.length} complete</span>
          </div>
          <div role="status" aria-atomic="true" className="flex min-h-40 flex-col justify-center sm:min-h-56">
            {complete ? (
              <dl className="space-y-5">
                <div><dt className="text-sm text-muted-foreground">Responded to a 3 · false alarms</dt><dd className="text-3xl tabular-nums">{falseAlarms} of {holds}</dd></div>
                <div><dt className="text-sm text-muted-foreground">Held on another digit · misses</dt><dd className="text-3xl tabular-nums">{misses} of {digits.length - holds}</dd></div>
              </dl>
            ) : (
              <div className="relative mx-auto grid size-32 place-items-center rounded-full border border-border bg-background/40 sm:size-44">
                <span className="absolute inset-3 rounded-full border border-primary/15" aria-hidden="true" />
                <span className="sr-only">Step {step + 1}. Digit </span>
                <span className="text-7xl font-light tabular-nums sm:text-8xl">{digits[step]}</span>
              </div>
            )}
          </div>
          {complete ? (
            <button ref={retry} onClick={() => { started.current = true; setAnswers([]); }} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full border border-border hover:bg-background">
              <RotateCcw size={16} /> Try again
            </button>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <button ref={respond} onClick={() => setAnswers([...answers, true])} className="min-h-12 rounded-full bg-primary font-medium text-primary-foreground hover:brightness-95">Respond</button>
              <button onClick={() => setAnswers([...answers, false])} className="min-h-12 rounded-full border border-border hover:bg-background">Hold</button>
            </div>
          )}
        </div>
      </section>
      <details className="mt-8 border-t border-border">
        <summary className="cursor-pointer py-5">How the timed demo works</summary>
        <div className="max-w-2xl space-y-3 pb-5 text-sm leading-relaxed text-muted-foreground">
          <p>The frequent response is to press. The occasional 3 asks you to interrupt that pattern. We count presses on 3 and missed presses on other digits separately because there are different numbers of opportunities for each.</p>
          <p>Four copies of each digit from 1 to 9 are shuffled. Each digit is scheduled for 850 ms, followed by a 200 ms gap. Only the first response while a digit is visible counts.</p>
          <p>This short classroom adaptation differs from the published task in length and timing. It also differs from AQLA’s saved practice task. Device delays, practice and strategy can change your result. No brain activity is measured.</p>
          <a className="inline-block text-primary underline" href="https://www.scienceofbehaviorchange.org/wp-content/uploads/2017/10/manly_etal_1999.pdf#page=3" target="_blank" rel="noopener noreferrer">Manly et al. (1999), task method, section 2.2.1 (PDF)</a>
        </div>
      </details>
      <section ref={arrowLab} id="arrow-lab" tabIndex={-1} aria-labelledby="arrow-lab-title" className="border-t border-border py-6">
        <h2 id="arrow-lab-title" className="text-2xl font-light">When the arrows disagree</h2>
        <p className="mt-3 max-w-xl leading-relaxed text-muted-foreground">
          Follow the middle arrow with the left and right keys or buttons. Compare your speed and accuracy across 24 trials. Nothing saves automatically.
        </p>
        <Link to="/experiment" state={{ from: "/toolkit" }} className="mt-3 inline-flex min-h-11 items-center gap-2 text-primary hover:underline focus-visible:outline focus-visible:outline-offset-4 focus-visible:outline-ring">
          Try the arrow experiment <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </section>
      <div className="flex flex-wrap gap-x-8 gap-y-2 border-t border-border pt-5 text-sm">
        <Link to="/tests" className="inline-flex min-h-11 items-center gap-2 text-primary hover:underline">Open practice tasks <ArrowRight size={16} /></Link>
        <Link to="/science" className="inline-flex min-h-11 items-center hover:underline">How results are measured</Link>
      </div>
    </WorkspacePage>
  );
}
