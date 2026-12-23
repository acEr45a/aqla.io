// @ts-nocheck
// supabase/functions/send-email/index.ts
// AQLA Transactional Email Edge Function powered by Resend (noreply@aqla.io)

import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const RESEND_API_URL = "https://api.resend.com/emails";
const DEFAULT_FROM = "AQLA <noreply@aqla.io>";

function buildProfessionalEmail({ subject, contentHtml, paragraphs, actionButton }) {
  const bodyContent = contentHtml || (paragraphs || []).map((p) => `<p style="margin: 0 0 16px 0; font-size: 14px; color: #9ca3af; line-height: 1.65;">${p}</p>`).join("");
  const buttonHtml = actionButton
    ? `
      <table cellpadding="0" cellspacing="0" border="0" style="margin: 28px 0 12px 0;">
        <tr>
          <td align="center">
            <a href="${actionButton.url}" target="_blank" style="display: inline-block; padding: 14px 36px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-size: 13px; font-weight: 600; color: #0c0d0e; background-color: #c9f24e; text-decoration: none; border-radius: 12px; letter-spacing: 0.02em; box-shadow: 0 4px 20px rgba(201, 242, 78, 0.25);">
              ${actionButton.label} &rarr;
            </a>
          </td>
        </tr>
      </table>
    `
    : "";

  return `<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
  <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${subject || "AQLA"}</title>
</head>
<body style="margin: 0; padding: 0; width: 100% !important; background-color: #0c0d0e; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; -webkit-font-smoothing: antialiased;">
  <table width="100%" bgcolor="#0c0d0e" cellpadding="0" cellspacing="0" border="0" style="table-layout: fixed; width: 100% !important; background-color: #0c0d0e;">
    <tr>
      <td align="center" style="padding: 48px 16px;">
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width: 540px; background-color: #131518; border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 20px; overflow: hidden; box-shadow: 0 20px 50px rgba(0, 0, 0, 0.5);">
          <tr>
            <td height="3" style="background: linear-gradient(90deg, #c9f24e 0%, #10b981 100%); line-height: 3px; font-size: 3px;">&nbsp;</td>
          </tr>
          <tr>
            <td style="padding: 40px 36px 32px 36px;">
              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom: 32px; border-bottom: 1px solid rgba(255, 255, 255, 0.06); padding-bottom: 24px;">
                <tr>
                  <td align="left">
                    <table cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td style="vertical-align: middle; padding-right: 12px;">
                          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 44 44" width="34" height="34" style="display: block;">
                            <path d="M8.5 32.5 18.5 11.5 28.5 32.5" fill="none" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
                            <path d="m28.5 32.5 7.5 -8.5" fill="none" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round"/>
                            <path d="m12.8 23.5 7.8 0" fill="none" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round"/>
                            <circle cx="22.5" cy="23.5" r="7.5" fill="#C9F24E" opacity="0.22"/>
                            <circle cx="22.5" cy="23.5" r="3.6" fill="#C9F24E"/>
                          </svg>
                        </td>
                        <td style="vertical-align: middle;">
                          <span style="font-size: 16px; font-weight: 600; letter-spacing: 0.22em; color: #ffffff; text-transform: uppercase; display: block; line-height: 1;">AQLA</span>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              <h1 style="margin: 0 0 16px 0; font-size: 22px; font-weight: 500; color: #ffffff; letter-spacing: -0.01em; line-height: 1.3;">
                ${subject}
              </h1>

              <div style="font-size: 14px; line-height: 1.65; color: #9ca3af;">
                ${bodyContent}
              </div>

              ${buttonHtml}
            </td>
          </tr>
          <tr>
            <td style="background-color: #0e1012; border-top: 1px solid rgba(255, 255, 255, 0.05); padding: 20px 36px; text-align: center;">
              <p style="margin: 0; font-size: 11px; color: #4b5563; line-height: 1.5;">
                &copy; ${new Date().getFullYear()} AQLA.io &middot; Advanced Cognitive Operating System
              </p>
              <p style="margin: 4px 0 0 0; font-size: 11px; color: #374151;">
                Sent securely from <span style="color: #6b7280;">noreply@aqla.io</span>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const resendApiKey = Deno.env.get("RESEND_API_KEY") ?? "";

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
      .select("role")
      .eq("id", user.id)
      .single();
    if (profileError || !["admin", "super_admin"].includes(profile?.role)) {
      return reject(403, "Administrator access required");
    }

    const payload = await req.json();
    const mail = payload.attachmentMail ?? payload;
    const { to, subject, html, text, from = DEFAULT_FROM, actionButton, recipientIds, sendToAll, message } = mail;
    const files: { filename: string; content: string }[] = [];
    if ("attachmentMail" in payload || "attachments" in payload) {
      const invalid = () => new Response(JSON.stringify({ error: "Invalid mail attachments or recipient." }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
      if (!payload.attachmentMail || Object.keys(payload).length !== 1 || typeof to !== "string" ||
        !to.trim() || sendToAll || recipientIds || !Array.isArray(mail.attachments) ||
        !mail.attachments.length || mail.attachments.length > 5) return invalid();
      let remaining = 5 * 1024 * 1024;
      for (const file of mail.attachments) {
        const { filename, content } = file ?? {};
        if (typeof filename !== "string" || !filename.trim() || filename.length > 180 ||
          /[\\/\x00-\x1f\x7f]/.test(filename) || typeof content !== "string" || !content ||
          content.length > Math.ceil(remaining / 3) * 4 || content.length % 4 ||
          /[^A-Za-z0-9+/=]/.test(content) || file.path !== undefined) return invalid();
        try {
          remaining -= atob(content).length;
        } catch {
          return invalid();
        }
        if (remaining < 0) return invalid();
        files.push({ filename, content });
      }
    }

    if (sendToAll && profile.role !== "admin") {
      return new Response(JSON.stringify({ error: "Unauthorized: admin role required to email all users" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const recipients: string[] = [];

    if (sendToAll) {
      const { data: allUsers } = await adminClient.from("profiles").select("email");
      (allUsers || []).forEach((u) => {
        if (u.email && !recipients.includes(u.email)) recipients.push(u.email);
      });
    } else if (recipientIds && Array.isArray(recipientIds) && recipientIds.length > 0) {
      const { data: users } = await adminClient.from("profiles").select("email").in("id", recipientIds);
      (users || []).forEach((u) => {
        if (u.email && !recipients.includes(u.email)) recipients.push(u.email);
      });
    } else if (to) {
      if (Array.isArray(to)) recipients.push(...to);
      else recipients.push(to);
    }

    if (recipients.length === 0) {
      return new Response(JSON.stringify({ error: "No valid recipient email addresses found." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const emailSubject = subject || "AQLA Update";
    const emailText = text || message || "";
    const paragraphs = emailText ? emailText.split(/\\n\\n+/).map((p: string) => p.replace(/\\n/g, "<br/>")) : [];

    const finalHtml = html && html.includes("<!DOCTYPE")
      ? html
      : buildProfessionalEmail({ subject: emailSubject, contentHtml: html, paragraphs, actionButton });

    let sentCount = 0;
    const errors: string[] = [];

    for (const recipient of recipients) {
      try {
        const res = await fetch(RESEND_API_URL, {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${resendApiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from,
            to: [recipient],
            subject: emailSubject,
            html: finalHtml,
            ...(files.length ? { attachments: files } : {}),
            text: emailText || "AQLA Update",
          }),
        });

        if (res.ok) {
          sentCount++;
        } else {
          const errData = await res.json().catch(() => ({}));
          errors.push(`${recipient}: ${errData.message || res.statusText}`);
        }
      } catch (err: any) {
        errors.push(`${recipient}: ${err.message}`);
      }
    }

    return new Response(
      JSON.stringify({
        success: sentCount > 0,
        sent_count: sentCount,
        errors: errors.length > 0 ? errors : undefined,
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (error: any) {
    console.error("[send-email] Exception:", error);
    return new Response(
      JSON.stringify({ error: error.message || "Failed to dispatch email" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
