import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/AuthContext";
import PageLoader from "@/components/common/PageLoader";
import ReportRow from "@/components/history/ReportRow";
import PlanHistoryCard from "@/components/history/PlanHistoryCard";
import { generateDailyPdf } from "@/lib/pdf/aqlaPdfDaily";
import { generateWeeklyPdf } from "@/lib/pdf/aqlaPdfWeekly";
import { generateEndOfPlanPdf } from "@/lib/pdf/aqlaPdfEndOfPlan";
import { loadPdfTheme } from "@/lib/pdf/aqlaPdfCore";
import { validCheckIns } from "@/lib/checkInSummary";
import { localDateKey } from "@/lib/dateKey";

const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };

function reportPeriod(startKey, days) {
  if (!startKey || !Number.isInteger(days) || days < 1) return null;
  const key = startKey.slice(0, 10);
  const start = new Date(key + "T00:00:00");
  if (localDateKey(start) !== key) return null;
  return { start, end: addDays(start, days - 1), days };
}

function planPeriod(plan) {
  return reportPeriod(plan?.start_date || plan?.created_at || plan?.created_date, plan?.duration_days ?? 14);
}

async function readOwned(owner, table, column, limit, through) {
  let query = supabase.from(table).select("*").eq("created_by_id", owner)
    .order(column, { ascending: false });
  if (through) query = query.lte(column, through);
  if (limit) query = query.limit(limit);
  const { data, error } = await query;
  if (error || !Array.isArray(data) || data.some(row => row?.created_by_id !== owner)) {
    throw new Error("Could not load member records");
  }
  return data;
}

export default function History() {
  const { user, isLoadingAuth } = useAuth();
  if (isLoadingAuth) return <PageLoader inline label="Loading reports and plans…" />;
  if (!user?.id) return <p role="alert">Sign in to view your reports and plans.</p>;
  return <MemberHistory key={user.id} user={user} />;
}

