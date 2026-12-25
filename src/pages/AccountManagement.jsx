import { readPreferences } from "@/lib/readPreferences";
import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import WorkspacePage from "@/components/common/WorkspacePage";
import PageLoader from "@/components/common/PageLoader";
import { supabase } from "@/lib/supabase";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import SettingRow from "@/components/settings/SettingRow";
import SettingsSection from "@/components/settings/SettingsSection";
import { ArrowLeft } from "lucide-react";

const DEFAULTS = {
  display_name: "",
  occupation: "",
  primary_goal: "focus",
  email_updates: false,
  email_protocol: true,
  email_review: true,
  email_frequency: "weekly",
  privacy_level: "standard",
  research_contribution: false,
  ai_memory: true,
};

const GOALS = [
  { value: "focus", label: "Sharper focus" },
  { value: "memory", label: "Better memory" },
  { value: "energy", label: "More mental energy" },
  { value: "stress", label: "Lower stress load" },
  { value: "sleep", label: "Better sleep and recovery" },
];

const PRIVACY = ["minimal", "standard", "open"];

export default function AccountManagement() {
  const { user, isLoadingAuth } = useAuth();
  if (isLoadingAuth) return <PageLoader inline label="Loading account…" />;
  if (!user?.id) return <p role="alert">Sign in to view your account.</p>;
  return (
    <WorkspacePage eyebrow="Account management" title="Your account" description={user.email}>
      <Link to="/settings" className="inline-flex items-center gap-2 text-sm text-primary hover:underline">
        <ArrowLeft aria-hidden="true" size={16} /> App settings and notifications
      </Link>
      <Preferences key={user.id} user={user} />
    </WorkspacePage>
  );
}

