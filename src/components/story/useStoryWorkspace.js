import { useCallback, useEffect, useRef, useState } from "react";
import storyClient from "@/lib/storyClient";
const PREVIEW = { status: "unavailable", serverNow: null, range: "today", activeSession: null, events: [], baseline: { status: "empty", domains: [], assessments: [], tests: [], message: null }, storyMessage: "Read-only design preview. No account records are loaded and recording is disabled." };
const REVISION_KEY = "aqla.story.revision.v1";
export default function useStoryWorkspace(range, preview) {
  const [snapshot, setSnapshot] = useState(preview ? PREVIEW : null);
  const [loading, setLoading] = useState(!preview), [busy, setBusy] = useState(false), [error, setError] = useState(null), [needsReconcile, setNeedsReconcile] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const generation = useRef(0), mounted = useRef(true), mutation = useRef(false), channel = useRef(null), latestRefresh = useRef(null), currentRange = useRef(range);
  currentRange.current = range;
  const refresh = useCallback(async ({ silent = false } = {}) => {
    if (preview || mutation.current) return;
    const current = ++generation.current;
    if (!silent) setLoading(true);
    try {
      const result = await storyClient.getStory({ range, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone });
      if (!mounted.current || current !== generation.current) return;
      setSnapshot(result);
      if (result.status === "ready") {
        setNeedsReconcile(false);
        setError(null);
        // Background reads confirm the current state but cannot prove whether
        // the previous action was applied if its acknowledgement was lost.
        if (!silent) setSaveError(null);
      }
    } catch (failure) {
      if (mounted.current && current === generation.current) setError(failure.message || "Your records could not be refreshed. Try again.");
    } finally { if (mounted.current && current === generation.current) setLoading(false); }
  }, [range, preview]);
  latestRefresh.current = refresh;
  useEffect(() => {
    mounted.current = true; refresh();
    const visibleRefresh = () => { if (!document.hidden) refresh({ silent: true }); };
    const interval = window.setInterval(visibleRefresh, 15000);
    const revision = event => { if (event.key === REVISION_KEY) visibleRefresh(); };
    document.addEventListener("visibilitychange", visibleRefresh); window.addEventListener("online", visibleRefresh); window.addEventListener("storage", revision);
    if (!preview && typeof BroadcastChannel !== "undefined") { channel.current = new BroadcastChannel("aqla.story.v1"); channel.current.onmessage = visibleRefresh; }
    return () => { mounted.current = false; generation.current++; window.clearInterval(interval); document.removeEventListener("visibilitychange", visibleRefresh); window.removeEventListener("online", visibleRefresh); window.removeEventListener("storage", revision); channel.current?.close(); channel.current = null; };
  }, [refresh, preview]);
  const mutate = useCallback(async (method, payload = {}) => {
    if (preview || mutation.current || needsReconcile) return;
    mutation.current = true; const operationGeneration = ++generation.current; setBusy(true); setError(null); setSaveError(null);
    try {
      const result = await storyClient[method]({ ...payload, requestId: crypto.randomUUID() });
      if (!mounted.current) return;
      if (operationGeneration === generation.current) {
        if (result.range === currentRange.current) setSnapshot(result);
        else setSnapshot(previous => previous ? { ...previous, activeSession: result.activeSession, serverNow: result.serverNow } : null);
      }
      setNeedsReconcile(false);
      channel.current?.postMessage({ type: "refresh" });
      try { localStorage.setItem(REVISION_KEY, crypto.randomUUID()); } catch { /* Revision hints are optional; no records are stored locally. */ }
    } catch (failure) {
      if (mounted.current) {
        setNeedsReconcile(true);
        setSaveError(failure.code === "invalid_operation" || failure.code === "unauthenticated"
          ? failure.message
          : "We couldn’t confirm the change. Check the timer and timeline before trying again.");
      }
    } finally {
      mutation.current = false;
      if (mounted.current) {
        // Keep transitions locked until a read for the latest selected range
        // confirms the current session, including when the range changed mid-write.
        setNeedsReconcile(true);
        await latestRefresh.current?.({ silent: true });
        if (mounted.current) setBusy(false);
      }
    }
  }, [preview, needsReconcile]);
  return { snapshot, loading, busy, error, saveError, needsReconcile, refresh, mutate };
}
