import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import { supabase } from "@/lib/supabase";

const CYCLE_MS = 14 * 24 * 60 * 60 * 1000;

function reminderDelay(value, now) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}(?:T|$)/.test(value)) return null;
  const completed = Date.parse(value);
  if (!Number.isFinite(completed) || completed > now) return null;
  // Date.parse can roll an invalid calendar date into the following month.
  const day = value.slice(0, 10);
  if (new Date(day).toISOString().slice(0, 10) !== day) return null;
  return Math.max(0, completed + CYCLE_MS - now);
}

export default function ReassessmentPrompt() {
  const { user, isLoadingAuth } = useAuth();
  if (isLoadingAuth || !user?.id) return null;
  return <MemberReminder key={user.id} owner={user.id} />;
}

function MemberReminder({ owner }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let active = true;
    let timer;
    async function load() {
      const { data, error } = await supabase.from("assessments")
        .select("created_by_id,completed_date")
        .eq("created_by_id", owner)
        .order("completed_date", { ascending: false, nullsFirst: false })
        .limit(1);
      const latest = data?.[0];
      if (!active || error || latest?.created_by_id !== owner) return;
      const delay = reminderDelay(latest.completed_date, Date.now());
      if (delay === null) return;
      if (delay === 0) setOpen(true);
      else timer = window.setTimeout(() => { if (active) setOpen(true); }, delay);
    }
    // A reminder is optional. Leave Today usable when its read fails.
    load().catch(() => {});
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [owner]);

  if (!open) return null;
  return (
    <div className="mx-auto max-w-4xl px-4 pt-6 md:px-6">
      <aside aria-labelledby="reassessment-title" className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 rounded-2xl border border-border bg-card/60 px-5 py-4">
        <div className="min-w-0 flex-auto basis-64">
          <h2 id="reassessment-title" className="font-medium text-foreground">14-day reassessment</h2>
          <p className="mt-1 text-sm text-muted-foreground">It’s been at least two weeks since your last questionnaire. You can take it again if you’d like.</p>
        </div>
        <div className="flex flex-wrap items-center gap-x-5 text-sm">
          <Link to="/assessment" className="inline-flex min-h-11 items-center text-primary hover:underline">Retake questionnaire</Link>
          <button type="button" onClick={() => setOpen(false)} className="min-h-11 text-muted-foreground hover:text-foreground">Dismiss</button>
        </div>
      </aside>
    </div>
  );
}
