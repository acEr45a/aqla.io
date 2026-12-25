import PageLoader from "@/components/common/PageLoader";
import React, { useEffect, useState, useRef } from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/AuthContext";
import useMemberPlans from "@/lib/useMemberPlans";
import CheckInDialog from "@/components/today/CheckInDialog";
import AddToCalendarCard from "@/components/today/AddToCalendarCard";
import DashboardTour from "@/components/today/DashboardTour";
import FirstCheckInWelcome from "@/components/today/FirstCheckInWelcome";
import DailyPlanPdfButton from "@/components/today/DailyPlanPdfButton";
import EvidenceActionCard from "@/components/evidence/EvidenceActionCard";
import { LIFESTYLE_EVIDENCE } from "@/lib/lifestyleEvidence";
import { ChevronDown, ClipboardList } from "lucide-react";

// Date-only ISO keys parse at UTC midnight. Format in UTC to preserve the recorded day.
const dayLabel = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" });

function Signal({ label, value, color }) {
  return (
    <div className="min-w-0 grid row-span-2 grid-rows-subgrid gap-y-1 [overflow-wrap:anywhere]">
      <p className="text-[11px] uppercase tracking-wider text-muted-foreground text-balance">{label}</p>
      <p className="font-display text-lg text-foreground tabular-nums" style={color ? { color } : {}}>{value}</p>
    </div>
  );
}

export default function Today() {
  const { user, isLoadingAuth } = useAuth();
  if (isLoadingAuth) return <PageLoader inline label="Checking your account…" />;
  if (!user?.id) return <p role="alert">Sign in to view your records.</p>;
  return <MemberView key={user.id} user={user} />;
}

