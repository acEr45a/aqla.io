import React, { useState, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { supabase } from "@/lib/supabase";
import { apiClient } from "@/api/apiClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ShieldCheck, Mail, Loader2, Fingerprint } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import {
  subscribeAdminSession, getAdminSession, isAdminVerified, markAdminVerified, matchesAdminSession,
} from "@/lib/adminSession";

const DEVICE_KEY = "aqla_admin_device_id";

function getDeviceId() {
  if (typeof window === "undefined") return "";
  let id = localStorage.getItem(DEVICE_KEY);
  if (!id) {
    id = (crypto.randomUUID?.() || `dev-${Date.now()}-${Math.random().toString(36).slice(2)}`);
    localStorage.setItem(DEVICE_KEY, id);
  }
  return id;
}

export default function AdminSecurityGate({ children }) {
  const { user, isAuthenticated, isLoadingAuth } = useAuth();
  const scope = useSyncExternalStore(subscribeAdminSession, getAdminSession);
  if (!scope || isLoadingAuth || !isAuthenticated || user?.id !== scope.owner ||
      !["admin", "super_admin"].includes(user.role)) return null;
  return <Verification key={scope.generation} scope={scope}>{children}</Verification>;
}

function Verification({ scope, children }) {
  const [verified, setVerified] = useState(false);
  const [deviceId, setDeviceId] = useState("");
  const [checking, setChecking] = useState(true);
  const [blocked, setBlocked] = useState(false);
  const [code, setCode] = useState("");
  const [trustDevice, setTrustDevice] = useState(true);
  const [otpSent, setOtpSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const mounted = useRef(false);

  useLayoutEffect(() => {
    mounted.current = true;
    let cancelled = false;
    const active = () => !cancelled && getAdminSession() === scope;
    async function check() {
      try {
        if (!await matchesAdminSession(scope) || !active()) return;
        const { data: profile, error } = await supabase.from("profiles")
          .select("role,admin_trusted_devices").eq("id", scope.owner).maybeSingle();
        if (!active() || !await matchesAdminSession(scope) || !active()) return;
        if (error || !["admin", "super_admin"].includes(profile?.role)) return;
        if (isAdminVerified(scope)) {
          setVerified(true);
          return;
        }
        const id = getDeviceId();
        setDeviceId(id);
        if (Array.isArray(profile.admin_trusted_devices) && profile.admin_trusted_devices.includes(id)) {
          const res = await apiClient.functions.invoke("verifyAdminAccess", { device_id: id });
          if (!active() || !await matchesAdminSession(scope) || !active()) return;
          if ((res?.data?.verified ?? res?.verified) === true && !res?.error && !res?.data?.error) {
            setVerified(markAdminVerified(scope));
            return;
          }
          setError("Verify this device with a new code.");
        }
      } catch {
        if (active()) setBlocked(true);
      } finally {
        if (active()) setChecking(false);
      }
    }
    check();
    return () => { cancelled = true; mounted.current = false; };
  }, [scope]);

  async function request(send) {
    if (busy || !deviceId || !mounted.current) return;
    setBusy(true);
    setError("");
    try {
      if (!await matchesAdminSession(scope) || !mounted.current) return;
      const res = send
        ? await apiClient.functions.invoke("sendAdminOtp", {})
        : await apiClient.functions.invoke("verifyAdminAccess", { device_id: deviceId, otp: code, trust_device: trustDevice });
      if (!await matchesAdminSession(scope) || !mounted.current) return;
      const result = res?.data ?? res;
      if (res?.error || result?.error) setError(result?.error || res.error);
      else if (send && result?.sent === true) setOtpSent(true);
      else if (!send && result?.verified === true) setVerified(markAdminVerified(scope));
      else setError(send ? "Could not send the code." : "Verification failed.");
    } catch {
      if (mounted.current && scope === getAdminSession()) setError("Could not complete verification. Try again.");
    } finally {
      if (mounted.current && scope === getAdminSession()) setBusy(false);
    }
  }

  if (verified && isAdminVerified(scope)) return children;
  if (blocked || (!checking && !deviceId)) return <p role="alert">Could not confirm admin access. Reload to try again.</p>;
  if (checking) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-md flex-col justify-center px-4 py-10">
      <div className="aqla-panel rounded-3xl p-6 sm:p-8">
        <div className="rounded-xl bg-primary/10 p-2.5 text-primary w-fit"><ShieldCheck className="h-5 w-5" /></div>
        <h1 className="mt-4 text-2xl font-light text-foreground">Verify it's you</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Verify with a one-time email code to access staff tools.
        </p>

        <div className="mt-6 space-y-3">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-xs text-muted-foreground">
              <Mail className="h-3.5 w-3.5" /> Email verification code
            </span>
            {!otpSent && (
              <button onClick={() => request(true)} disabled={busy} className="text-xs text-primary hover:underline">
                Send code
              </button>
            )}
          </div>
          {otpSent && (
            <Input
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              inputMode="numeric"
              placeholder="000000"
              className="text-center text-lg tracking-[0.4em] tabular-nums bg-secondary/50"
            />
          )}
          {otpSent && (
            <button onClick={() => request(true)} disabled={busy} className="text-xs text-muted-foreground hover:text-foreground">
              Resend code
            </button>
          )}
          <label className="flex items-center gap-2.5 pt-1 cursor-pointer">
            <input
              type="checkbox"
              checked={trustDevice}
              onChange={(e) => setTrustDevice(e.target.checked)}
              className="h-4 w-4 rounded border-border accent-primary"
            />
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Fingerprint className="h-3.5 w-3.5" /> Trust this device (skip the code next time)
            </span>
          </label>
        </div>

        <Button
          onClick={() => request(false)}
          disabled={busy || !otpSent || code.length !== 6}
          className="mt-6 w-full rounded-full"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Enter admin console
        </Button>

        {error && <p className="mt-4 text-xs text-destructive">{error}</p>}
      </div>
    </div>
  );
}
