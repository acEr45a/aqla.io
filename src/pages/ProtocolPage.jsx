import PageLoader from "@/components/common/PageLoader";
import React from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import useMemberPlans from "@/lib/useMemberPlans";
import WorkspacePage from "@/components/common/WorkspacePage";
import DailyPlanPdfButton from "@/components/today/DailyPlanPdfButton";
import EvidenceActionCard from "@/components/evidence/EvidenceActionCard";
import { LIFESTYLE_EVIDENCE } from "@/lib/lifestyleEvidence";
import { Shield, ArrowRight } from "lucide-react";

export default function ProtocolPage() {
  const { user, isLoadingAuth } = useAuth();
  if (isLoadingAuth) return <PageLoader inline label="Checking your account…" />;
  if (!user?.id) return <p role="alert">Sign in to view your records.</p>;
  return <MemberView key={user.id} user={user} />;
}

function MemberView({ user }) {
  const { protocols, checkIns, loading, failed, reload: load } = useMemberPlans(user.id);
  if (loading) return <PageLoader inline label="Loading records…" />;
  if (failed) return <p className="p-6" role="alert">Couldn’t load records. <button className="min-h-11 text-primary hover:underline" onClick={load}>Retry</button></p>;
  const protocol = protocols.find(item => item.status === "active");
  const otherPlans = protocols.filter(item => item.id !== protocol?.id);

  if (!protocol) {
    return (
      <WorkspacePage eyebrow="Your protocol" title="No active plan"
        description="Explore the families to see what each one covers. Browsing won’t start a plan.">
        <Link to="/protocols" className="inline-flex min-h-12 items-center gap-2 rounded-full bg-primary px-6 text-sm font-medium text-primary-foreground">
          Explore protocols <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </WorkspacePage>
    );
  }

  return (
    <WorkspacePage eyebrow={protocol.family || "Current protocol"} title={protocol.name} description={protocol.objective}>
      <div className="[overflow-wrap:anywhere]">
        <div className="flex flex-wrap gap-x-8 gap-y-4 text-sm aqla-panel rounded-2xl px-5 md:px-6 py-5">
          <div><p className="text-xs uppercase tracking-widest text-muted-foreground">Started</p><p className="mt-1 text-foreground tabular-nums">{protocol.start_date || "—"}</p></div>
          <div><p className="text-xs uppercase tracking-widest text-muted-foreground">Review date</p><p className="mt-1 text-foreground tabular-nums">{protocol.review_date || "—"}</p></div>
          <div><p className="text-xs uppercase tracking-widest text-muted-foreground">Duration</p><p className="mt-1 text-foreground tabular-nums">{protocol.duration_days ? `${protocol.duration_days} days` : "—"}</p></div>
        </div>

        <div className="mt-6">
          <DailyPlanPdfButton user={user} protocol={protocol} checkIns={checkIns} domains={[]} />
        </div>

        <section className="mt-10">
          <h2 className="font-display text-lg text-foreground mb-4">Daily actions</h2>
          <div className="space-y-px rounded-2xl overflow-hidden border border-border/60">
            {(protocol.actions || []).map((a, i) => (
              <div key={i} className="flex items-center gap-4 md:gap-5 bg-card/60 px-4 md:px-6 py-4 md:py-5">
                <span className="font-display text-xl text-primary/70 tabular-nums">0{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-foreground">{a.title}</p>
                  {a.detail && <p className="text-xs text-muted-foreground mt-0.5">{a.detail}</p>}
                </div>
                {a.time && <span className="text-xs text-muted-foreground tabular-nums">{a.time}</span>}
              </div>
            ))}
          </div>
        </section>

        <section className="mt-10">
          <h2 className="font-display text-lg text-foreground mb-1">Habit library</h2>
          <p className="text-xs text-muted-foreground mb-4">Open a habit to read its background and sources. This library is available across plans.</p>
          <div className="grid sm:grid-cols-2 gap-3">
            {LIFESTYLE_EVIDENCE.map((action) => (
              <EvidenceActionCard key={action.id} action={action} />
            ))}
          </div>
        </section>

        {protocol.expected_benefits?.length > 0 && (
          <section className="mt-10">
            <h2 className="font-display text-lg text-foreground mb-3">Goals listed in this plan</h2>
            <ul className="space-y-2 text-sm text-muted-foreground">
              {[protocol.expected_benefits].flat().map((b) => <li key={b} className="flex gap-2"><span className="text-primary">+</span>{b}</li>)}
            </ul>
          </section>
        )}

        {protocol.measuring?.length > 0 && (
          <section className="mt-10">
            <h2 className="font-display text-lg text-foreground mb-3">Topics to review</h2>
            <div className="flex flex-wrap gap-2">
              {[protocol.measuring].flat().map((m) => (
                <span key={m} className="px-4 py-2 rounded-full border border-border text-xs text-muted-foreground">{m}</span>
              ))}
            </div>
          </section>
        )}

        {protocol.safety_notes && (
          <section className="mt-10 rounded-2xl border border-[#F2C04E]/25 bg-[#F2C04E]/5 p-5 md:p-6 flex gap-3 md:gap-4">
            <Shield className="w-5 h-5 text-[#F2C04E] shrink-0 mt-0.5" strokeWidth={1.5} />
            <div>
              <p className="text-sm text-foreground font-medium">Safety notes</p>
              <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed">{protocol.safety_notes}</p>
            </div>
          </section>
        )}

        {otherPlans.length > 0 && (
          <section className="mt-12">
            <p className="text-xs uppercase tracking-widest text-muted-foreground">Plan library</p>
            <h2 className="mt-2 font-display text-2xl text-foreground">Other saved plans</h2>
            <div className="mt-5 grid gap-4 md:grid-cols-2">
              {otherPlans.map(plan => (
                <article key={plan.id} className="aqla-panel rounded-2xl p-5">
                  <p className="text-xs uppercase tracking-widest text-muted-foreground">{plan.family}</p>
                  <h3 className="mt-2 text-lg">{plan.name}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{plan.objective}</p>
                </article>
              ))}
            </div>
          </section>
        )}

        <div className="mt-10">
          <Link to="/protocols" className="min-h-11 text-sm text-primary hover:underline inline-flex items-center gap-1.5">
            Explore protocol families <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    </WorkspacePage>
  );
}
