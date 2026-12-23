import React, { useEffect, useRef, useState } from "react";
import { getTurnstileSiteKey, loadTurnstile } from "@/lib/captcha";

// Keep each token single-use even if a second submit arrives before React renders.
export function useCaptcha() {
  const token = useRef(null);
  const [ready, setReady] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const update = React.useCallback(value => {
    token.current = value;
    setReady(Boolean(value));
  }, []);
  function consume() {
    const value = token.current;
    update(null);
    return value;
  }
  function reset() {
    update(null);
    setAttempt(n => n + 1);
  }
  return { ready, consume, reset, attempt, onToken: update };
}

export default function TurnstileWidget({ action, onToken }) {
  const host = useRef(null);
  const [retry, setRetry] = useState(0);
  const [status, setStatus] = useState("Checking your browser…");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let id;
    function fail(message) {
      if (!active) return;
      active = false;
      onToken(null);
      setStatus(message);
      setFailed(true);
    }
    setFailed(false);
    setStatus("Checking your browser…");
    onToken(null);
    const timer = setTimeout(() => fail("Verification timed out."), 90000);
    async function start() {
      const sitekey = await getTurnstileSiteKey();
      if (!active) return;
      await loadTurnstile();
      if (!active) return;
      setStatus("");
      id = window.turnstile.render(host.current, {
        sitekey, action, theme: "dark", size: "flexible", retry: "never",
        "refresh-expired": "manual",
        callback(value) {
          if (!active) return;
          clearTimeout(timer);
          if (!value) return fail("Verification failed.");
          onToken(value);
        },
        "error-callback": () => fail("Verification failed."),
        "timeout-callback": () => fail("Verification timed out."),
        "expired-callback": () => fail("Verification expired."),
      });
      if (id == null) fail("Verification could not start.");
    }
    start().catch(() => fail("Verification unavailable. Check your connection or content blocker."));
    return () => {
      active = false;
      clearTimeout(timer);
      if (id != null) window.turnstile?.remove(id);
    };
  }, [action, retry, onToken]);

  return <div className="min-w-0 text-sm text-muted-foreground">
    <div ref={host} hidden={failed} />
    <span role="status">{status}</span>
    {failed && <button type="button" className="ml-2 text-primary underline" onClick={() => setRetry(n => n + 1)}>
      Retry verification
    </button>}
  </div>;
}
