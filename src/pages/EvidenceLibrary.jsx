import React, { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { PROTOCOL_FAMILIES } from "@/lib/protocols";
import { LIFESTYLE_EVIDENCE } from "@/lib/lifestyleEvidence";
import { COGNITIVE_TEST_EVIDENCE } from "@/lib/cognitiveTestEvidence";
import WorkspacePage from "@/components/common/WorkspacePage";
import EvidenceEntry from "@/components/evidence/EvidenceEntry";

const views = [
  { key: "ingredients", label: "Ingredients", short: "Ingredients" },
  { key: "lifestyle", label: "Lifestyle factors", short: "Lifestyle" },
  { key: "tests", label: "Cognitive tests", short: "Tests" },
];

function groupRecords(records, ingredients) {
  const groups = new Map();
  if (ingredients) {
    for (const family of PROTOCOL_FAMILIES) {
      groups.set(family.key, { title: family.name, items: [] });
    }
  }
  for (const record of records) {
    const label = ingredients ? record.family : record.category;
    const key = (typeof label === "string" && label.trim()) || (ingredients ? "Other ingredients" : "Other records");
    if (!groups.has(key)) groups.set(key, { title: key, items: [] });
    groups.get(key).items.push(record);
  }
  return [...groups.values()].filter(group => group.items.length);
}

export default function EvidenceLibrary() {
  const [view, setView] = useState("ingredients");
  const [ingredients, setIngredients] = useState(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [open, setOpen] = useState(null);

  useEffect(() => {
    let active = true;
    async function load() {
      const { data, error } = await supabase.from("ingredients")
        .select("id,name,family,role,evidence_grade,evidence_type,studied_population,effect_size,timeframe,limitations,safety_info,interactions,references,last_reviewed")
        .order("name", { ascending: true });
      if (error || !Array.isArray(data)) throw new Error("Library unavailable");
      if (active) setIngredients(data);
    }
    load().catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [attempt]);

  const records = view === "ingredients" ? ingredients
    : view === "lifestyle" ? LIFESTYLE_EVIDENCE : COGNITIVE_TEST_EVIDENCE;

  return (
    <WorkspacePage eyebrow="Research index" title="Evidence library"
      description="Open a record to review the populations studied, limitations and available references. Grades reflect the evidence described in each record. They cannot predict your individual results.">
      <div role="group" aria-label="Evidence category"
        className="grid max-w-lg grid-cols-3 gap-1 rounded-2xl border border-border p-1">
        {views.map(({ key, label, short }) => (
          <button key={key} type="button" aria-label={label} aria-pressed={view === key}
            onClick={() => { setView(key); setOpen(null); }}
            className={`min-h-11 rounded-xl px-1 text-xs font-medium sm:text-sm focus-visible:outline-primary ${view === key
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:bg-secondary hover:text-foreground"}`}>
            <span className="sm:hidden">{short}</span>
            <span className="hidden sm:inline">{label}</span>
          </button>
        ))}
      </div>

      <div className="mt-8 space-y-8">
        {view === "ingredients" && failed ? (
          <div className="text-sm">
            <p role="alert">We couldn’t load the ingredients. Lifestyle factors and cognitive tests are still available.</p>
            <button type="button" className="min-h-11 text-primary hover:underline"
              onClick={() => { setFailed(false); setAttempt(n => n + 1); }}>
              Try again
            </button>
          </div>
        ) : !records ? (
          <p role="status" className="text-sm text-muted-foreground">Loading ingredients…</p>
        ) : !records.length ? (
          <p role="status" className="text-sm text-muted-foreground">No records are available in this category yet.</p>
        ) : groupRecords(records, view === "ingredients").map(group => (
          <section key={group.title} className="[overflow-wrap:anywhere]">
            <h2 className="mb-3 text-lg">{group.title}</h2>
            <div className="aqla-panel divide-y divide-border rounded-2xl">
              {group.items.map(item => (
                <EvidenceEntry key={item.id} item={item} open={open === item.id}
                  onToggle={() => setOpen(open === item.id ? null : item.id)} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </WorkspacePage>
  );
}
