import PageLoader from "@/components/common/PageLoader";
import React, { useEffect, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { Link } from "react-router-dom";
import { ListChecks, Archive } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { supabase } from "@/lib/supabase";
import { average, checkInWindow, clarityComparison, validCheckIns } from "@/lib/checkInSummary";
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";
import TestScoreTimeline from "@/components/progress/TestScoreTimeline";

// Date-only ISO keys parse at UTC midnight. Format in UTC to preserve the recorded day.
const dayLabel = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" });
const tickLabel = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

const SIGNAL_AVERAGES = [
  { key: "clarity", label: "Mental clarity" },
  { key: "energy", label: "Energy" },
  { key: "sleep_quality", label: "Sleep quality" },
  { key: "stress", label: "Stress (lower is better)" },
];

export default function Progress() {
  const { user, isLoadingAuth } = useAuth();
  if (isLoadingAuth) return <PageLoader inline label="Checking your account…" />;
  if (!user?.id) return <p role="alert">Sign in to view your records.</p>;
  return <MemberProgress key={user.id} owner={user.id} />;
}

function MemberProgress({ owner }) {
  const reduceMotion = useReducedMotion();
  const [checkIns, setCheckIns] = useState(null);
  const [failed, setFailed] = useState(false);
  const [now] = useState(() => new Date());
  const { start, end } = checkInWindow(30, now);

  useEffect(() => {
    let active = true;
    async function load() {
      const { data, error } = await supabase.from("daily_check_ins")
        // Older check-in tables omit the optional validity flag.
        .select("*")
        .eq("created_by_id", owner).gte("date", start).lte("date", end)
        .order("date", { ascending: true });
      if (error || !Array.isArray(data) || data.some(row => row?.created_by_id !== owner)) {
        throw new Error("Could not confirm member records");
      }
      if (active) setCheckIns(validCheckIns(data, 30, now));
    }
    load().catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [owner, start, end, now]);

  const data = checkIns ?? [];
  const comparison = clarityComparison(data);
  const signalAverages = SIGNAL_AVERAGES.map(signal => ({
    ...signal, value: average(data, signal.key),
  }));

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
      <p className="text-xs text-muted-foreground tracking-widest uppercase">Results</p>
      <h1 className="mt-2 text-3xl md:text-4xl font-light text-foreground">Your check-ins and task results</h1>

      <div className="mt-4 flex flex-wrap gap-x-6 text-sm">
        <Link to="/mind#experiments" className="inline-flex items-center py-3 text-primary hover:underline">Experiment history</Link>
        <Link to="/tests" className="inline-flex items-center gap-2 py-3 text-primary hover:underline">
          <ListChecks size={16} /> Practice tasks
        </Link>
        <Link to="/history" className="inline-flex items-center gap-2 py-3 hover:underline">
          <Archive size={16} /> Reports and plans
        </Link>
      </div>

      <section className="mt-10 aqla-panel rounded-3xl p-6 md:p-8">
        <h2 className="font-display text-lg text-foreground mb-1">Self-reported ratings</h2>
        <p className="text-xs text-muted-foreground mb-4">
          {dayLabel.formatRange(new Date(start), new Date(end))} · Last 30 calendar days
          {checkIns && <> · {data.length} complete check-ins</>}
        </p>
        {failed ? <p role="alert">We couldn’t load your check-ins. Reload to try again.</p>
          : checkIns === null ? <p role="status">Loading check-ins…</p>
          : !data.length ? <p>No complete check-ins in this period.</p>
          : data.length === 1 ? <p>One check-in recorded. A second will add a chart.</p> : (
          <>
          <p className="text-sm mb-3 flex flex-wrap gap-x-4 gap-y-1">
            <span className="inline-flex items-center gap-2"><span aria-hidden="true" className="size-2.5 rounded-full bg-[hsl(var(--chart-1))]" />Clarity</span>
            <span className="inline-flex items-center gap-2"><span aria-hidden="true" className="size-2.5 rounded-full bg-[hsl(var(--chart-2))]" />Energy</span>
            <span className="inline-flex items-center gap-2"><span aria-hidden="true" className="size-2.5 rounded-full bg-[hsl(var(--chart-3))]" />Sleep quality</span>
          </p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data} accessibilityLayer title="Check-in ratings. Use left and right arrows to review each check-in.">
                <defs>
                  {[["gClarity", "hsl(var(--chart-1))"], ["gEnergy", "hsl(var(--chart-2))"], ["gSleep", "hsl(var(--chart-3))"]].map(([id, c]) => (
                    <linearGradient key={id} id={id} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={c} stopOpacity={0.25} />
                      <stop offset="100%" stopColor={c} stopOpacity={0} />
                    </linearGradient>
                  ))}
                </defs>
                <XAxis dataKey="date" tickFormatter={date => tickLabel.format(new Date(date))}
                  interval="preserveStartEnd" minTickGap={16} stroke="hsl(var(--muted-foreground))" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis domain={[0, 10]} stroke="hsl(var(--muted-foreground))" fontSize={12} tickLine={false} axisLine={false} width={24} />
                <Tooltip
                  labelFormatter={date => date ? dayLabel.format(new Date(date)) : ""}
                  isAnimationActive={!reduceMotion}
                  contentStyle={{
                    background: "hsl(var(--popover))", color: "hsl(var(--popover-foreground))",
                    border: "1px solid hsl(var(--border))", borderRadius: 12, fontSize: 14,
                  }}
                />
                <Area isAnimationActive={!reduceMotion} type="linear" dataKey="clarity" name="Clarity" stroke="hsl(var(--chart-1))" fill="url(#gClarity)" strokeWidth={1.75} />
                <Area isAnimationActive={!reduceMotion} type="linear" dataKey="energy" name="Energy" stroke="hsl(var(--chart-2))" fill="url(#gEnergy)" strokeWidth={1.75} />
                <Area isAnimationActive={!reduceMotion} type="linear" dataKey="sleep_quality" name="Sleep quality" stroke="hsl(var(--chart-3))" fill="url(#gSleep)" strokeWidth={1.75} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          </>
        )}
      </section>

      {data.length > 0 && (
      <section className="mt-8 grid md:grid-cols-2 gap-8">
        <div>
          <h2 className="font-display text-lg mb-3">Clarity comparison</h2>
          {comparison ? (
            <div className="space-y-2 text-sm">
              <p>First {comparison.size} check-ins averaged {comparison.earlier.toFixed(1)}/10.
                Last {comparison.size} averaged {comparison.later.toFixed(1)}/10.</p>
              <p>Change in your average rating · {comparison.difference > 0 ? "+" : ""}{comparison.difference.toFixed(1)} points</p>
              {data.length % 2 === 1 && <p className="text-muted-foreground">The middle check-in is excluded only from this comparison.</p>}
            </div>
          ) : <p className="text-sm text-muted-foreground">The comparison appears after five complete check-ins in this period.</p>}
        </div>
        <div>
          <h2 className="font-display text-lg mb-2">Average ratings</h2>
          <p className="mb-4 text-xs text-muted-foreground">Each complete check-in counts once, including repeat entries on the same day.</p>
            <div className="space-y-4">
              {signalAverages.map((s) => (
                <div key={s.key}>
                  <div className="flex justify-between text-sm mb-1.5">
                    <span className="text-muted-foreground">{s.label}</span>
                    <span className="text-foreground tabular-nums text-xs">{s.value.toFixed(1)}/10</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-secondary overflow-hidden">
                    <div className="h-full rounded-full bg-primary/70 motion-safe:transition-all motion-safe:duration-700" style={{ width: `${s.value * 10}%` }} />
                  </div>
                </div>
              ))}
            </div>
        </div>
      </section>
      )}
      <TestScoreTimeline owner={owner} />
    </div>
  );
}
