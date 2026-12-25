import { CHAPTERS } from "@/lib/assessmentData";
import React, { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import { supabase } from "@/lib/supabase";
import { computeDomains } from "@/lib/scoring";

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

function validCompletion(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}(?:T|$)/.test(value)) return false;
  const day = value.slice(0, 10);
  return Number.isFinite(Date.parse(value)) && new Date(day).toISOString().slice(0, 10) === day;
}

export default function Analysis() {
  const { user, isLoadingAuth } = useAuth();
  const [params] = useSearchParams();
  const ids = params.getAll("assessment");
  const id = ids.length > 1 ? "" : ids[0];

  return (
    <main className="min-h-screen bg-background aqla-glow flex items-center justify-center px-6">
      <div className="max-w-lg w-full text-center py-16 space-y-6 text-foreground">
        <h1 className="font-display text-2xl">Your questionnaire results</h1>
        {isLoadingAuth ? <p role="status">Checking your account…</p> : !user?.id ? (
          <Link className="text-primary" to="/login">Sign in to view results</Link>
        ) : (
          <Results key={JSON.stringify([user.id, id])} owner={user.id} id={id} />
        )}
      </div>
    </main>
  );
}

function Results({ owner, id }) {
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    async function load() {
      if (id !== undefined && !UUID.test(id)) return { status: "missing" };
      const query = supabase.from("assessments")
        .select("responses, completed_date, version")
        .eq("created_by_id", owner);
      const selected = id ? query.eq("id", id) : query.order("created_at", { ascending: false });
      const { data, error } = await selected.limit(1).maybeSingle();
      if (error) return { status: "error" };
      if (!data) return { status: "missing" };
      if (data.version !== "1.0" || !validCompletion(data.completed_date)) return { status: "invalid" };
      const domains = computeDomains(data.responses);
      if (!domains.length) return { status: "invalid" };
      return { status: "ready", domains, responses: data.responses, date: data.completed_date };
    }

    load().catch(() => ({ status: "error" })).then((next) => {
      if (active) setResult(next);
    });
    return () => { active = false; };
  }, [owner, id, attempt]);

  if (!result) return <p role="status">Loading your answers…</p>;
  if (result.status === "error") return (
    <>
      <p role="alert">We couldn’t load your assessment.</p>
      <button className="text-primary" onClick={() => {
        setResult(null);
        setAttempt((previous) => previous + 1);
      }}>Try again</button>
    </>
  );
  if (result.status !== "ready") return (
    <>
      <p role="status">{result.status === "missing"
        ? "We couldn’t find this assessment in your account."
        : "This assessment is incomplete or uses an unsupported format."}</p>
      <Link className="text-primary inline-block" to="/assessment">Start a new assessment</Link>
    </>
  );

  return (
    <>
      <p className="text-muted-foreground">Completed {new Date(result.date).toLocaleDateString()}</p>
      <p>These scores summarize your self-reported answers. They don’t measure brain activity or test your abilities.</p>
      <details className="aqla-panel rounded-2xl text-left p-5 text-sm leading-relaxed">
        <summary className="cursor-pointer font-medium">Review your 20 answers</summary>
        {CHAPTERS.map(chapter => (
          <section key={chapter.id} className="mt-6">
            <h2 className="font-semibold text-primary">{chapter.title}</h2>
            <ul className="divide-y divide-border">
              {chapter.questions.map(q => {
                const value = result.responses[q.key];
                return <li key={q.key} className="py-3">
                  <p className="text-muted-foreground">{q.label}</p>
                  <p className="mt-1 font-medium">{q.type === "scale" ? value + " / 10" : q.options.find(item => item.value === value)?.label}</p>
                  {q.type === "scale" && <p className="mt-1 text-xs text-muted-foreground">1 · {q.low} / 10 · {q.high}</p>}
                </li>;
              })}
            </ul>
          </section>
        ))}
      </details>
      <h2 className="text-left font-medium">Questionnaire points</h2>
      <p className="text-left text-sm text-muted-foreground">Several scores use the same answers. A change in one rating can affect more than one score.</p>
      <dl className="aqla-panel rounded-2xl text-left px-5 divide-y divide-border">
        {result.domains.map(({ key, label, score }) => (
          <div key={key} className="flex items-center justify-between gap-4 py-3">
            <dt>{label}</dt>
            <dd className="text-primary tabular-nums">{score}</dd>
          </div>
        ))}
      </dl>
      <details className="aqla-panel rounded-2xl text-left p-5 text-sm leading-relaxed">
        <summary className="cursor-pointer font-medium">How these scores are calculated</summary>
        <div className="mt-4 space-y-4 text-muted-foreground">
          <p>These are questionnaire points, not percentiles. We multiply each 1–10 rating by 10.
            For stress, overwhelm and distractibility, we subtract that product from 100.
            For example, a stress rating of 7 contributes 30 points.</p>
          <p className="text-foreground">Points for multiple-choice answers</p>
          <ul className="list-disc pl-5 space-y-2">
            <li>Time to fall asleep — under 15 minutes (85), 15–45 (60), over 45 (30).</li>
            <li>Screens before bed — rarely (85), sometimes (60), most nights (35).</li>
            <li>Caffeine after 2 pm — rarely or never (80), sometimes (55), often (30).</li>
            <li>Exercise per week — three or more times (85), once or twice (55), rarely (30).</li>
            <li>Work interruptions — occasionally (80), frequently (50), constantly (30).</li>
          </ul>
          <p>Each score is the equally weighted average of the inputs listed below, rounded to the nearest whole point.
            When a score feeds another average, we use its rounded value before limiting displayed scores to 15–96.</p>
          <ul className="list-disc pl-5 space-y-2">
            <li>Sleep Recovery — feeling rested, sleep consistency, time to fall asleep, late caffeine and screens.</li>
            <li>Stress Regulation — stress, overwhelm and feeling rested.</li>
            <li>Mental Energy — morning energy, afternoon energy, Sleep Recovery, hydration and exercise.</li>
            <li>Focus — focus duration, distractibility, interruptions, Sleep Recovery and Stress Regulation.</li>
            <li>Memory — memory rating, Sleep Recovery and Stress Regulation.</li>
            <li>Cognitive Resilience — Stress Regulation, Sleep Recovery and exercise.</li>
            <li>Lifestyle Protection — hydration, exercise, screens and late caffeine.</li>
            <li>Learning Capacity — Memory, Focus and focus duration.</li>
          </ul>
        </div>
      </details>
      <div className="flex flex-wrap justify-center gap-6 text-primary">
        <Link to="/mind">Open Story</Link>
        <Link to="/protocols">Browse optional plans</Link>
      </div>
    </>
  );
}
