import React, { useEffect, useState } from "react";
import { ChevronDown, Search } from "lucide-react";
import { supabase } from "@/lib/supabase";
import WorkspacePage from "@/components/common/WorkspacePage";
import EvidencePassport, { GradeBadge } from "@/components/science/EvidencePassport";

function IngredientLibrary() {
  const [records, setRecords] = useState(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const { data, error } = await supabase.from("ingredients")
        .select("id,name,family,role,evidence_grade,evidence_type,studied_population,effect_size,timeframe,limitations,safety_info,interactions,references,last_reviewed")
        .order("name", { ascending: true });
      if (error || !Array.isArray(data)) throw new Error("Library unavailable");
      if (!cancelled) setRecords(data);
    }
    load().catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, [attempt]);

  if (failed) return (
    <div role="alert" className="text-sm">
      <p>We couldn’t load the ingredient library.</p>
      <button className="min-h-11 text-primary hover:underline focus-visible:outline-primary"
        onClick={() => { setFailed(false); setAttempt(value => value + 1); }}>
        Try again
      </button>
    </div>
  );
  if (!records) return <p role="status" className="text-sm text-muted-foreground">Loading ingredients…</p>;
  if (!records.length) return <p role="status" className="text-sm text-muted-foreground">No ingredient records are available yet.</p>;

  const term = query.trim().toLowerCase();
  const matches = records.filter(record => [record.name, record.role, record.family]
    .some(value => value?.toLowerCase().includes(term)));

  return (
    <>
      <label className="flex min-h-12 items-center gap-3 rounded-xl border border-border px-4 focus-within:border-primary">
        <Search aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground" />
        <input type="search" aria-label="Search ingredients" placeholder="Name, role or family"
          value={query} onChange={event => setQuery(event.target.value)}
          className="min-w-0 flex-1 bg-transparent py-3 text-base text-foreground outline-none placeholder:text-muted-foreground" />
      </label>
      <div className="flex min-h-14 items-center justify-between gap-2 text-sm">
        <p role="status" className="text-muted-foreground">
          {matches.length ? matches.length + (matches.length === 1 ? " ingredient" : " ingredients") : "No matches"}
        </p>
        {query && <button onClick={() => setQuery("")} className="min-h-11 text-primary hover:underline focus-visible:outline-primary">Clear search</button>}
      </div>
      <div className="divide-y divide-border rounded-2xl aqla-panel">
        {matches.map(record => (
          <details key={record.id} className="group [overflow-wrap:anywhere]">
            <summary className="flex cursor-pointer list-none items-center gap-3 rounded-xl p-4 focus-visible:outline-primary sm:p-5 [&::-webkit-details-marker]:hidden">
              <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2">
                <span className="min-w-0 flex-auto basis-48">
                  <span className="block font-medium">{record.name}</span>
                  <span className="mt-1 block text-sm text-muted-foreground">{[record.family, record.role].filter(Boolean).join(" · ")}</span>
                </span>
                <GradeBadge grade={record.evidence_grade} />
              </span>
              <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground group-open:rotate-180" />
            </summary>
            <div className="px-4 pb-5 sm:px-5">
              <EvidencePassport ingredient={record} />
            </div>
          </details>
        ))}
      </div>
    </>
  );
}

export default function Science() {
  return (
    <WorkspacePage eyebrow="Science" title="Evidence library"
      description="A task records what happened during one attempt. A check-in records how you felt. Neither measures brain activity.">
      <div className="grid gap-5 border-b border-border/70 pb-7 sm:grid-cols-2 sm:gap-10">
        <section>
          <h2 className="text-lg text-foreground">Practice tasks</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Reaction time is recorded in milliseconds. The attention task counts missed responses and false alarms separately.
          </p>
        </section>
        <section>
          <h2 className="text-lg text-foreground">Self-reports</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            You rate clarity, energy, sleep quality and stress from 1 to 10. Questionnaire results also come from your answers.
          </p>
        </section>
      </div>
      <section className="mt-7">
        <h2 className="text-2xl font-light text-foreground">Ingredient library</h2>
        <p className="mb-5 mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          Open a record to review the population studied, limitations and available sources. Grades describe the evidence in each record. They cannot predict your response.
        </p>
        <IngredientLibrary />
      </section>
    </WorkspacePage>
  );
}
