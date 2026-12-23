import React, { useEffect, useState, useRef } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { supabase } from "@/lib/supabase";
import { apiClient } from "@/api/apiClient";
import CheckInDialog from "@/components/today/CheckInDialog";
import WeeklySummary from "@/components/today/WeeklySummary";
import AddToCalendarCard from "@/components/today/AddToCalendarCard";
import VoiceChatCard from "@/components/today/VoiceChatCard";
import DashboardTour from "@/components/today/DashboardTour";
import FirstCheckInWelcome from "@/components/today/FirstCheckInWelcome";
import FormulaLogisticsCard from "@/components/today/FormulaLogisticsCard";
import DailyPlanPdfButton from "@/components/today/DailyPlanPdfButton";
import EvidenceActionCard from "@/components/evidence/EvidenceActionCard";
import RecommendationModal from "@/components/today/RecommendationModal";
import StreakBadge from "@/components/today/StreakBadge";
import { LIFESTYLE_EVIDENCE } from "@/lib/lifestyleEvidence";
import { useAuth } from "@/lib/AuthContext";
import useMemberPlans from "@/lib/useMemberPlans";
import { ChevronDown, MessageCircle, ClipboardList, Sparkles } from "lucide-react";

// Date-only ISO keys parse at UTC midnight. Format in UTC to preserve the recorded day.
const dayLabel = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" });

function Signal({ label, value, color }) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] uppercase tracking-widest text-muted-foreground truncate">{label}</p>
      <p className="mt-1 font-display text-lg text-foreground tabular-nums" style={color ? { color } : {}}>{value}</p>
    </div>
  );
}

export default function Today() {
  const { user } = useAuth();
  return user?.id ? <MemberView key={user.id} user={user} /> : null;
}

