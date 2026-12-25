import React, { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Download, Trash2 } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { apiClient } from "@/api/apiClient";
import { useAuth } from "@/lib/AuthContext";
import WorkspacePage from "@/components/common/WorkspacePage";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

const EXPORT_TABLES = ["assessments", "cognitive_tests", "protocols", "experiments", "daily_check_ins", "brain_domains"];
const DELETE_ENTITIES = ["Assessment", "CognitiveTest", "Protocol", "Experiment", "DailyCheckIn", "BrainDomain", "HealthProfile"];

async function confirmOwner(owner) {
  const { data, error } = await supabase.auth.getSession();
  if (error || !owner || data?.session?.user?.id !== owner) throw new Error("Account unavailable");
}

// The generic list helper converts read errors to empty arrays. A failed or
// truncated read here must never silently become a successful file download.
async function readExport(table, owner) {
  const records = [];
  let count;
  do {
    const { data, error, count: total } = await supabase.from(table)
      .select("*", { count: "exact" }).eq("created_by_id", owner)
      .order("id").range(records.length, records.length + 499);
    if (error || !Array.isArray(data) || !Number.isInteger(total) ||
        (count !== undefined && total !== count) || (!data.length && records.length < total) ||
        data.some(row => row.created_by_id !== owner)) throw new Error("Incomplete export");
    count = total;
    records.push(...data);
  } while (records.length < count);
  if (records.length !== count || new Set(records.map(record => record.id)).size !== count) {
    throw new Error("Records changed during export");
  }
  return [table === "daily_check_ins" ? "daily_checkins" : table, records];
}

export default function Trust() {
  const { user } = useAuth();
  const [busy, setBusy] = useState(null);
  const [notice, setNotice] = useState(null);
  const disabled = !!busy || !user?.id;

  async function exportData() {
    if (disabled) return;
    const owner = user.id;
    setBusy("export");
    setNotice(null);
    try {
      await confirmOwner(owner);
      const entries = await Promise.all(EXPORT_TABLES.map(table => readExport(table, owner)));
      await confirmOwner(owner);
      const content = { exported: new Date().toISOString(), ...Object.fromEntries(entries) };
      const blob = new Blob([JSON.stringify(content, null, 2)], { type: "application/json" });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = "aqla-data-export.json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      setNotice({ action: "export", message: "Export prepared. Check your browser’s downloads." });
    } catch {
      setNotice({ action: "export", error: true, message: "We couldn’t confirm all six record types. No file was created. Try again." });
    } finally {
      setBusy(null);
    }
  }

  async function deleteRecords() {
    if (disabled) return;
    setBusy("delete");
    setNotice(null);
    let started = false;
    try {
      await confirmOwner(user.id);
      started = true;
      const results = await Promise.allSettled(DELETE_ENTITIES.map(entity =>
        apiClient.entities[entity].deleteMany({ created_by_id: user.id })
      ));
      if (results.some(result => result.status === "rejected")) throw new Error("Incomplete deletion");
      setNotice({ action: "delete", message: "The deletion requests finished. Your account remains open." });
    } catch {
      setNotice({ action: "delete", error: true, message: started
        ? "Some requests failed. Some records may already have been deleted. Check your records before trying again."
        : "Your session couldn’t be confirmed. No deletion requests were sent." });
    } finally {
      setBusy(null);
    }
  }

  const feedback = action => notice?.action === action && (
    <p role={notice.error ? "alert" : "status"} className="mt-3 text-sm text-foreground">{notice.message}</p>
  );
  return (
    <WorkspacePage eyebrow="Account" title="Trust and data"
      description="See which records you can download or remove here. These tools cover only the categories listed below.">
      <Link to="/settings" className="inline-flex min-h-11 items-center gap-2 text-sm text-primary hover:underline">
        <ArrowLeft size={16} aria-hidden="true"/> Back to settings
      </Link>
      <div className="max-w-2xl space-y-8 py-6 text-sm leading-relaxed text-muted-foreground">
        <section>
          <h2 className="mb-2 text-xl text-foreground">What your records mean</h2>
          <p>Check-ins reflect your own ratings. Saved tasks describe your performance on a particular attempt. The brain map helps you find records and doesn’t measure neural activity.</p>
          <p className="mt-3">Manage optional country sharing in <Link to="/community" className="text-primary underline">The Pulse</Link>. Read the <Link to="/privacy" className="text-primary underline">privacy policy</Link> for details about data handling.</p>
        </section>
        <section className="border-t border-border pt-6">
          <h2 className="mb-2 text-xl text-foreground">Download six record types</h2>
          <p>Get one JSON file with your assessments, saved tasks, protocols, legacy experiments, daily check-ins and baseline scores. Keep the file somewhere private.</p>
          <p className="mt-3">This export excludes your health profile, Cognitive Story experiment runs, Story sessions, recovery logs, messages and account settings.</p>
          <button onClick={exportData} disabled={disabled}
            className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-5 font-medium text-primary-foreground disabled:opacity-50">
            <Download size={16} aria-hidden="true"/>{busy === "export" ? "Preparing…" : "Download export"}
          </button>
          {feedback("export")}
        </section>
        <section className="border-t border-border pt-6">
          <h2 className="mb-2 text-xl text-foreground">Delete seven record types</h2>
          <p>This permanently removes the six categories above and your health profile together. It leaves your account open. It doesn’t request deletion of your Cognitive Story experiment runs, Story sessions, recovery logs or messages.</p>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <button disabled={disabled} className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-full border border-destructive/70 px-5 text-foreground hover:bg-destructive/10 disabled:opacity-50">
                <Trash2 size={16} aria-hidden="true"/>{busy === "delete" ? "Sending requests…" : "Review deletion"}
              </button>
            </AlertDialogTrigger>
            <AlertDialogContent className="max-h-[90dvh] w-[min(92vw,32rem)] overflow-y-auto rounded-2xl">
              <AlertDialogHeader>
                <AlertDialogTitle>Delete these seven record types?</AlertDialogTitle>
                <AlertDialogDescription className="leading-relaxed">
                  This permanently removes your assessments, saved tasks, protocols, legacy experiments, daily check-ins, baseline scores and health profile. You can’t undo this. Your account stays open. Cognitive Story experiment runs are excluded.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel className="min-h-11">Cancel</AlertDialogCancel>
                <AlertDialogAction disabled={disabled} onClick={deleteRecords} className="min-h-11 bg-destructive text-destructive-foreground hover:bg-destructive hover:brightness-110">
                  Delete these records
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
          {feedback("delete")}
        </section>
      </div>
    </WorkspacePage>
  );
}
