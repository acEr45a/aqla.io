import { readPreferences } from "@/lib/readPreferences";
import React, { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/AuthContext";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ArrowLeft, ChevronRight, LogOut } from "lucide-react";
import WorkspacePage from "@/components/common/WorkspacePage";
import PageLoader from "@/components/common/PageLoader";

const DEFAULTS = {
  // notifications
  daily_reminder: true,
  reminder_time: "08:00",
  weekly_review_day: "sunday",
  protocol_alerts: true,
  experiment_alerts: true,
  email_updates: false,
  // experience
  show_uncertainty: true,
  supplement_content: true,
  reduced_motion: false,
  // privacy
  research_contribution: false,
  clinician_sharing: false,
  ai_memory: true,
  usage_analytics: true,
};

const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

const groups = [
  {
    title: "Reminders",
    hint: "Set your preferred schedule. Delivery depends on the notifications available for your account.",
    fields: [
      ["daily_reminder", "Daily check-in reminder"],
      ["reminder_time", "Reminder time"],
      ["weekly_review_day", "Weekly review day"],
      ["protocol_alerts", "Protocol alerts"],
      ["experiment_alerts", "Experiment alerts"],
      ["email_updates", "Weekly email updates"],
    ],
  },
  {
    title: "Experience",
    hint: "Choose how you prefer to see content where these options are supported.",
    fields: [
      ["show_uncertainty", "Show uncertainty indicators"],
      ["supplement_content", "Show supplement content"],
      ["reduced_motion", "Reduce motion"],
    ],
  },
  {
    title: "Data and privacy",
    hint: "These switches record your preferences. For data access and deletion, visit Trust and data.",
    fields: [
      ["research_contribution", "Contribute to research"],
      ["ai_memory", "Allow the coach to use past conversations"],
      ["usage_analytics", "Allow usage analytics"],
    ],
  },
];

const links = [
  ["/account-management", "Account management"],
  ["/trust", "Trust and data"],
  ["/evidence-library", "Evidence library"],
  ["/help-center", "Help center"],
];

export default function Settings() {
  const { user, isLoadingAuth } = useAuth();
  if (isLoadingAuth) return <PageLoader inline label="Loading settings…" />;
  if (!user?.id) return <p role="alert">Sign in to view your settings.</p>;
  return <MemberSettings key={user.id} user={user} />;
}

function MemberSettings({ user }) {
  const navigate = useNavigate();
  const [signOutFailed, setSignOutFailed] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [saving, setSaving] = useState(false);

  async function signOut() {
    setLeaving(true);
    setSignOutFailed(false);
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      window.location.href = "/";
    } catch {
      setLeaving(false);
      setSignOutFailed(true);
    }
  }

  return (
    <WorkspacePage eyebrow="Account" title="Settings" description={user.email}>
      <button type="button" onClick={() => navigate(-1)} className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft aria-hidden="true" size={16} /> Back
      </button>
      <div className="mt-5 grid items-start gap-8 md:grid-cols-[minmax(0,1fr)_15rem]">
        <Preferences owner={user.id} disabled={saving || leaving} setSaving={setSaving} />
        <aside className="min-w-0">
          <h2 className="font-display text-lg">Account and resources</h2>
          <nav aria-label="Account and resources" className="mt-3 divide-y divide-border/60">
            {links.map(([to, label]) => (
              <Link key={to} to={to} className="flex items-center justify-between gap-2 py-3 text-sm hover:text-primary">
                {label}<ChevronRight aria-hidden="true" size={16} />
              </Link>
            ))}
          </nav>
          <Button type="button" variant="outline" className="mt-5 gap-2" disabled={saving || leaving} onClick={signOut}>
            <LogOut aria-hidden="true" size={16} /> {leaving ? "Signing out…" : "Sign out"}
          </Button>
          {signOutFailed && <p role="alert" className="mt-2 text-sm">Couldn’t sign out. Please try again.</p>}
        </aside>
      </div>
    </WorkspacePage>
  );
}

function Preferences({ owner, disabled, setSaving }) {
  const [attempt, setAttempt] = useState(0);
  const [stored, setStored] = useState(null);
  const [failed, setFailed] = useState(false);
  const [status, setStatus] = useState(null);
  const [time, setTime] = useState("");
  const busy = useRef(false);

  useEffect(() => {
    let active = true;
    async function load() {
      const values = await readPreferences(owner);
      if (active) {
        setStored(values);
        setTime(values.reminder_time ?? DEFAULTS.reminder_time);
      }
    }
    load().catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [owner, attempt]);

  if (failed) return (
    <div>
      <p role="alert">Couldn’t load your preferences.</p>
      <Button type="button" variant="outline" className="mt-3" onClick={() => {
        setFailed(false);
        setAttempt(n => n + 1);
      }}>Retry</Button>
    </div>
  );
  if (!stored) return <PageLoader inline label="Loading settings…" />;

  const prefs = { ...DEFAULTS, ...stored };
  async function save(key, value) {
    if (busy.current || disabled || prefs[key] === value) return;
    busy.current = true;
    setSaving(true);
    setStatus({ key, text: "Saving…" });
    try {
      const latest = await readPreferences(owner);
      const { data, error } = await supabase.from("profiles")
        .update({ preferences: { ...latest, [key]: value } })
        .eq("id", owner).select("id,preferences").maybeSingle();
      if (error || data?.id !== owner || data.preferences?.[key] !== value) throw new Error("Unconfirmed change");
      setStored(data.preferences);
      setStatus({ key, text: "Saved" });
    } catch {
      if (key === "reminder_time") setTime(prefs.reminder_time);
      setStatus({ key, error: true, text: "Couldn’t confirm this change. Try again." });
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  return (
    <div className="min-w-0 space-y-7">
      {groups.map(({ title, hint, fields }) => (
        <section className="aqla-panel rounded-2xl px-4 pt-5 sm:px-6" key={title}>
          <h2 className="font-display text-lg">{title}</h2>
          <p className="mt-1 mb-4 text-sm leading-relaxed text-muted-foreground">{hint}</p>
          {fields.map(([key, label]) => (
            <div key={key} className="border-t border-border/60 py-3">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                <label htmlFor={key} className="min-w-[7rem] flex-1 text-sm">{label}</label>
                {key === "reminder_time" ? (
                  <Input id={key} type="time" value={time} disabled={disabled} className="w-32"
                    onChange={event => { setTime(event.target.value); setStatus(null); }}
                    onBlur={() => time ? save(key, time) : setTime(prefs.reminder_time)}
                    onKeyDown={event => { if (event.key === "Enter") event.currentTarget.blur(); }} />
                ) : key === "weekly_review_day" ? (
                  <select id={key} value={prefs[key]} disabled={disabled} onChange={event => save(key, event.target.value)}
                    className="h-10 rounded-md border border-border bg-background px-3 text-sm">
                    {DAYS.map(day => <option key={day} value={day}>{day[0].toUpperCase() + day.slice(1)}</option>)}
                  </select>
                ) : (
                  <Switch id={key} checked={prefs[key] === true} disabled={disabled} onCheckedChange={value => save(key, value)} />
                )}
              </div>
              {status?.key === key && (
                <p role={status.error ? "alert" : "status"} className="mt-1 text-xs text-muted-foreground">{status.text}</p>
              )}
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