function MemberView({ user }) {
  const { protocols, checkIns, loading, failed, reload: load, start, end } = useMemberPlans(user.id);
  const [domains, setDomains] = useState([]);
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
    apiClient.entities.BrainDomain.list("-updated_date").then(setDomains);
  }, []);
  useEffect(() => {
    window.addEventListener("aqla:check-in-saved", load);
    window.addEventListener("aqla:protocol-changed", load);
    return () => {
      window.removeEventListener("aqla:check-in-saved", load);
      window.removeEventListener("aqla:protocol-changed", load);
    };
  }, []);

  if (loading) return <p role="status">Loading records…</p>;
  if (failed) return <p className="p-8" role="alert">Couldn’t load records. <button onClick={load}>Retry</button></p>;
  const protocol = protocols.find(item => item.status === "active");
  const latest = checkIns.at(-1);
  const checkedInToday = latest?.date === end;
  const weekCount = new Set(checkIns.map(row => row.date)).size;
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const firstName = user?.full_name?.split(" ")[0] || "there";
  const weakest = domains.length ? domains.reduce((a, b) => (b.score < a.score ? b : a)) : null;
  return (
    <div className="max-w-4xl mx-auto px-4 md:px-6 py-8 md:py-10">
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
        <p className="text-xs text-muted-foreground tracking-widest uppercase">{new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</p>
        <h1 className="mt-2 text-3xl md:text-4xl font-light text-foreground">{greeting}, {firstName}.</h1>
        <p className="mt-2 text-muted-foreground">
          Your check-ins show how you felt on the days you recorded them.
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

      {/* Priority — only from real protocol data */}
      {protocol && (
        <div className="mt-8 rounded-3xl border border-primary/25 bg-primary/5 p-5 md:p-8">
          <p className="text-xs uppercase tracking-widest text-primary flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5" /> Today's priority
          </p>
          <h2 className="mt-3 font-display text-2xl text-foreground">{protocol.actions?.[0]?.title || protocol.objective}</h2>
          {protocol.actions?.[0]?.detail && (
            <p className="mt-2 text-sm text-muted-foreground max-w-xl">{protocol.actions[0].detail}</p>
          )}
        </div>
      )}

      {/* Protocol actions */}
      <div data-tour="protocol" className="mt-8">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-display text-lg text-foreground">Today's protocol</h3>
          <div className="flex items-center gap-3">
            {protocol && (
              <Link to="/protocol" className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5">
                <ClipboardList className="w-3.5 h-3.5" /> {protocol.name}
              </Link>
            )}
          </div>
        </div>
        {protocol ? (
          <>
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
                <button onClick={() => setShowSupport(!showSupport)} className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1">
                  View supporting actions <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showSupport ? "rotate-180" : ""}`} />
                </button>
                {showSupport && (
                  <ul className="mt-3 space-y-2 text-sm text-muted-foreground pl-1">
                    {protocol.supporting_actions.map((a) => <li key={a} className="flex gap-2"><span className="text-primary">·</span>{a}</li>)}
                  </ul>
                )}
              </div>
            )}
          </>
        ) : (
          <div className="aqla-panel rounded-2xl p-6 md:p-8 text-center">
            <p className="text-foreground">No active protocol yet.</p>
            <p className="mt-1 text-sm text-muted-foreground">Daily check-ins are available without an assessment.</p>
            <Link to="/assessment" className="inline-block mt-5 px-6 py-3 rounded-full bg-primary text-primary-foreground text-sm font-medium">Start Assessment</Link>
          </div>
        )}
      </div>

      {/* Check-in + coach */}
      <div className="mt-8 grid md:grid-cols-2 gap-4">
        <button data-tour="checkin" onClick={() => setCheckInOpen(true)} disabled={checkedInToday}
          className={`text-left rounded-2xl p-6 border transition-colors ${checkedInToday ? "border-border/50 bg-card/40" : "border-primary/30 bg-primary/5 hover:bg-primary/10"}`}>
          <p className="font-display text-foreground">{checkedInToday ? "Check-in complete" : "Daily check-in"}</p>
          <p className="mt-1 text-xs text-muted-foreground">{checkedInToday ? "Your self-ratings are saved." : "Record your own ratings for today."}</p>
          <StreakBadge refreshKey={checkIns.length} />
        </button>
        <Link data-tour="coach" to="/coach" className="rounded-2xl p-6 border border-border/60 bg-card/40 hover:border-border transition-colors">
          <p className="font-display text-foreground flex items-center gap-2"><MessageCircle className="w-4 h-4 text-primary" /> AQLA Intelligence</p>
          <p className="mt-1 text-xs text-muted-foreground">Ask why your focus changed, what to adjust first, or what the evidence says.</p>
        </Link>
      </div>

      {/* Evidence-backed daily actions */}
      <div className="mt-8">
        <h3 className="font-display text-lg text-foreground mb-1">Daily actions</h3>
        <p className="text-xs text-muted-foreground mb-4">Evidence-backed habits that support your brain health. Tap any card to see the science.</p>
        <div className="grid sm:grid-cols-2 gap-3">
          {LIFESTYLE_EVIDENCE.map((action) => (
            <EvidenceActionCard key={action.id} action={action} />
          ))}
        </div>
      </div>

      <FormulaLogisticsCard />

      <VoiceChatCard />

      {checkIns.length < 3 && <AddToCalendarCard protocol={protocol} />}

      <WeeklySummary />

      {/* Insight — derived from the user's own Brain Map */}
      {weakest && (weakest.next_action || weakest.summary) && (
        <div className="mt-8 border-l-2 border-primary/50 pl-5 py-1">
          <p className="text-xs uppercase tracking-widest text-muted-foreground">Your current focus</p>
          <p className="mt-2 text-sm text-foreground/90 leading-relaxed max-w-xl">
            {weakest.domain_name} is your lowest domain at {Math.round(weakest.score)}. {weakest.next_action || weakest.summary}
          </p>
        </div>
      )}

      {protocol && (
        <div className="mt-8">
          <DailyPlanPdfButton user={user} protocol={protocol} checkIns={checkIns} domains={domains} />
        </div>
      )}

      {/* The tour owns the screen while it runs — nothing else may open over it. */}
      <CheckInDialog open={checkInOpen && !tourOpen} onOpenChange={setCheckInOpen} onSaved={load} />
      <DashboardTour open={tourOpen} onClose={() => setTourOpen(false)} onFinished={() => setShowWelcome(true)} />
      <FirstCheckInWelcome
        open={showWelcome && !tourOpen && !checkedInToday}
        firstName={firstName}
        onBegin={() => { setShowWelcome(false); setCheckInOpen(true); }}
        onDismiss={() => setShowWelcome(false)}
      />
      <RecommendationModal />
    </div>
  );
}