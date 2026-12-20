// @ts-nocheck
// supabase/functions/verifyAdminAccess/index.ts
// Edge Function: Verify Admin OTP and trust device

import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

  const adminClient = createClient(supabaseUrl, supabaseServiceKey);

  try {
    const authHeader = req.headers.get("Authorization");
    const reject = (status: number, error: string) => new Response(JSON.stringify({ error }), {
      status, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
    if (req.method !== "POST") return reject(405, "POST required");
    if (!authHeader) return reject(401, "Authentication required");
    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data, error: authError } = await userClient.auth.getUser();
    const user = data?.user;
    if (authError || !user?.id) return reject(401, "Unauthorized");

    const { data: profile, error: profileError } = await adminClient
      .from("profiles")
      .select("role,admin_trusted_devices,admin_otp_locked_until,admin_otp_failed_attempts")
      .eq("id", user.id)
      .single();
    if (profileError || !["admin", "super_admin"].includes(profile?.role)) {
      return reject(403, "Administrator access required");
    }

    const { device_id, otp, trust_device } = await req.json();
    const trustedDevices = Array.isArray(profile?.admin_trusted_devices) ? profile.admin_trusted_devices : [];

    // Auto-verify check for existing trusted device (not subject to the OTP
    // lockout below — it doesn't involve guessing a code).
    if (!otp && device_id) {
      const isTrusted = trustedDevices.includes(device_id);
      return new Response(JSON.stringify({ verified: isTrusted, error: isTrusted ? undefined : "Device not trusted" }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Verify OTP code
    if (otp) {
      // Lockout check: block further attempts if this account is currently locked out.
      const lockedUntil = profile?.admin_otp_locked_until ? new Date(profile.admin_otp_locked_until) : null;
      if (lockedUntil && lockedUntil.getTime() > Date.now()) {
        const secondsLeft = Math.ceil((lockedUntil.getTime() - Date.now()) / 1000);
        return new Response(
          JSON.stringify({ verified: false, error: `Too many failed attempts. Try again in ${Math.ceil(secondsLeft / 60)} minute(s).` }),
          { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const { data: validOtps, error: lookupError } = await adminClient
        .from("admin_otps")
        .select("*")
        .eq("user_id", user.id)
        .eq("code", String(otp).trim())
        .eq("used", false)
        .gte("expires_at", new Date().toISOString())
        .order("created_at", { ascending: false })
        .limit(1);

      if (lookupError) return reject(503, "Verification unavailable");
      if (!validOtps || validOtps.length === 0) {
        // Record the failed attempt; lock out after MAX_FAILED_ATTEMPTS.
        const currentFailed = (profile?.admin_otp_failed_attempts || 0) + 1;
        const updates: Record<string, unknown> = { admin_otp_failed_attempts: currentFailed };
        if (currentFailed >= MAX_FAILED_ATTEMPTS) {
          updates.admin_otp_locked_until = new Date(Date.now() + LOCKOUT_MINUTES * 60 * 1000).toISOString();
          updates.admin_otp_failed_attempts = 0;
        }
        await adminClient.from("profiles").update(updates).eq("id", user.id);

        return new Response(JSON.stringify({ verified: false, error: "Invalid or expired verification code." }), {
          status: 200,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Only the request that consumes this unused code may grant access.
      const { data: consumed, error: consumeError } = await adminClient.from("admin_otps")
        .update({ used: true }).eq("id", validOtps[0].id).eq("user_id", user.id)
        .eq("used", false).gte("expires_at", new Date().toISOString()).select("id").single();
      if (consumeError || !consumed) return reject(409, "Unable to confirm verification code");

      // Successful verification resets the failed-attempt counter/lockout.
      await adminClient.from("profiles").update({ admin_otp_failed_attempts: 0, admin_otp_locked_until: null }).eq("id", user.id);

      // Trust device if requested
      if (device_id && trust_device && !trustedDevices.includes(device_id)) {
        const updated = [...trustedDevices, device_id];
        await adminClient.from("profiles").update({ admin_trusted_devices: updated }).eq("id", user.id);
      }

      return new Response(JSON.stringify({ verified: true }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ verified: false, error: "Verification code required." }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: any) {
    console.error("[verifyAdminAccess] Error:", error);
    return new Response(JSON.stringify({ error: error.message || "Verification failed" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
