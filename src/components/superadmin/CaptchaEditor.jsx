import React from "react";
import { ShieldCheck } from "lucide-react";

export default function CaptchaEditor() {
  return <section className="aqla-panel space-y-3 rounded-2xl p-5">
    <h2 className="flex items-center gap-2 font-semibold"><ShieldCheck size={16} />Cloudflare Turnstile</h2>
    <p className="text-sm text-muted-foreground">
      Set the public site key in VITE_TURNSTILE_SITE_KEY. Enable Turnstile and configure the matching
      secret in Supabase Auth. Test mode does not skip sign-in verification.
    </p>
    <a className="text-sm text-primary underline" href="https://supabase.com/docs/guides/auth/auth-captcha"
      target="_blank" rel="noopener noreferrer">Supabase CAPTCHA setup</a>
  </section>;
}
