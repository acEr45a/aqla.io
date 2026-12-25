import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/lib/supabase";
import { taskHistory } from "@/lib/checkInSummary";

export default function TestScoreTimeline({ owner }) {
  const [records, setRecords] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    async function load() {
      const { data, error } = await supabase.from("cognitive_tests")
        .select("created_by_id,test_type,completed_date,created_at,raw_results,valid")
        .eq("created_by_id", owner).eq("valid", true)
        .order("created_at", { ascending: false }).limit(200);
      if (error || !Array.isArray(data) || data.some(row => row?.created_by_id !== owner)) {
        throw new Error("Could not confirm member records");
      }
      if (active) setRecords(taskHistory(data));
    }
    load().catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [owner]);

  return (
    <section className="mt-8 aqla-panel rounded-3xl p-6 md:p-8">
      <h2 className="font-display text-lg mb-1">Task results</h2>
      <p className="text-sm text-muted-foreground">
        Each result describes one attempt. Device timing and practice can affect results.
        These measures are separate from your self-ratings.
      </p>
      <p className="mt-2 text-xs text-muted-foreground">
        Latest usable attempt per task per local day among the last 200 records marked valid. Games are excluded.
      </p>
      {failed ? <p className="mt-5" role="alert">We couldn’t load your task results. Reload to try again.</p>
        : records === null ? <p className="mt-5" role="status">Loading task results…</p>
        : !records.length ? <p className="mt-5">No task results with usable measurements to show.</p>
        : (
          <ol className="mt-5 divide-y divide-border max-h-96 overflow-y-auto" aria-label="Task results by date" tabIndex={0}>
            {records.map(({ key, date, name, result }) => (
              <li key={key} className="grid gap-1 sm:grid-cols-[7rem_1fr_1.5fr] py-3 text-sm">
                <time dateTime={date} className="text-muted-foreground">{date}</time>
                <span>{name}</span>
                <span className="tabular-nums">{result}</span>
              </li>
            ))}
          </ol>
        )}
      <Link to="/tests" className="mt-5 inline-block text-primary underline">View tasks</Link>
    </section>
  );
}
