import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import { DEFAULT_STORY_SETUP, resolveStorySetup, validateStorySetup, withoutStorySetup } from "../../../shared/onboarding/handoff.js";

// Consume the private draft once. It never enters storage, a URL or a mutation.
export default function useStorySetupHandoff({ snapshot, loading, preview, setKind, setDuration, setLabel }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const owner = useRef(user?.id);
  const pending = useRef(preview ? null : validateStorySetup(location.state?.storySetup));
  const pendingOwner = useRef(location.state?.storySetupFor);
  const [notice, setNotice] = useState("");
  const stateKey = snapshot?.activeSession?.id || snapshot?.status;
  const noticeState = useRef(null);

  useLayoutEffect(() => {
    if (location.state && (Object.hasOwn(location.state, "storySetup") || Object.hasOwn(location.state, "storySetupFor"))) {
      navigate(location.pathname + location.search + location.hash, {
        replace: true,
        state: withoutStorySetup(location.state),
      });
    }
  }, [location, navigate]);

  useEffect(() => {
    if (owner.current !== user?.id) {
      pending.current = null;
      owner.current = user?.id;
      setKind(DEFAULT_STORY_SETUP.kind);
      setDuration(DEFAULT_STORY_SETUP.durationMinutes);
      setLabel(DEFAULT_STORY_SETUP.label);
      setNotice("");
      return;
    }
    if (!pending.current || loading) return;
    const draft = pending.current;
    pending.current = null;
    if (!user?.id || preview || pendingOwner.current !== user.id) return;
    noticeState.current = stateKey;
    if (snapshot?.activeSession) {
      setNotice("Your existing session is restored. New session choices were not applied.");
      return;
    }
    if (snapshot?.status !== "ready") {
      setNotice("Recording is unavailable. Set up your session again when the connection returns.");
      return;
    }
    const setup = resolveStorySetup({ setup: draft, activeSession: snapshot.activeSession, preview, ownerId: pendingOwner.current, accountId: user.id });
    if (!setup) return;
    setKind(setup.kind);
    setDuration(setup.durationMinutes);
    setLabel(setup.label);
    setNotice("Your choices are ready. Select Start session to begin the timer.");
  }, [loading, snapshot, preview, user?.id, setKind, setDuration, setLabel, stateKey]);
  useEffect(() => {
    if (stateKey !== noticeState.current) setNotice("");
  }, [stateKey]);
  return notice;
}
