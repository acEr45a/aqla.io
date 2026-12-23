import { UndoSend, useUndoSend } from "./UndoSend";
import MailAttachments from "./MailAttachments";
import React, { useEffect, useState } from "react";
import { ArrowLeft, Archive, Trash2, Mail, Star, Reply, Forward, Paperclip, ChevronDown, ChevronUp, Send, Download } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { sanitizeHtml } from "@/lib/sanitizeHtml";
import { inboxSounds } from "@/lib/inboxSounds";
import { MAIL_EMAIL, MAIL_NAME, MAIL_ACTION, MAIL_PRIMARY, MAIL_INPUT, isOutboundMail, textToMailHtml, attachmentUrl } from "@/lib/inboxMailConfig";

export default function ReadingPane({ thread, onBack, onArchive, onDelete, onToggleStar, onMarkUnread, onSendMessage }) {
  const [collapsed, setCollapsed] = useState(new Set());
  const { seconds, waitForSend, undo } = useUndoSend(thread?.id);
  const [files, setFiles] = useState([]);
  const [body, setBody] = useState("");
  const [recipient, setRecipient] = useState("");
  const [mode, setMode] = useState("reply");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [confirmedDelivery, setConfirmedDelivery] = useState(false);
  const [attachment, setAttachment] = useState(null);
  const messages = thread?.messages || [];
  const threadId = thread?.id;

  useEffect(() => {
    const threadMessages = thread?.messages || [];
    setCollapsed(new Set(threadMessages.slice(0, -1).map((message) => message.id)));
    const inbound = [...threadMessages].reverse().find((message) => !isOutboundMail(message));
    setRecipient(inbound?.sender_email || thread?.participant_emails?.find((email) => email !== MAIL_EMAIL) || "");
    setFiles([]); setBody(""); setMode("reply"); setError(""); setConfirmedDelivery(false); setAttachment(null);
  }, [threadId]);

  const toggle = (id) => setCollapsed((previous) => {
    const next = new Set(previous);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const chooseMode = (nextMode) => {
    if (mode === nextMode) return;
    setFiles([]);
    setMode(nextMode);
    setError("");
    if (nextMode === "forward") {
      setRecipient("");
      const last = messages[messages.length - 1];
      setBody(last ? `\n\n---------- Forwarded message ----------\nFrom: ${last.sender_email || ""}\nDate: ${last.created_at || ""}\nSubject: ${thread.subject || ""}\n\n${last.body_html?.replace(/<[^>]*>/g, " ") || ""}` : "");
    } else {
      const inbound = [...messages].reverse().find((message) => !isOutboundMail(message));
      setRecipient(inbound?.sender_email || thread?.participant_emails?.find((email) => email !== MAIL_EMAIL) || "");
    }
  };
  const send = async (event) => {
    event.preventDefault();
    if (!body.trim() || !recipient.trim() || sending || confirmedDelivery) return;
    setSending(true); setError("");
    try {
      const prefix = mode === "forward" ? "Fwd:" : "Re:";
      if (!await waitForSend()) return;
      const result = await onSendMessage({
        thread_id: mode === "forward" ? undefined : thread.id, sender_name: MAIL_NAME,
        sender_email: MAIL_EMAIL, recipient_email: recipient.trim(),
        subject: thread.subject?.startsWith(prefix) ? thread.subject : `${prefix} ${thread.subject || "(No subject)"}`,
        body_html: textToMailHtml(body), attachments: files, is_read: true, created_at: new Date().toISOString(),
      });
      inboxSounds.playSendSound();
      if (result?.warning) { setError(result.warning); setConfirmedDelivery(true); }
      else { setBody(""); setFiles([]); }
    } catch (sendError) {
      setError(sendError.message || "Message could not be sent. Your reply is still here.");
    } finally { setSending(false); }
  };

  if (!thread) return <section aria-label="Reading pane" className="flex h-full min-w-0 flex-1 items-center justify-center bg-background px-8 text-center"><div><div className="mx-auto mb-7 flex h-16 w-16 items-center justify-center rounded-2xl border border-border text-muted-foreground"><Mail size={28} strokeWidth={1.2} /></div><h2 className="text-xl font-medium tracking-tight text-foreground">Reading pane</h2><p className="mx-auto mt-3 max-w-[33ch] text-sm leading-6 text-muted-foreground">Select a conversation to read or reply.</p><p className="mt-8 text-xs text-muted-foreground"><kbd className="rounded border border-border px-1.5 py-0.5">C</kbd> compose <span className="mx-3">/</span><kbd className="rounded border border-border px-1.5 py-0.5">/</kbd> search</p></div></section>;

  const previewUrl = attachmentUrl(attachment);
  const downloadText = () => {
    if (!attachment?.previewText) return;
    const url = URL.createObjectURL(new Blob([attachment.previewText], { type: "text/plain;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = attachment.name || "attachment.txt";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  };
  return <section aria-label="Reading pane" className="flex h-full min-h-0 min-w-0 flex-1 flex-col bg-background">
    <header className="flex min-h-[4.5rem] flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3 md:px-7">
      <div className="flex min-w-0 items-center gap-3"><button type="button" onClick={onBack} className={`${MAIL_ACTION} px-2 md:hidden`} aria-label="Back to conversation list"><ArrowLeft size={18} /></button><span className="text-xs text-muted-foreground">{messages.length} message{messages.length !== 1 ? "s" : ""}</span></div>
      <div className="flex items-center gap-1">{[[Star, "Star conversation", onToggleStar], [Archive, "Archive conversation", onArchive], [Mail, "Mark unread", onMarkUnread], [Trash2, "Move to trash", onDelete]].map(([Icon, label, action]) => <button type="button" key={label} title={label} aria-label={label} onClick={() => action(thread.id)} className={`${MAIL_ACTION} px-2 ${Icon === Star && thread.is_starred ? "text-primary" : ""}`}><Icon size={17} strokeWidth={1.6} className={Icon === Star && thread.is_starred ? "fill-primary/30" : ""} /></button>)}</div>
    </header>
    <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-10 pt-8 md:px-8 lg:px-10">
      <div className="mx-auto max-w-[48rem]">
        <h1 className="mb-8 break-words text-2xl font-semibold leading-tight tracking-tight text-foreground">{thread.subject || "(No subject)"}</h1>
        <div className="space-y-4">
          {!messages.length && <p className="py-6 text-sm text-muted-foreground">This conversation has no messages yet.</p>}
          {messages.map((message, index) => {
            const isCollapsed = collapsed.has(message.id);
            return <article key={message.id || index} className="overflow-hidden rounded-lg border border-border bg-card">
              <button type="button" onClick={() => toggle(message.id)} aria-expanded={!isCollapsed} className="flex w-full items-start gap-3 p-4 text-left transition-colors hover:bg-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary md:p-5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent text-sm font-medium text-foreground/85">{(message.sender_name || message.sender_email || "?")[0].toUpperCase()}</span>
                <span className="min-w-0 flex-1"><span className="block break-words text-sm font-medium text-foreground">{message.sender_name || message.sender_email || "Unknown sender"}</span><span className="mt-1 block break-all text-xs text-muted-foreground">{message.sender_email}</span>{!isCollapsed && <span className="mt-1 block break-all text-xs text-muted-foreground">to {message.recipient_email}</span>}</span>
                <span className="flex shrink-0 flex-col items-end gap-2"><time className="text-[11px] tabular-nums text-muted-foreground">{message.created_at ? new Date(message.created_at).toLocaleDateString([], { month: "short", day: "numeric" }) : ""}</time>{isCollapsed ? <ChevronDown size={14} /> : <ChevronUp size={14} />}</span>
              </button>
              {!isCollapsed && <div className="px-4 pb-5 md:px-5">
                <div className="mail-message max-w-full overflow-x-auto break-words text-[15px] leading-7 text-foreground/85 [&_a]:text-primary [&_a]:underline [&_img]:max-w-full [&_table]:max-w-full" dangerouslySetInnerHTML={{ __html: sanitizeHtml(message.body_html) }} />
                {message.attachments?.length > 0 && <div className="mt-6 flex flex-wrap gap-2 border-t border-border pt-4">{message.attachments.map((file, fileIndex) => <button type="button" key={fileIndex} onClick={() => setAttachment(file)} className={`${MAIL_ACTION} max-w-full border border-border bg-accent`}><Paperclip size={14} className="shrink-0" /><span className="truncate">{file.name || "Attachment"}</span></button>)}</div>}
              </div>}
            </article>;
          })}
        </div>
        <form onSubmit={send} className="mt-8 rounded-lg border border-border bg-card">
          <div className="flex gap-2 border-b border-border px-4 py-3">{[[Reply, "reply", "Reply"], [Forward, "forward", "Forward"]].map(([Icon, value, label]) => <button key={value} type="button" disabled={sending || confirmedDelivery} onClick={() => chooseMode(value)} aria-pressed={mode === value} className={`${MAIL_ACTION} ${mode === value ? "bg-accent !text-primary" : ""}`}><Icon size={15} />{label}</button>)}</div>
          <div className="space-y-4 p-4 md:p-5">
            <label className="flex items-center gap-3 text-sm text-muted-foreground"><span>To</span><input type="email" required aria-label="Reply recipient" value={recipient} onChange={(event) => setRecipient(event.target.value)} disabled={sending || confirmedDelivery} className={MAIL_INPUT} placeholder="name@example.com" /></label>
            <textarea aria-label={mode === "forward" ? "Forward message" : "Reply message"} required rows={6} value={body} disabled={sending || confirmedDelivery} onChange={(event) => setBody(event.target.value)} placeholder="Write your reply…" className="w-full resize-y rounded-md bg-transparent px-1 py-2 text-[15px] leading-7 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50" />
            {error && <p role="alert" className="rounded-md bg-accent p-3 text-sm leading-6 text-foreground">{error}</p>}
            <MailAttachments key={threadId + mode} files={files} onChange={setFiles} disabled={sending || confirmedDelivery} />
            <div className="flex flex-wrap items-center justify-end gap-3">{seconds ? <UndoSend seconds={seconds} undo={undo} /> : confirmedDelivery ? <span className="text-xs text-foreground/85">Delivery accepted; reply kept for reference.</span> : <button type="submit" disabled={sending || !body.trim() || !recipient.trim()} className={MAIL_PRIMARY}><Send size={15} />{sending ? "Sending…" : mode === "forward" ? "Forward message" : "Send reply"}</button>}</div>
          </div>
        </form>
      </div>
    </div>
    <Dialog open={!!attachment} onOpenChange={(next) => { if (!next) setAttachment(null); }}>
      <DialogContent className="max-h-[90dvh] max-w-3xl overflow-y-auto border-border bg-card text-foreground">
        <DialogHeader><DialogTitle className="break-all text-base">{attachment?.name || "Attachment"}</DialogTitle><DialogDescription className="text-xs text-muted-foreground">{attachment?.type || "File"}{attachment?.size ? ` · ${Math.ceil(attachment.size / 1024)} KB` : ""}</DialogDescription></DialogHeader>
        {previewUrl && /^image\/(png|jpeg|gif|webp)$/i.test(attachment?.type) ? <img src={previewUrl} alt={attachment?.name || "Received attachment"} className="max-h-[60dvh] max-w-full object-contain" /> : previewUrl && attachment?.type === "application/pdf" ? <iframe sandbox="" src={previewUrl} title={attachment.name || "PDF attachment"} className="h-[60dvh] w-full rounded-md bg-white" /> : attachment?.previewText ? <pre className="max-h-[60dvh] overflow-auto whitespace-pre-wrap break-words text-sm">{attachment.previewText}</pre> : <p className="py-8 text-sm text-muted-foreground">No inline preview is available for this file.</p>}
        {previewUrl ? <a href={previewUrl} target="_blank" rel="noopener noreferrer" download={attachment?.name} className={MAIL_ACTION}><Download size={15} />Open / download file</a> : attachment?.previewText ? <button type="button" onClick={downloadText} className={MAIL_ACTION}><Download size={15} />Download file</button> : <p className="text-xs text-muted-foreground">{attachment?.sentOnly ? "Only the file name and size are kept in Sent." : "This record has no usable file URL."}</p>}
      </DialogContent>
    </Dialog>
  </section>;
}