function MemberView({ user }) {
  const reduceMotion = useReducedMotion();
  const { protocols, checkIns, loading, failed, reload: load, start, end } = useMemberPlans(user.id);
  const [showSupport, setShowSupport] = useState(false);
  const [checkInOpen, setCheckInOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [showWelcome, setShowWelcome] = useState(false);
  // Track whether we've already decided on the tour — prevents mid-session re-evaluation
  const tourDecidedRef = useRef(false);

  // ── Tour flag: snapshot ONCE on mount, never re-check. ──────────────────────
  useEffect(() => {
    const initTour = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.user) return;
        const done = localStorage.getItem(`aqla_tour_done_${session.user.id}`);
        if (!done && !tourDecidedRef.current) {
          tourDecidedRef.current = true;
          setTourOpen(true);
        }
      } catch {
        // Non-critical — if we can't read the flag, don't show the tour
      }
    };
    initTour();
  }, []);

  useEffect(() => {
    window.addEventListener("aqla:check-in-saved", load);
    window.addEventListener("aqla:protocol-changed", load);
    return () => {
      window.removeEventListener("aqla:check-in-saved", load);
      window.removeEventListener("aqla:protocol-changed", load);
    };
  }, []);

  if (loading) return <PageLoader inline label="Loading records…" />;
  if (failed) return <p className="p-8" role="alert">Couldn’t load records. <button onClick={load}>Retry</button></p>;
  const protocol = protocols.find(item => item.status === "active");
  const latest = checkIns.at(-1);
  const checkedInToday = latest?.date === end;
  const weekCount = new Set(checkIns.map(row => row.date)).size;
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const firstName = user?.full_name?.split(" ")[0] || "there";
  return (
    <div className="max-w-4xl mx-auto px-4 md:px-6 py-8 md:py-10">
      <motion.div initial={reduceMotion ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
        <p className="text-xs text-muted-foreground tracking-widest uppercase">{new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</p>
        <h1 className="mt-2 text-3xl md:text-4xl font-light text-foreground">{greeting}, {firstName}.</h1>
        <p className="mt-2 text-muted-foreground">
          Start a focus session or log a break. <Link data-tour="mind" to="/mind" className="inline-block text-primary underline">Your mind</Link>
        </p>
      </motion.div>

      <section data-tour="signals" className="mt-8 aqla-panel rounded-2xl px-5 py-6">
        <p className="text-sm">{weekCount} of 7 days with a check-in · {dayLabel.formatRange(new Date(start), new Date(end))}</p>
        <p className="mt-2 text-xs text-muted-foreground">{latest ? "Latest self-ratings · " + dayLabel.format(new Date(latest.date)) : "No complete check-ins in this period."}</p>
        <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-x-4 gap-y-5">
          <Signal label="Clarity" value={latest ? latest.clarity + "/10" : "—"} />
          <Signal label="Energy" value={latest ? latest.energy + "/10" : "—"} />
          <Signal label="Sleep quality" value={latest ? latest.sleep_quality + "/10" : "—"} />
          <Signal label="Stress" value={latest ? latest.stress + "/10" : "—"} />
        </div>
      </section>

      {/* Daily check-in */}
      <div className="mt-4 grid sm:grid-cols-[2fr_1fr] gap-3">
        <button data-tour="checkin" onClick={() => setCheckInOpen(true)} disabled={checkedInToday}
          className={`text-left rounded-2xl p-5 border motion-safe:transition-colors ${checkedInToday ? "border-border/50 bg-card/40" : "border-primary/30 bg-primary/5 hover:bg-primary/10"}`}>
          <p className="font-display text-foreground">{checkedInToday ? "Check-in complete" : "Daily check-in"}</p>
          <p className="mt-1 text-xs text-muted-foreground">{checkedInToday ? "Your self-ratings are saved." : "Record your own ratings for today."}</p>
        </button>
        <nav aria-label="Task history and practice" data-tour="tasks" className="grid grid-cols-2 sm:grid-cols-1 gap-2">
          <Link to="/tests" className="grid place-items-center min-h-11 rounded-xl bg-card text-sm hover:bg-secondary">Tasks</Link>
          <Link to="/progress" className="grid place-items-center min-h-11 rounded-xl bg-card text-sm hover:bg-secondary">Results</Link>
        </nav>
      </div>

      {protocol ? (
        <section className="mt-8">
          <h2 className="font-display text-lg">
            <Link to="/protocol" className="inline-flex items-center gap-2 hover:underline">
              <ClipboardList className="h-4 w-4 shrink-0" />
              {protocol.name || "Your active protocol"}
            </Link>
          </h2>
          {!protocol.actions?.length && protocol.objective && (
            <p className="mt-2 text-sm text-muted-foreground">{protocol.objective}</p>
          )}
          <div className="mt-3">
            <div className="space-y-px rounded-2xl overflow-hidden border border-border/60">
              {(protocol.actions || []).slice(0, 3).map((a, i) => (
                <div key={i} className="flex items-center gap-4 md:gap-5 bg-card/60 px-4 md:px-6 py-4 md:py-5">
                  <span className="font-display text-xl text-primary/70 tabular-nums">0{i + 1}</span>
                  <div className="flex-1">
                    <p className="text-sm text-foreground">{a.title}</p>
                    {a.detail && <p className="text-xs text-muted-foreground mt-0.5">{a.detail}</p>}
                  </div>
                  {a.time && <span className="text-xs text-muted-foreground tabular-nums">{a.time}</span>}
                </div>
              ))}
            </div>
            {protocol.supporting_actions?.length > 0 && (
              <div className="mt-3">
                <button aria-expanded={showSupport} onClick={() => setShowSupport(!showSupport)} className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1">
                  View supporting actions <ChevronDown className={`w-3.5 h-3.5 motion-safe:transition-transform ${showSupport ? "rotate-180" : ""}`} />
                </button>
                {showSupport && (
                  <ul className="mt-3 space-y-2 text-sm text-muted-foreground pl-1">
                    {protocol.supporting_actions.map((a) => <li key={a} className="flex gap-2"><span className="text-primary">·</span>{a}</li>)}
                  </ul>
                )}
              </div>
            )}
          </div>
          <div className="mt-4">
            <DailyPlanPdfButton user={user} protocol={protocol} checkIns={checkIns} domains={[]} />
          </div>
        </section>
      ) : (
        <Link to="/protocols" className="mt-5 inline-block text-sm text-primary underline">Browse optional protocols</Link>
      )}

      <details className="mt-6 border-t border-border/60 pt-4">
        <summary className="cursor-pointer py-2 text-sm font-medium">Daily actions and reminders</summary>
        {checkIns.length < 3 && <AddToCalendarCard protocol={protocol} />}
        <p className="text-xs text-muted-foreground my-4">Choose a habit to explore the research behind it.</p>
        <div className="grid sm:grid-cols-2 gap-3">
          {LIFESTYLE_EVIDENCE.map((action) => (
            <EvidenceActionCard key={action.id} action={action} />
          ))}
        </div>
      </details>

      {/* The tour owns the screen while it runs — nothing else may open over it. */}
      <CheckInDialog open={checkInOpen && !tourOpen} onOpenChange={setCheckInOpen} onSaved={load} />
      <DashboardTour open={tourOpen} onClose={() => setTourOpen(false)} onFinished={() => setShowWelcome(true)} />
      <FirstCheckInWelcome
        open={showWelcome && !tourOpen && !checkedInToday}
        firstName={firstName}
        onBegin={() => { setShowWelcome(false); setCheckInOpen(true); }}
        onDismiss={() => setShowWelcome(false)}
      />

    </div>
  );
}