function Preferences({ user }) {
  const owner = user.id;
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const [stored, setStored] = useState(null);
  const [draft, setDraft] = useState({});
  const [status, setStatus] = useState(null);
  const busy = useRef(false);

  useEffect(() => {
    let active = true;
    readPreferences(owner).then(values => {
      if (active) setStored(values);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [owner, attempt]);

  if (failed) return (
    <div className="mt-6">
      <p role="alert">Couldn’t load your account preferences.</p>
      <Button type="button" variant="outline" className="mt-3" onClick={() => {
        setFailed(false);
        setAttempt(n => n + 1);
      }}>Retry</Button>
    </div>
  );
  if (!stored) return <PageLoader inline label="Loading account…" />;

  const prefs = { ...DEFAULTS, display_name: user.full_name || "", ...stored };
  const saving = status?.pending;
  const edits = Object.fromEntries(Object.entries(draft).filter(([key, value]) => value !== prefs[key]));
  const dirty = Object.keys(edits).length > 0;

  async function update(patch, field = Object.keys(patch)[0]) {
    if (busy.current || !Object.keys(patch).length) return;
    busy.current = true;
    setStatus({ field, pending: true, text: "Saving…" });
    try {
      // Refresh before merging so other settings changed since page load survive.
      const latest = await readPreferences(owner);
      const { data, error } = await supabase.from("profiles")
        .update({ preferences: { ...latest, ...patch } })
        .eq("id", owner).select("id,preferences").maybeSingle();
      if (error || data?.id !== owner ||
          Object.entries(patch).some(([key, value]) => data.preferences?.[key] !== value)) {
        throw new Error("Save unconfirmed");
      }
      setStored(data.preferences);
      // Only clear confirmed drafts. A later keystroke belongs to the next save.
      setDraft(current => Object.fromEntries(Object.entries(current)
        .filter(([key, value]) => patch[key] !== value)));
      setStatus({ field, text: "Saved" });
    } catch {
      setStatus({ field, error: true, text: "Couldn’t confirm this change. Try again." });
    } finally {
      busy.current = false;
    }
  }

  const feedback = field => status?.field === field &&
    !(field === "profile" && dirty && !status.error && !status.pending) && (
    <p role={status.error ? "alert" : "status"} className="mt-2 text-sm text-muted-foreground">{status.text}</p>
  );
  const toggle = key => (
    <Switch id={key} checked={prefs[key] === true} disabled={saving} onCheckedChange={value => update({ [key]: value })} />
  );
  const textInput = key => (
    <Input id={key} className="w-52 max-w-full" value={draft[key] ?? prefs[key] ?? ""}
      onChange={event => {
        const value = event.target.value;
        setDraft(current => ({ ...current, [key]: value }));
        if (!saving && status?.field === "profile") setStatus(null);
      }} />
  );

  return (
    <div className="max-w-2xl">
      <SettingsSection title="Profile" hint="Save your name and occupation together. Other preferences save when changed.">
        <form onSubmit={event => { event.preventDefault(); update(edits, "profile"); }}>
          <SettingRow controlId="display_name" title="Display name">{textInput("display_name")}</SettingRow>
          <SettingRow controlId="occupation" title="Occupation">{textInput("occupation")}</SettingRow>
          <div className="flex flex-wrap items-center gap-3 py-3">
            <Button type="submit" disabled={saving || !dirty} className="disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100">
              Save profile
            </Button>
            {dirty && !saving && <span className="text-xs text-muted-foreground">Unsaved edits</span>}
          </div>
          {feedback("profile")}
        </form>
        <SettingRow controlId="primary_goal" title="Primary goal">
          <Select disabled={saving} value={prefs.primary_goal} onValueChange={(v) => update({ primary_goal: v })}>
            <SelectTrigger id="primary_goal" className="w-52 max-w-full"><SelectValue /></SelectTrigger>
            <SelectContent>{GOALS.map((g) => <SelectItem key={g.value} value={g.value}>{g.label}</SelectItem>)}</SelectContent>
          </Select>
        </SettingRow>
        {feedback("primary_goal")}
      </SettingsSection>

      <SettingsSection title="Email preferences" hint="Choose the types of updates you prefer. Delivery depends on availability.">
        <SettingRow controlId="email_updates" title="Progress summaries" description="A recap of your check-ins, tests and trends.">
          {toggle("email_updates")}
        </SettingRow>
        {feedback("email_updates")}
        <SettingRow controlId="email_protocol" title="Protocol emails" description="When a protocol starts, ends or needs attention.">
          {toggle("email_protocol")}
        </SettingRow>
        {feedback("email_protocol")}
        <SettingRow controlId="email_review" title="Cycle review emails" description="Updates about your plan review.">
          {toggle("email_review")}
        </SettingRow>
        {feedback("email_review")}
        <SettingRow controlId="email_frequency" title="Frequency">
          <Select disabled={saving} value={prefs.email_frequency} onValueChange={(v) => update({ email_frequency: v })}>
            <SelectTrigger id="email_frequency" className="w-32 max-w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="daily">Daily</SelectItem>
              <SelectItem value="weekly">Weekly</SelectItem>
              <SelectItem value="monthly">Monthly</SelectItem>
            </SelectContent>
          </Select>
        </SettingRow>
        {feedback("email_frequency")}
      </SettingsSection>

      <SettingsSection title="Privacy preferences" hint="These choices record your preferences. Saving them does not delete records or confirm a change in retention.">
        <SettingRow controlId="privacy_level" title="Preferred privacy level">
          <Select disabled={saving} value={prefs.privacy_level} onValueChange={(v) => update({ privacy_level: v })}>
            <SelectTrigger id="privacy_level" className="w-40 max-w-full"><SelectValue /></SelectTrigger>
            <SelectContent>{PRIVACY.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
          </Select>
        </SettingRow>
        {feedback("privacy_level")}
        <Link to="/trust" className="inline-block py-3 text-sm text-primary underline">Trust and data</Link>
        <SettingRow controlId="research_contribution" title="Contribute to research">
          {toggle("research_contribution")}
        </SettingRow>
        {feedback("research_contribution")}
        <SettingRow controlId="ai_memory" title="Allow the coach to use past conversations">
          {toggle("ai_memory")}
        </SettingRow>
        {feedback("ai_memory")}
      </SettingsSection>

    </div>
  );
}
