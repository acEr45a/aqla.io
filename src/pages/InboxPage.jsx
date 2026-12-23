import React, { useState, useEffect, useCallback, useRef } from "react";
import { supabase } from "@/lib/supabase";
import Sidebar from "@/components/inbox/Sidebar";
import ThreadList from "@/components/inbox/ThreadList";
import ReadingPane from "@/components/inbox/ReadingPane";
import ComposeModal from "@/components/inbox/ComposeModal";
import SuperAdminAuditFeed from "@/components/inbox/SuperAdminAuditFeed";
import CustomInboxSettings from "@/components/settings/CustomInboxSettings";
import { inboxSounds } from "@/lib/inboxSounds";
import { sanitizeHtml } from "@/lib/sanitizeHtml";
import { DEFAULT_SIGNATURE, MAIL_EMAIL, MAIL_NAME, MAIL_FROM, MAIL_ACTION, mailCategory, isOutboundMail } from "@/lib/inboxMailConfig";

export default function InboxPage({ embedded = false }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [threads, setThreads] = useState([]);
  const [selectedThreadId, setSelectedThreadId] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [activeFolder, setActiveFolder] = useState("inbox");
  const [activeCategory, setActiveCategory] = useState(null);
  const [activeTag, setActiveTag] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [globalAuditMode, setGlobalAuditMode] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [composeOpen, setComposeOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [actionError, setActionError] = useState("");
  const [actionStatus, setActionStatus] = useState("");
  const [signature, setSignature] = useState(DEFAULT_SIGNATURE);
  const loadSequence = useRef(0);
  const signatureReady = useRef(false);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(async ({ data: { session }, error }) => {
      if (error) throw error;
      if (!session?.user || !active) return;
      const { data: profile, error: profileError } = await supabase.from("profiles").select("*").eq("id", session.user.id).maybeSingle();
      if (profileError) throw profileError;
      if (!active) return;
      setCurrentUser({ id: session.user.id, email: session.user.email, ...profile });
      setIsSuperAdmin(["super_admin", "admin"].includes(profile?.role));
      const { data: settings, error: settingsError } = await supabase.from("user_inbox_settings").select("signature_html").eq("user_id", session.user.id).maybeSingle();
      if (settingsError) throw settingsError;
      if (active) { setSignature(settings?.signature_html ?? DEFAULT_SIGNATURE); signatureReady.current = true; }
    }).catch((error) => { if (active) setActionError(error.message || "Account settings could not be loaded."); });
    return () => { active = false; };
  }, []);

  const loadMailbox = useCallback(async () => {
    const sequence = ++loadSequence.current;
    setLoading(true);
    try {
      const { data: dbThreads, error: threadErr } = await supabase.from("threads").select("*, messages (*)").order("updated_at", { ascending: false });
      if (threadErr) throw threadErr;
      if (sequence !== loadSequence.current) return;
      const formatted = (dbThreads || []).map((thread) => ({
        ...thread,
        messages: [...(thread.messages || [])].sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()),
      }));
      setThreads(formatted);
      setSelectedThreadId((currentId) => formatted.some((thread) => thread.id === currentId) ? currentId : null);
      setSelectedIds((previous) => previous.filter((id) => formatted.some((thread) => thread.id === id)));
      setLoadError(null);
    } catch (error) {
      if (sequence === loadSequence.current) setLoadError(error.message || "Please try again.");
    } finally {
      if (sequence === loadSequence.current) setLoading(false);
    }
  }, []);

  useEffect(() => { loadMailbox(); }, [loadMailbox]);
  useEffect(() => {
    const channel = supabase.channel("aqla-mail-sync")
      .on("postgres_changes", { event: "*", schema: "public", table: "messages" }, (payload) => {
        if (payload.eventType === "INSERT") inboxSounds.playInboundChime();
        loadMailbox();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "threads" }, () => loadMailbox())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [loadMailbox]);

  const handleBulkAction = useCallback(async (action, singleId) => {
    const targetIds = singleId ? [singleId] : selectedIds;
    if (!targetIds.length) return;
    const starValues = new Map(threads.filter((thread) => targetIds.includes(thread.id)).map((thread) => [thread.id, !thread.is_starred]));
    setActionError(""); setActionStatus("");
    try {
      if (action === "markRead" || action === "markUnread") {
        const { error } = await supabase.from("messages").update({ is_read: action === "markRead" }).in("thread_id", targetIds);
        if (error) throw error;
      } else if (action === "toggleStar") {
        for (const id of targetIds) {
          const thread = threads.find((item) => item.id === id);
          if (!thread) continue;
          const { error } = await supabase.from("threads").update({ is_starred: starValues.get(id) }).eq("id", id);
          if (error) throw error;
        }
      } else {
        const fields = { archive: { is_archived: true }, delete: { is_trashed: true }, star: { is_starred: true } };
        if (!fields[action]) return;
        const { error } = await supabase.from("threads").update(fields[action]).in("id", targetIds);
        if (error) throw error;
      }
      setThreads((previous) => previous.map((thread) => {
        if (!targetIds.includes(thread.id)) return thread;
        if (action === "markRead" || action === "markUnread") return { ...thread, messages: (thread.messages || []).map((message) => ({ ...message, is_read: action === "markRead" })) };
        if (action === "toggleStar") return { ...thread, is_starred: starValues.get(thread.id) ?? thread.is_starred };
        if (action === "star") return { ...thread, is_starred: true };
        if (action === "archive") return { ...thread, is_archived: true };
        if (action === "delete") return { ...thread, is_trashed: true };
        return thread;
      }));
      setSelectedIds([]);
      if (action === "archive" || action === "delete") setSelectedThreadId((id) => targetIds.includes(id) ? null : id);
    } catch (error) {
      setActionError(`Mail action failed: ${error.message || "Please try again."}`);
      loadMailbox();
    }
  }, [selectedIds, threads, loadMailbox]);

  const handleSendMessage = useCallback(async (messagePayload) => {
    const files = messagePayload.attachments || [];
    if (!currentUser?.id) throw new Error("Your session is not ready. Please sign in and try again.");
    if (!signatureReady.current) throw new Error("Your mail signature has not loaded. Open Settings to load or save it before sending.");
    setActionError(""); setActionStatus("");
    const bodyHtml = sanitizeHtml(messagePayload.body_html) + (signature ? `<br>${sanitizeHtml(signature)}` : "");
    const mail = { to: messagePayload.recipient_email, from: MAIL_FROM, subject: messagePayload.subject, html: bodyHtml };
    // Older handlers require a top-level recipient. Fail closed until attachment support ships.
    const attachments = await Promise.all(files.map(async file => {
      const bytes = new Uint8Array(await file.arrayBuffer());
      let binary = "";
      for (let i = 0; i < bytes.length; i += 32768) {
        binary += String.fromCharCode(...bytes.subarray(i, i + 32768));
      }
      return { filename: file.name, content: btoa(binary) };
    }));
    const { data, error } = await supabase.functions.invoke("send-email", {
      body: files.length ? { attachmentMail: { ...mail, attachments } } : mail,
    });
    if (error) throw new Error(`Delivery could not be confirmed: ${error.message || "Request failed"}. Your draft has been kept; check delivery before retrying.`);
    if (data?.success !== true) throw new Error(data?.errors?.join("; ") || data?.error || "Delivery was not accepted. Your draft has been kept.");

    // Record a sent message only after the delivery service confirms acceptance.
    const threadId = messagePayload.thread_id || crypto.randomUUID();
    const newMessage = {
      id: crypto.randomUUID(), email_id: `outbound-${crypto.randomUUID()}`, thread_id: threadId,
      sender_email: MAIL_EMAIL, sender_name: MAIL_NAME, recipient_email: messagePayload.recipient_email,
      subject: messagePayload.subject || "(No subject)", body_html: bodyHtml,
      attachments: files.map(({ name, size }) => ({ name, size, sentOnly: true })),
      is_read: true, is_encrypted: false, created_at: new Date().toISOString(),
    };
    try {
      if (!messagePayload.thread_id) {
        const { error: threadError } = await supabase.from("threads").insert({
          id: threadId, subject: newMessage.subject, participant_emails: [newMessage.recipient_email, MAIL_EMAIL],
          category: messagePayload.category || "Support",
        });
        if (threadError) throw threadError;
      }
      const { error: messageError } = await supabase.from("messages").insert(newMessage);
      if (messageError) throw messageError;
      setThreads((previous) => {
        if (previous.some((thread) => thread.id === threadId)) return previous.map((thread) => thread.id === threadId
          ? { ...thread, updated_at: newMessage.created_at, messages: [...(thread.messages || []).filter((message) => message.id !== newMessage.id), newMessage] }
          : thread);
        return [{ id: threadId, subject: newMessage.subject, participant_emails: [newMessage.recipient_email, MAIL_EMAIL],
          category: messagePayload.category || "Support", updated_at: newMessage.created_at, messages: [newMessage] }, ...previous];
      });
      setSelectedThreadId(threadId);
      setActionStatus("Message accepted for delivery.");
      return { sent: true };
    } catch (recordError) {
      const warning = `Message accepted for delivery, but its mailbox record could not be saved: ${recordError.message || "Storage error"}. Do not resend this message.`;
      setActionError(warning);
      return { sent: true, warning };
    }
  }, [currentUser?.id, signature]);

  const handleSaveDraft = useCallback(async (draftPayload) => {
    if (!currentUser?.id) throw new Error("Your session is not ready.");
    const { error } = await supabase.from("draft_history").insert({
      user_id: currentUser.id, recipient_email: draftPayload.recipient_email, subject: draftPayload.subject,
      body_html: draftPayload.body_html, updated_at: new Date().toISOString(),
    });
    if (error) throw error;
    return { saved: true };
  }, [currentUser?.id]);

  const visibleThreads = threads.filter((thread) => {
    if (activeFolder === "starred" && !thread.is_starred) return false;
    if (activeFolder === "archive" && !thread.is_archived) return false;
    if (activeFolder === "trash" && !thread.is_trashed) return false;
    if (activeFolder === "spam" && !thread.is_spam) return false;
    if (activeFolder === "sent" && !thread.messages?.some(isOutboundMail)) return false;
    if (activeFolder === "inbox" && (thread.is_archived || thread.is_trashed || thread.is_spam)) return false;
    if (activeCategory && mailCategory(thread.category) !== activeCategory) return false;
    if (activeTag && !thread.tags?.includes(activeTag)) return false;
    return true;
  });
  const selectedThread = threads.find((thread) => thread.id === selectedThreadId) || null;
  const counts = {
    inbox: threads.filter((thread) => !thread.is_archived && !thread.is_trashed && !thread.is_spam && thread.messages?.some((message) => !message.is_read)).length,
    starred: threads.filter((thread) => thread.is_starred).length,
    sent: threads.filter((thread) => thread.messages?.some(isOutboundMail)).length,
    archive: threads.filter((thread) => thread.is_archived).length, spam: threads.filter((thread) => thread.is_spam).length,
    trash: threads.filter((thread) => thread.is_trashed).length,
  };
  const selectFolder = (folder) => { setActiveFolder(folder); setSelectedThreadId(null); setSelectedIds([]); setSearchQuery(""); };
  useEffect(() => {
    const onKeyDown = (event) => {
      if (composeOpen || settingsOpen || event.altKey || event.ctrlKey || event.metaKey || event.target?.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) return;
      if (event.key.toLowerCase() === "c") { event.preventDefault(); setComposeOpen(true); }
      else if (event.key === "e" && selectedThreadId) handleBulkAction("archive", selectedThreadId);
      else if (event.key === "#" && selectedThreadId) handleBulkAction("delete", selectedThreadId);
      else if (event.key === "j" || event.key === "k") {
        const index = visibleThreads.findIndex((thread) => thread.id === selectedThreadId);
        const next = visibleThreads[event.key === "j" ? index + 1 : index - 1];
        if (next) setSelectedThreadId(next.id);
      } else if (event.key === "/") { event.preventDefault(); document.querySelector('input[aria-label="Search mail"]')?.focus(); }
      else if (event.key === "Escape") setSelectedThreadId(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedThreadId, visibleThreads, handleBulkAction, composeOpen, settingsOpen]);

  return (
    <main aria-label="AQLA mailbox" className={`flex w-full min-w-0 flex-col overflow-hidden bg-background font-sans text-sm text-foreground antialiased ${embedded ? "h-full min-h-0" : "h-[100dvh]"}`}>
      {loadError && <div role="alert" className="flex shrink-0 items-center justify-between gap-4 border-b border-border bg-destructive/10 px-5 py-3 text-sm text-foreground"><span>Unable to load mailbox: {loadError}</span><button type="button" onClick={loadMailbox} disabled={loading} className={MAIL_ACTION}>{loading ? "Retrying…" : "Retry"}</button></div>}
      {actionError && <div role="alert" className="flex shrink-0 items-center justify-between gap-4 border-b border-border bg-destructive/10 px-5 py-3 text-sm text-foreground"><span>{actionError}</span><button type="button" onClick={() => setActionError("")} className={MAIL_ACTION}>Dismiss</button></div>}
      {actionStatus && <div role="status" className="flex shrink-0 items-center justify-between border-b border-border px-5 py-2 text-xs text-primary"><span>{actionStatus}</span><button type="button" onClick={() => setActionStatus("")} className={MAIL_ACTION}>Dismiss</button></div>}
      <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
        <div className={selectedThread && !globalAuditMode ? "hidden lg:flex" : "flex"}><Sidebar activeFolder={activeFolder} setActiveFolder={selectFolder} activeCategory={activeCategory} setActiveCategory={setActiveCategory} activeTag={activeTag} setActiveTag={setActiveTag} counts={counts} onCompose={() => setComposeOpen(true)} onOpenSettings={() => setSettingsOpen(true)} collapsed={sidebarCollapsed} setCollapsed={setSidebarCollapsed} isSuperAdmin={isSuperAdmin} globalAuditMode={globalAuditMode} setGlobalAuditMode={setGlobalAuditMode} /></div>
        {globalAuditMode ? <SuperAdminAuditFeed threads={threads} onRefresh={loadMailbox} loading={loading} onInspectThread={(id) => { setSelectedThreadId(id); setGlobalAuditMode(false); }} /> : <div className="flex min-h-0 min-w-0 flex-1">
          <div className={`${selectedThread ? "hidden md:flex" : "flex"} min-h-0 min-w-0 flex-1 md:w-[clamp(20rem,32vw,23.75rem)] md:flex-none`}><ThreadList threads={visibleThreads} selectedThreadId={selectedThreadId} title={activeFolder.charAt(0).toUpperCase() + activeFolder.slice(1)} onSelectThread={(thread) => { setSelectedThreadId(thread.id); handleBulkAction("markRead", thread.id); }} selectedIds={selectedIds} onToggleSelect={(id) => setSelectedIds((previous) => previous.includes(id) ? previous.filter((item) => item !== id) : [...previous, id])} onSelectAll={(ids) => setSelectedIds(ids.every((id) => selectedIds.includes(id)) ? selectedIds.filter((id) => !ids.includes(id)) : [...new Set([...selectedIds, ...ids])])} onBulkAction={handleBulkAction} onRefresh={loadMailbox} searchQuery={searchQuery} setSearchQuery={setSearchQuery} loading={loading} onCompose={() => setComposeOpen(true)} /></div>
          <div className={`${selectedThread ? "flex" : "hidden md:flex"} min-h-0 min-w-0 flex-1`}><ReadingPane thread={selectedThread} onBack={() => setSelectedThreadId(null)} onArchive={(id) => handleBulkAction("archive", id)} onDelete={(id) => handleBulkAction("delete", id)} onToggleStar={(id) => handleBulkAction("toggleStar", id)} onMarkUnread={(id) => handleBulkAction("markUnread", id)} onSendMessage={handleSendMessage} currentUser={currentUser} /></div>
        </div>}
      </div>
      <ComposeModal open={composeOpen} onClose={() => setComposeOpen(false)} onSendMessage={handleSendMessage} onSaveDraft={handleSaveDraft} currentUser={currentUser} />
      <CustomInboxSettings open={settingsOpen} onClose={() => setSettingsOpen(false)} currentUser={currentUser} onSaved={(html) => { setSignature(html); signatureReady.current = true; }} />
    </main>
  );
}
