import React, { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/AuthContext";
import { CHAPTERS } from "@/lib/assessmentData";
import { isChapterComplete, isCompleteAssessment } from "@/lib/scoring";
import { createSubmission } from "@/lib/assessmentSubmission";
import useHomePath from "@/lib/useHomePath";
import { ArrowRight, ArrowLeft } from "lucide-react";

function Scale({ value, onChange, low, high }) {
  return (
    <div>
      <div className="grid grid-cols-5 gap-1.5 md:grid-cols-10 md:gap-2">
        {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
          <button key={n} onClick={() => onChange(n)} aria-pressed={value === n}
            aria-label={`${n} of 10${n === 1 ? ", " + low : n === 10 ? ", " + high : ""}`}
            className={`min-w-[44px] min-h-[44px] rounded-lg border text-sm tabular-nums transition-all ${
              value === n ? "bg-primary text-primary-foreground border-primary font-semibold"
                : n <= (value || 0) ? "bg-primary/15 border-primary/30 text-foreground"
                : "border-border text-muted-foreground hover:border-foreground/30"}`}>
            {n}
          </button>
        ))}
      </div>
      <div className="flex justify-between gap-3 mt-2 text-xs text-muted-foreground">
        <span>1 · {low}</span><span className="text-right">10 · {high}</span>
      </div>
    </div>
  );
}

function Choice({ value, onChange, options }) {
  return (
    <div className="flex flex-wrap gap-2.5">
      {options.map((o) => (
        <button key={o.value} onClick={() => onChange(o.value)} aria-pressed={value === o.value}
          className={`max-w-full min-h-[44px] min-w-[44px] px-5 py-3 rounded-full border text-sm transition-all ${
            value === o.value ? "bg-foreground text-background border-foreground font-medium"
              : "border-border text-muted-foreground hover:border-foreground/30 hover:text-foreground"}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export default function Assessment() {
  const { user, isLoadingAuth } = useAuth();
  if (isLoadingAuth) return <p role="status">Checking your account…</p>;
  if (!user?.id) return <p role="alert">Sign in to complete your assessment.</p>;
  return <Questionnaire key={user.id} owner={user.id} />;
}

function Questionnaire({ owner }) {
  const navigate = useNavigate();
  const homePath = useHomePath();
  const [chapter, setChapter] = useState(0);
  const [responses, setResponses] = useState({});
  const [saving, setSaving] = useState(false);
  const ch = CHAPTERS[chapter];
  const reduceMotion = useReducedMotion();
  const heading = useRef(null);
  const answeredCount = ch.questions.filter(q => Object.hasOwn(responses, q.key)).length;
  React.useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [chapter]);

  const [failed, setFailed] = useState(false);
  const [submit] = useState(() => createSubmission(supabase, owner));
  const locked = useRef(false);
  const answered = isChapterComplete(ch, responses);

  const next = async () => {
    if (locked.current || !answered) return;
    if (chapter < CHAPTERS.length - 1) { setChapter(chapter + 1); return; }
    if (!isCompleteAssessment(responses)) return;
    locked.current = true;
    setSaving(true);
    setFailed(false);
    try {
      const id = await submit(responses);
      navigate("/analysis?assessment=" + id);
    } catch {
      locked.current = false;
      setFailed(true);
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-background aqla-glow">
      <div className="max-w-6xl mx-auto px-6 py-10 grid lg:grid-cols-[1fr_320px] gap-16">
        <div className="min-w-0 [&_button:focus-visible]:outline [&_button:focus-visible]:outline-2 [&_button:focus-visible]:outline-offset-2 [&_button:focus-visible]:outline-primary">
          <p className="text-xs text-muted-foreground tracking-widest uppercase">
            Optional questionnaire · Chapter {chapter + 1} of {CHAPTERS.length}
          </p>
            <motion.div key={ch.id} initial={reduceMotion ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}>
              <h1 ref={heading} tabIndex={-1} className="outline-none mt-3 text-3xl md:text-4xl font-light text-foreground">{ch.title}</h1>
              <p className="mt-2 text-muted-foreground">{ch.subtitle}</p>
              {chapter === 0 && <p className="mt-3 text-sm leading-6 text-muted-foreground">
                These 20 questions capture how you describe your day. Answers are saved only when you submit. Leaving this page clears unfinished answers.
              </p>}
              <fieldset disabled={saving || failed} className="mt-10 min-w-0 space-y-10">
                {ch.questions.map((q) => (
                  <div key={q.key} role="group" aria-label={q.label}>
                    <p className="text-foreground mb-4 leading-relaxed">{q.label}</p>
                    {q.type === "scale" ? (
                      <Scale value={responses[q.key]} onChange={(v) => setResponses({ ...responses, [q.key]: v })} low={q.low} high={q.high} />
                    ) : (
                      <Choice value={responses[q.key]} onChange={(v) => setResponses({ ...responses, [q.key]: v })} options={q.options} />
                    )}
                  </div>
                ))}
              </fieldset>
            </motion.div>
          <div className="mt-8 flex items-center gap-4 text-sm text-muted-foreground">
            <progress className="h-1.5 min-w-0 flex-1 accent-primary" aria-label="Questions answered in this chapter" max={ch.questions.length} value={answeredCount} />
            <span role="status">{answeredCount} of {ch.questions.length} answered</span>
          </div>
          {failed && <p role="alert" className="mt-6">We couldn’t confirm your save. Retry with the same answers and account.</p>}
          <div className="mt-5 flex flex-wrap gap-2 items-center justify-between">
            <button disabled={saving} onClick={() => (chapter > 0 && !failed ? setChapter(chapter - 1) : navigate(homePath))}
              className="inline-flex min-h-[44px] min-w-[44px] items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors">
              <ArrowLeft className="w-4 h-4" /> {failed || chapter === 0 ? "Exit" : "Back"}
            </button>
            <button onClick={next} disabled={!answered || saving}
              className="inline-flex min-h-[44px] items-center gap-2 px-4 sm:px-7 py-3.5 rounded-full bg-primary text-primary-foreground font-medium disabled:opacity-30 transition-all hover:opacity-90">
              {saving ? "Saving…" : failed ? "Retry save" : chapter === CHAPTERS.length - 1 ? "Submit answers" : "Continue"}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="hidden lg:block sticky top-10 self-start">
          <p className="text-xs text-muted-foreground tracking-widest uppercase mb-4">Chapter progress</p>
          <ol className="space-y-4 text-sm">
            {CHAPTERS.map((item, index) => (
              <li key={item.id} aria-current={index === chapter ? "step" : undefined}
                className={index === chapter ? "text-foreground" : "text-muted-foreground"}>
                {index + 1}. {item.title}
                {isChapterComplete(item, responses) && <span className="ml-2 text-primary">✓ Answered</span>}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}
