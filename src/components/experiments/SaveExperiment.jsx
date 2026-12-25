import React, { useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import { supabase } from "@/lib/supabase";
import { saveExperimentRun } from "@/lib/experimentClient";

// A key change discards the whole controller, including trials and pending UI.
// Count transitions even if React batches a sign-out and sign-in together.
export function useExperimentIdentity() {
  const { user, isAuthenticated, isLoadingAuth } = useAuth();
  const profileId = isAuthenticated && !isLoadingAuth ? user?.id : null;
  const [identity, setIdentity] = useState({ id: null, revision: 0 });
  useLayoutEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      const id = event === "SIGNED_OUT" ? null : session?.user?.id ?? null;
      setIdentity(previous => previous.id === id ? previous : { id, revision: previous.revision + 1 });
    });
    return () => subscription.unsubscribe();
  }, []);
  const owner = profileId && profileId === identity.id ? profileId : null;
  return { owner, key: `${identity.revision}-${owner ?? "guest"}` };
}

export function startExperiment(kind, owner) {
  if (!owner) return null;
  const id = globalThis.crypto?.randomUUID?.();
  let method = "unknown";
  return {
    recordInput(input) {
      if (method === "unknown") method = input;
      else if (method !== input) method = "mixed";
    },
    complete(summary) {
      return Object.freeze({
        id, user_id: owner, kind, protocol: 1, input_method: method,
        completed_at: new Date().toISOString(), summary,
      });
    },
  };
}

export default function SaveExperiment({ run, onOpenStory }) {
  const [status, setStatus] = useState("ready");
  const locked = useRef(false);
  async function save() {
    if (locked.current || !run.id) return;
    locked.current = true;
    setStatus("saving");
    try {
      await saveExperimentRun(run);
      setStatus("saved");
    } catch {
      locked.current = false;
      setStatus("failed");
    }
  }

  if (!run.id) return <p role="status">Saving is unavailable in this browser. This run is unsaved.</p>;
  return (
    <div className="my-4 space-y-2 text-sm">
      {status !== "saved" && <p>
        Your private Story keeps the task, version, date, controls and response counts{run.kind === "arrow" ? " with median times" : ""}. Individual answers stay out of your Story.
      </p>}
      <div role="status">
        {status === "saving" && "Saving to your private Story…"}
        {status === "failed" && "We couldn’t confirm the save. Retry this run or check your Story."}
        {status === "saved" && "Saved to your private Story."}
      </div>
      {status === "saved" ? (
        <Link to="/mind#experiments" onClick={onOpenStory} className="inline-flex min-h-11 items-center text-primary underline focus-visible:outline focus-visible:outline-primary">View my Story</Link>
      ) : (
        <button type="button" className="min-h-11 rounded-full border border-primary px-5 text-primary focus-visible:outline focus-visible:outline-primary"
          disabled={status === "saving"} onClick={save}>
          {status === "failed" ? "Retry save" : "Save to my Story"}
        </button>
      )}
    </div>
  );
}