function MemberHistory({ user }) {
  const owner = user.id;
  const [snapshot, setSnapshot] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [exportError, setExportError] = useState("");
  const active = useRef(false);

  useEffect(() => {
    let cancelled = false;
    active.current = true;
    async function load() {
      const [archives, digests, protocols, domains] = await Promise.all([
        readOwned(owner, "pdf_archives", "date", 100),
        readOwned(owner, "email_digests", "sent_date", 100),
        readOwned(owner, "protocols", "created_at"),
        readOwned(owner, "brain_domains", "updated_at"),
      ]);
      if (!cancelled) setSnapshot({
        archives, digests, protocols, domains,
      });
    }
    load().catch(() => { if (!cancelled) setSnapshot({ failed: true }); });
    return () => { cancelled = true; active.current = false; };
  }, [owner, attempt]);

  if (!snapshot) return <PageLoader inline label="Loading reports and plans…" />;
  if (snapshot.failed) return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      <Link to="/progress" className="text-sm text-primary hover:underline">← Results</Link>
      <p role="alert" className="mt-6">Couldn’t load reports and plans.</p>
      <button type="button" className="mt-3 text-primary underline" onClick={() => {
        setSnapshot(null);
        setAttempt(n => n + 1);
      }}>Retry</button>
    </div>
  );
  const { archives, digests, protocols, domains } = snapshot;

  const runExport = async (download) => {
    setExportError("");
    try {
      await download();
    } catch {
      if (active.current) setExportError("Couldn’t prepare this PDF. Select the download again to retry.");
    }
  };

  const fetchPeriodData = async (period) => {
    const { start, end, days } = period;
    const periodStart = localDateKey(start);
    const periodEnd = localDateKey(end);
    const rows = async (table, column) => {
      const timestamp = column !== "date";
      const { data, error, count } = await supabase.from(table).select("*", { count: "exact" })
        .eq("created_by_id", owner)
        .gte(column, timestamp ? start.toISOString() : periodStart)
        .lt(column, timestamp ? addDays(end, 1).toISOString() : localDateKey(addDays(end, 1)));
      if (error || !Array.isArray(data) || count !== data.length || data.some(row => row?.created_by_id !== owner)) {
        throw new Error("Incomplete report data");
      }
      return data;
    };
    const checkIns = validCheckIns(await rows("daily_check_ins", "date"), days, end);
    if (checkIns.length < 3) return null;
    const [sessions, cognitiveTests] = await Promise.all([
      rows("game_sessions", "completed_date"), rows("cognitive_tests", "completed_date"),
    ]);
    return { checkIns, sessions, cognitiveTests, periodStart, periodEnd };
  };

  const downloadDaily = async (archive) => {
    const period = reportPeriod(archive.date, 1);
    if (!period) throw new Error("Missing report date");
    const cutoff = new Date(addDays(period.end, 1).getTime() - 1).toISOString();
    const [profiles, tests, checkIns, theme] = await Promise.all([
      readOwned(owner, "health_profiles", "completed_date", 1, cutoff),
      readOwned(owner, "cognitive_tests", "completed_date", 10, cutoff),
      readOwned(owner, "daily_check_ins", "date", 60, archive.date),
      loadPdfTheme(),
    ]);
    if (!active.current) return;
    generateDailyPdf({
      user, protocol: protocols.find(p => p.id === archive.protocol_id), reportDate: period.start,
      checkIns: checkIns.filter(c => c.valid !== false),
      domains: domains.filter(d => Date.parse(d.updated_at) <= Date.parse(cutoff)),
      healthProfile: profiles[0], cognitiveTests: tests, theme,
    });
  };

  const downloadPeriod = async (kind, period, protocol) => {
    if (!period) {
      setExportError("This record has no usable report dates.");
      return;
    }
    const data = await fetchPeriodData(period);
    if (!active.current) return;
    if (!data) {
      setExportError("This period needs at least three complete check-ins for a report.");
      return;
    }
    const theme = await loadPdfTheme();
    if (!active.current) return;
    const gen = kind === "weekly" ? generateWeeklyPdf : generateEndOfPlanPdf;
    gen({ user, protocol, domains: domains.filter(d => Date.parse(d.updated_at) < addDays(period.end, 1).getTime()), theme, ...data });
  };

  const downloadDigest = digest => {
    const protocol = protocols.find(p => p.id === digest.protocol_id);
    const period = digest.kind === "weekly"
      ? reportPeriod(digest.period_key?.replace(/^week-/, ""), 7)
      : planPeriod(protocol);
    return downloadPeriod(digest.kind, period, protocol);
  };

  const reports = [
    // Only render records that carry the fields a row needs — skip partial data.
    ...archives.filter((a) => a?.date && a?.title).map((a) => ({ sortDate: a.date, kind: a.kind, title: a.title, subtitle: `Generated ${a.date}`, onDownload: () => runExport(() => downloadDaily(a)) })),
    ...digests.filter((d) => d?.sent_date && ["weekly", "end_of_plan"].includes(d.kind) && d.status !== "failed").map((d) => ({
      sortDate: d.sent_date?.slice(0, 10) || "",
      kind: d.kind === "weekly" ? "weekly" : "end_of_plan",
      title: d.subject || (d.kind === "weekly" ? "Weekly report" : "End-of-plan report"),
      subtitle: `Emailed ${d.sent_date?.slice(0, 10) || "—"}`,
      onDownload: () => runExport(() => downloadDigest(d)),
    })),
  ].sort((a, b) => (b.sortDate || "").localeCompare(a.sortDate || ""));

  return (
    <div className="max-w-3xl mx-auto px-4 md:px-6 py-8 md:py-10">
      <Link to="/progress" className="text-sm text-primary hover:underline">← Results</Link>
      <h1 className="mt-2 text-3xl md:text-4xl font-light text-foreground">Reports and plans</h1>
      <p className="mt-3 text-muted-foreground text-sm max-w-xl">
        PDFs are rebuilt from available records. Weekly and cycle reports require three complete check-ins in the selected period.
      </p>

      {exportError && <p role="alert" className="mt-4 text-sm">{exportError}</p>}

      <h2 className="mt-10 font-display text-lg text-foreground">Reports & PDFs</h2>
      {reports.length ? (
        <div className="mt-4 space-y-px rounded-2xl overflow-hidden border border-border/60">
          {reports.map((r, i) => (
            <ReportRow key={i} {...r} date={r.sortDate} />
          ))}
        </div>
      ) : (
        <p className="mt-4 text-sm text-muted-foreground aqla-panel rounded-2xl p-6">
          No reports yet.
        </p>
      )}

      <h2 className="mt-10 font-display text-lg text-foreground">Plan library</h2>
      {protocols.length ? (
        <div className="mt-4 space-y-3">
          {protocols.map((p) => (
            <PlanHistoryCard
              key={p.id}
              protocol={p}
              onDownload={() => runExport(() => downloadPeriod("end_of_plan", planPeriod(p), p))}
            />
          ))}
        </div>
      ) : (
        <p className="mt-4 text-sm text-muted-foreground aqla-panel rounded-2xl p-6">No plans yet. <Link className="text-primary underline" to="/protocols">Explore protocols</Link></p>
      )}
    </div>
  );
}
