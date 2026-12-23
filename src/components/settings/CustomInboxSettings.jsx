import React, { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { supabase } from "@/lib/supabase";
import { sanitizeHtml } from "@/lib/sanitizeHtml";
import { DEFAULT_SIGNATURE, MAIL_EMAIL, MAIL_NAME, MAIL_ACTION, MAIL_PRIMARY, MAIL_INPUT } from "@/lib/inboxMailConfig";

export default function CustomInboxSettings({ open, onClose, currentUser, onSaved }) {
  const [signature, setSignature] = useState(DEFAULT_SIGNATURE);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  useEffect(() => {
    if (!open || !currentUser?.id) return;
    let active = true;
    setLoading(true); setError(""); setStatus("");
    supabase.from("user_inbox_settings").select("signature_html").eq("user_id", currentUser.id).maybeSingle()
      .then(({ data, error: loadError }) => {
        if (loadError) throw loadError;
        if (active) setSignature(data?.signature_html ?? DEFAULT_SIGNATURE);
      }).catch((loadError) => { if (active) setError(loadError.message || "Signature could not be loaded."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [open, currentUser?.id]);
  const save = async (event) => {
    event.preventDefault();
    if (!currentUser?.id || saving || loading) return;
    setSaving(true); setError(""); setStatus("");
    try {
      const cleanSignature = sanitizeHtml(signature);
      const { error: saveError } = await supabase.from("user_inbox_settings").upsert({
        user_id: currentUser.id, signature_html: cleanSignature, updated_at: new Date().toISOString(),
      });
      if (saveError) throw saveError;
      setSignature(cleanSignature);
      onSaved?.(cleanSignature);
      setStatus("Signature saved.");
    } catch (saveError) { setError(saveError.message || "Signature could not be saved."); }
    finally { setSaving(false); }
  };
  return <Dialog open={open} onOpenChange={(next) => { if (!next && !saving) onClose(); }}>
    <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] max-w-xl overflow-y-auto border-border bg-card p-6 font-sans text-foreground">
      <DialogHeader className="text-left"><DialogTitle className="text-lg">Mail settings</DialogTitle><DialogDescription className="text-sm text-muted-foreground">Your signature for outgoing mail.</DialogDescription></DialogHeader>
      <div className="border-y border-border py-4"><p className="text-xs text-muted-foreground">Configured sending identity</p><p className="mt-2 text-sm">{MAIL_NAME} · {MAIL_EMAIL}</p><p className="mt-1 text-xs text-muted-foreground">Delivery and receiving status are not checked here.</p></div>
      <form onSubmit={save} className="space-y-5">
        <label className="block space-y-2 text-sm"><span className="text-muted-foreground">Signature HTML</span><textarea value={signature} disabled={loading || saving} onChange={(event) => { setSignature(event.target.value); setStatus(""); }} rows={5} className={`${MAIL_INPUT} resize-y font-mono text-xs leading-6`} placeholder="<p>AQLA<br>developer@aqla.io</p>" /></label>
        <div><p className="mb-3 text-xs text-muted-foreground">Preview</p><div className="min-h-20 overflow-x-auto rounded-md bg-background p-4 text-sm leading-6 text-foreground [&_a]:text-primary [&_img]:max-w-full" dangerouslySetInnerHTML={{ __html: sanitizeHtml(signature) }} /></div>
        {error && <p role="alert" className="text-sm text-foreground">{error}</p>}
        {!currentUser?.id && <p role="alert" className="text-sm text-foreground">Sign in to load and save your signature.</p>}
        <div className="flex flex-wrap items-center justify-between gap-3"><span role="status" className="text-xs text-muted-foreground">{loading ? "Loading signature…" : status}</span><div className="flex gap-2"><button type="button" onClick={onClose} disabled={saving} className={MAIL_ACTION}>Close</button><button type="submit" disabled={saving || loading || !currentUser?.id} className={MAIL_PRIMARY}>{saving ? "Saving…" : "Save signature"}</button></div></div>
      </form>
    </DialogContent>
  </Dialog>;
}
