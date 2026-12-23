import React, { useRef, useState } from "react";
import { useAuth } from "@/lib/AuthContext";
import { supabase } from "@/lib/supabase";
import { createCheckInSave } from "@/lib/checkInSave";
import { localDateKey } from "@/lib/dateKey";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import VoiceCheckIn from "@/components/today/VoiceCheckIn";
import { Sliders, MessageCircle } from "lucide-react";

const FIELDS = [
  { key: "clarity", label: "How mentally clear do you feel?" },
  { key: "energy", label: "How is your energy?" },
  { key: "stress", label: "How is your stress?" },
  { key: "sleep_quality", label: "How well did you sleep?" },
];

const DEMANDS = ["Deep focused work", "Meetings & people", "Learning", "Creative work", "Recovery day"];


export default function CheckInDialog({ open, onOpenChange, onSaved }) {
  const { user } = useAuth();
  return open && user?.id ? <CheckInForm key={user.id} owner={user.id} onOpenChange={onOpenChange} onSaved={onSaved} /> : null;
}

function CheckInForm({ owner, onOpenChange, onSaved }) {
  const [submit] = useState(() => createCheckInSave(supabase, owner));
  const pending = useRef(false);
  const [review, setReview] = useState(false);
  const [mode, setMode] = useState("form");
  const [values, setValues] = useState({});
  const [caffeineDrinks, setCaffeineDrinks] = useState("");
  const [caffeineTime, setCaffeineTime] = useState("");
  const [demand, setDemand] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const complete = DEMANDS.includes(demand) && FIELDS.every(({ key }) =>
    Number.isInteger(values[key]) && values[key] >= 1 && values[key] <= 10
  );

  const reviewVoice = (draft) => {
    const ratings = {};
    for (const { key } of FIELDS) {
      if (Number.isInteger(draft[key]) && draft[key] >= 1 && draft[key] <= 10) ratings[key] = draft[key];
    }
    setValues(ratings);
    setDemand(DEMANDS.find((item) => item.toLowerCase() === draft.demand?.toLowerCase()) || "");
    setCaffeineDrinks(draft.caffeine_drinks || "");
    setCaffeineTime(draft.caffeine_last_time || "");
    setNote(draft.note || "");
    setReview(true);
    setError("");
    setMode("form");
  };

  const saveForm = async () => {
    if (!complete || pending.current) return;
    pending.current = true;
    setSaving(true);
    setError("");
    try {
      await submit({
        date: localDateKey(),
        ...values,
        caffeine_drinks: caffeineDrinks,
        caffeine_last_time: caffeineDrinks.trim() ? caffeineTime : "",
        demand,
        note,
      });
    } catch {
      pending.current = false;
      setSaving(false);
      setError("Could not confirm your check-in. Retry to check the original save.");
      return;
    }
    onOpenChange(false);
    onSaved?.();
  };

  return (
    <Dialog open onOpenChange={(next) => { if (!pending.current) onOpenChange(next); }}>
      <DialogContent className="bg-card border-border max-w-md max-h-[90svh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display font-normal text-xl">Daily check-in</DialogTitle>
        </DialogHeader>

        <div className="flex gap-1 p-1 rounded-full bg-secondary/60 border border-border">
          <button type="button" disabled={saving || !!error} onClick={() => setMode("form")}
            className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-full text-xs transition-colors ${
              mode === "form" ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"}`}>
            <Sliders className="w-3.5 h-3.5" /> Ratings
          </button>
          <button type="button" disabled={saving || !!error} onClick={() => setMode("voice")}
            className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-full text-xs transition-colors ${
              mode === "voice" ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"}`}>
            <MessageCircle className="w-3.5 h-3.5" /> Talk to AQLA
          </button>
        </div>

        {mode === "voice" ? (
          <VoiceCheckIn onComplete={reviewVoice} onCancel={() => setMode("form")} />
        ) : (
        <>
        <fieldset disabled={saving || !!error} className="min-w-0 space-y-6 py-2">
          <p role="status" className="text-sm text-muted-foreground">
            {review && "Review the suggested answers and correct any estimates. "}
            Choose all four ratings and your main demand to save. 1 is low and 10 is high.
          </p>
          {FIELDS.map(({ key, label }) => (
            <fieldset key={key} className="min-w-0">
              <legend className="text-sm mb-3">{label}</legend>
              <div className="grid grid-cols-5 gap-2">
                {Array.from({ length: 10 }, (_, i) => i + 1).map((rating) => (
                  <button key={rating} type="button" aria-pressed={values[key] === rating}
                    onClick={() => setValues((current) => ({ ...current, [key]: rating }))}
                    className={`min-h-11 rounded-xl border text-sm tabular-nums focus-visible:ring-2 focus-visible:ring-primary ${
                      values[key] === rating ? "bg-primary text-primary-foreground border-primary" : "border-border hover:border-primary"
                    }`}>
                    {rating}
                  </button>
                ))}
              </div>
            </fieldset>
          ))}
          <div>
            <p className="text-sm text-foreground mb-3">Caffeinated drinks today (optional)</p>
            <Textarea aria-label="Caffeinated drinks" value={caffeineDrinks} onChange={(e) => setCaffeineDrinks(e.target.value)}
              placeholder="e.g. two double espressos, one green tea, a Red Bull in the afternoon"
              className="bg-secondary/50 border-border text-sm" rows={2} />
            <p className="mt-2 text-xs text-muted-foreground">This is saved with your ratings. Leave it blank if you prefer.</p>
            {caffeineDrinks.trim() && (
              <div className="mt-3 flex flex-col gap-2">
                <span className="text-sm text-muted-foreground">Time of last caffeine</span>
                <input aria-label="Time of last caffeine" type="text" placeholder="Around 2pm" value={caffeineTime} onChange={(e) => setCaffeineTime(e.target.value)}
                  className="rounded-lg border border-border bg-secondary/50 px-3 py-2 text-sm text-foreground" />
              </div>
            )}
          </div>
          <div>
            <p className="text-sm text-foreground mb-3">What takes most of your attention today?</p>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Main demand today">
              {DEMANDS.map((d) => (
                <button
                  type="button"
                  key={d}
                  aria-pressed={demand === d}
                  data-testid={`demand-${d.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
                  onClick={() => {
                    setDemand(demand === d ? "" : d);
                    if (error) setError("");
                  }}
                  className={`px-3.5 py-2 rounded-full border text-xs transition-all cursor-pointer ${
                    demand === d ? "bg-foreground text-background border-foreground font-medium" : "border-border text-muted-foreground hover:text-foreground"}`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>
          <Textarea aria-label="Optional note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional note, such as an interruption or a change in routine"
            className="bg-secondary/50 border-border text-sm" rows={2} />
        </fieldset>
          <button type="button" onClick={saveForm} disabled={saving || !complete}
            className="w-full py-3.5 rounded-full bg-primary text-primary-foreground font-medium disabled:opacity-50 hover:opacity-90 transition-opacity cursor-pointer">
            {saving ? "Saving…" : error ? "Retry save" : "Save check-in"}
          </button>
          {error && <p role="alert" className="text-xs text-destructive text-center font-medium">{error}</p>}
        </>
        )}
      </DialogContent>
    </Dialog>
  );
}