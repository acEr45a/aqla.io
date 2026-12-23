import { UndoSend, useUndoSend } from "./UndoSend";
import MailAttachments from "./MailAttachments";
import React, { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Send } from "lucide-react";
import { inboxSounds } from "@/lib/inboxSounds";
import { MAIL_NAME, MAIL_EMAIL, MAIL_ACTION, MAIL_PRIMARY, MAIL_INPUT, textToMailHtml } from "@/lib/inboxMailConfig";

export default function ComposeModal({ open, onClose, onSendMessage, onSaveDraft }) {
  const [recipient, setRecipient] = useState("");
  const [subject, setSubject] = useState("");
  const { seconds, waitForSend, undo } = useUndoSend(open);
  const [files, setFiles] = useState([]);
  const [body, setBody] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const [draftStatus, setDraftStatus] = useState("");
  const [confirmedDelivery, setConfirmedDelivery] = useState(false);

  useEffect(() => {
    setDraftStatus("");
    if (!open || isSending || confirmedDelivery || !onSaveDraft || (!recipient && !subject && !body)) return;
    let active = true;
    const timer = setTimeout(async () => {
      setDraftStatus("Saving draft…");
      try {
        const result = await onSaveDraft({ recipient_email: recipient, subject, body_html: textToMailHtml(body) });
        if (active && result?.saved) setDraftStatus("Draft saved");
      } catch (error) {
        if (active) setDraftStatus(`Draft could not be saved: ${error.message || "Try again."}`);
      }
    }, 3000);
    return () => { active = false; clearTimeout(timer); };
  }, [recipient, subject, body, open, onSaveDraft, isSending, confirmedDelivery]);

  const startNew = () => {
    setFiles([]); setRecipient(""); setSubject(""); setBody(""); setSendError(""); setConfirmedDelivery(false);
  };
  const handleSend = async (event) => {
    event.preventDefault();
    if (!recipient.trim() || !body.trim() || isSending || confirmedDelivery) return;
    setIsSending(true);
    setSendError("");
    try {
      if (!await waitForSend()) return;
      const result = await onSendMessage({
        recipient_email: recipient.trim(), sender_email: MAIL_EMAIL, sender_name: MAIL_NAME,
        subject: subject.trim() || "(No subject)", category: "Support", body_html: textToMailHtml(body),
        attachments: files, is_read: true, created_at: new Date().toISOString(),
      });
      inboxSounds.playSendSound();
      if (result?.warning) {
        setSendError(result.warning);
        setConfirmedDelivery(true);
      } else {
        startNew();
        onClose();
      }
    } catch (error) {
      setSendError(error.message || "Message could not be sent. Your draft is still here.");
    } finally {
      setIsSending(false);
    }
  };

  return <Dialog open={open} onOpenChange={(next) => { if (!next && !isSending) onClose(); }}>
    <DialogContent className="flex max-h-[90dvh] w-[calc(100%-2rem)] max-w-[42rem] flex-col overflow-hidden rounded-xl border-border bg-card p-0 font-sans text-foreground shadow-2xl [&>button]:text-muted-foreground">
      <DialogHeader className="border-b border-border px-6 py-5 text-left">
        <DialogTitle className="text-lg font-semibold tracking-tight">New message</DialogTitle>
        <DialogDescription className="text-xs text-muted-foreground">From {MAIL_NAME} · {MAIL_EMAIL}</DialogDescription>
      </DialogHeader>
      <form onSubmit={handleSend} className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <div className="space-y-3 px-6 py-5">
          <label className="grid grid-cols-[3rem_1fr] items-center gap-2 text-sm text-muted-foreground"><span>To</span><input type="email" required autoFocus placeholder="name@example.com" value={recipient} disabled={isSending || confirmedDelivery} onChange={(event) => setRecipient(event.target.value)} className={MAIL_INPUT} /></label>
          <label className="grid grid-cols-[3rem_1fr] items-center gap-2 text-sm text-muted-foreground"><span>Subject</span><input placeholder="Subject" value={subject} disabled={isSending || confirmedDelivery} onChange={(event) => setSubject(event.target.value)} className={MAIL_INPUT} /></label>
        </div>
        <div className="shrink-0 px-6">
          <textarea required aria-label="Message body" placeholder="Write your message…" value={body} disabled={isSending || confirmedDelivery} onChange={(event) => setBody(event.target.value)} className="min-h-[clamp(8rem,25dvh,14rem)] w-full resize-y rounded-md bg-transparent px-1 py-2 text-[15px] leading-7 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 disabled:opacity-70" />
          {sendError && <p role="alert" className="mb-4 rounded-md bg-accent p-3 text-sm leading-6 text-foreground">{sendError}</p>}
        </div>
        <div className="space-y-3 border-t border-border px-6 py-4">
          <MailAttachments files={files} onChange={setFiles} disabled={isSending || confirmedDelivery} />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span role="status" className="max-w-[24rem] text-xs text-muted-foreground">{draftStatus || (confirmedDelivery ? "Delivery accepted. This draft is kept for reference." : "Your saved signature will be added.")}</span>
            {seconds ? <UndoSend seconds={seconds} undo={undo} /> : confirmedDelivery ? <button type="button" onClick={startNew} className={MAIL_ACTION}>Start a new message</button> : <button type="submit" disabled={isSending || !recipient.trim() || !body.trim()} className={MAIL_PRIMARY}><Send size={15} />{isSending ? "Sending…" : "Send message"}</button>}
          </div>
        </div>
      </form>
    </DialogContent>
  </Dialog>;
}
