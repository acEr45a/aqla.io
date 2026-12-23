import React, { useState } from "react";
import { Search, Star, Archive, Trash2, Mail, MailOpen, Paperclip, RefreshCw, SlidersHorizontal, X } from "lucide-react";
import { MAIL_ACTION, MAIL_INPUT, mailCategory } from "@/lib/inboxMailConfig";

function timestamp(iso) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toDateString() === new Date().toDateString()
    ? date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
    : date.toLocaleDateString([], { month: "short", day: "numeric" });
}

export default function ThreadList({ threads = [], selectedThreadId, onSelectThread, selectedIds = [], onToggleSelect, onSelectAll, onBulkAction, onRefresh, searchQuery = "", setSearchQuery, loading, title = "Inbox", onCompose }) {
  const [showFilters, setShowFilters] = useState(false);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [hasAttachment, setHasAttachment] = useState(false);
  const [sender, setSender] = useState("");
  const filteredThreads = threads.filter((thread) => {
    const messages = thread.messages || [];
    const unread = messages.some((message) => !message.is_read) || thread.is_unread;
    const attached = messages.some((message) => message.attachments?.length) || thread.has_attachments;
    const query = searchQuery.toLowerCase();
    const from = query.match(/from:(\S+)/)?.[1] || sender.toLowerCase();
    if ((unreadOnly || query.includes("is:unread")) && !unread) return false;
    if (query.includes("is:starred") && !thread.is_starred) return false;
    if ((hasAttachment || query.includes("has:attachment")) && !attached) return false;
    if (from && !messages.some((message) => message.sender_email?.toLowerCase().includes(from))) return false;
    const text = query.replace(/(?:is:unread|is:starred|has:attachment|from:\S+)/g, "").trim();
    return !text || [thread.subject, ...(thread.participant_emails || []), ...messages.map((message) => message.body_html?.replace(/<[^>]*>/g, " ")), ...(thread.tags || [])].some((value) => value?.toLowerCase().includes(text));
  });
  const allSelected = filteredThreads.length > 0 && filteredThreads.every((thread) => selectedIds.includes(thread.id));
  const actions = [["markRead", MailOpen, "Mark read"], ["markUnread", Mail, "Mark unread"], ["star", Star, "Star"], ["archive", Archive, "Archive"], ["delete", Trash2, "Move to trash"]];
  return (
    <section aria-label="Conversations" className="flex h-full min-h-0 w-full min-w-0 flex-col border-r border-border bg-background">
      <header className="space-y-4 border-b border-border px-5 pb-4 pt-6">
        <div className="flex items-center justify-between"><h1 className="text-xl font-semibold tracking-tight text-foreground">{title}</h1><button type="button" onClick={onRefresh} disabled={loading} className={`${MAIL_ACTION} px-2`} title="Refresh mailbox" aria-label="Refresh mailbox"><RefreshCw size={16} className={loading ? "animate-spin" : ""} /></button></div>
        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1"><Search size={15} className="pointer-events-none absolute left-3 top-3 text-muted-foreground" /><input aria-label="Search mail" placeholder="Search mail" value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} className={`${MAIL_INPUT} pl-9 pr-8`} />{searchQuery && <button type="button" aria-label="Clear search" onClick={() => setSearchQuery("")} className="absolute right-2 top-3 text-muted-foreground focus-visible:outline focus-visible:outline-primary"><X size={15} /></button>}</div>
          <button type="button" aria-label="Search filters" aria-expanded={showFilters} onClick={() => setShowFilters(!showFilters)} className={`${MAIL_ACTION} px-2 ${showFilters ? "text-primary" : ""}`}><SlidersHorizontal size={17} /></button>
        </div>
        {showFilters && <div className="space-y-3 rounded-md bg-accent p-3 text-xs text-foreground/85">
          <div className="flex flex-wrap gap-4"><label className="flex items-center gap-2"><input type="checkbox" className="accent-primary" checked={unreadOnly} onChange={(event) => setUnreadOnly(event.target.checked)} />Unread</label><label className="flex items-center gap-2"><input type="checkbox" className="accent-primary" checked={hasAttachment} onChange={(event) => setHasAttachment(event.target.checked)} />Attachments</label></div>
          <input aria-label="Filter by sender" placeholder="Sender email" value={sender} onChange={(event) => setSender(event.target.value)} className={MAIL_INPUT} />
          <button type="button" onClick={() => { setUnreadOnly(false); setHasAttachment(false); setSender(""); }} className="text-primary underline focus-visible:outline">Reset filters</button>
        </div>}
        <div className="flex min-h-8 flex-wrap items-center gap-2">
          <input type="checkbox" aria-label="Select visible conversations" className="h-4 w-4 shrink-0 accent-primary" checked={allSelected} onChange={() => onSelectAll(filteredThreads.map((thread) => thread.id))} disabled={!filteredThreads.length} />
          <span className="flex-1 text-xs tabular-nums text-muted-foreground">{selectedIds.length ? `${selectedIds.length} selected` : `${filteredThreads.length} conversation${filteredThreads.length === 1 ? "" : "s"}`}</span>
          {selectedIds.length > 0 && <div className="ml-auto flex">{actions.map(([action, Icon, label]) => <button type="button" key={action} title={label} aria-label={label} onClick={() => onBulkAction(action)} className={`${MAIL_ACTION} px-1.5`}><Icon size={15} /></button>)}</div>}
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {loading && !threads.length ? <div role="status" aria-label="Loading mailbox" className="space-y-7 p-5">{[0, 1, 2, 3].map((index) => <div key={index} className="animate-pulse space-y-3"><div className="h-3 w-2/3 rounded bg-accent" /><div className="h-3 w-4/5 rounded bg-accent" /><div className="h-3 w-full rounded bg-accent" /></div>)}</div>
          : !filteredThreads.length ? <div className="px-7 py-16 text-center"><Mail size={30} strokeWidth={1.2} className="mx-auto mb-5 text-muted-foreground" /><h2 className="text-[15px] font-medium text-foreground">{searchQuery || unreadOnly || hasAttachment || sender ? "No matching mail" : "No conversations"}</h2><p className="mx-auto mt-2 max-w-[26ch] text-sm leading-6 text-muted-foreground">{searchQuery || unreadOnly || hasAttachment || sender ? "Try a different search or reset your filters." : "There are no messages in this view."}</p>{onCompose && <button type="button" onClick={onCompose} className={`${MAIL_ACTION} mt-5 text-primary`}>Write a message</button>}</div>
          : filteredThreads.map((thread) => {
            const messages = thread.messages || [];
            const last = messages[messages.length - 1] || thread.last_message || {};
            const unread = messages.some((message) => !message.is_read) || thread.is_unread;
            const selected = selectedThreadId === thread.id;
            const attachments = messages.some((message) => message.attachments?.length) || thread.has_attachments;
            return <article key={thread.id} className={`group relative flex gap-3 border-b border-border px-4 py-5 transition-colors duration-200 ${selected ? "bg-primary/[0.07]" : "hover:bg-accent"}`}>
              {selected && <span className="absolute inset-y-0 left-0 w-0.5 bg-primary" />}
              <div className="flex shrink-0 flex-col items-center gap-3 pt-1"><input type="checkbox" aria-label={`Select ${thread.subject || "conversation"}`} className="h-4 w-4 accent-primary" checked={selectedIds.includes(thread.id)} onChange={() => onToggleSelect(thread.id)} /><button type="button" title={thread.is_starred ? "Unstar" : "Star"} aria-label={thread.is_starred ? "Unstar conversation" : "Star conversation"} onClick={() => onBulkAction("toggleStar", thread.id)} className="text-muted-foreground transition-colors hover:text-primary focus-visible:outline focus-visible:outline-primary"><Star size={14} className={thread.is_starred ? "fill-primary text-primary" : ""} /></button></div>
              <button type="button" onClick={() => onSelectThread(thread)} className="min-w-0 flex-1 rounded-sm text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary" aria-current={selected ? "true" : undefined}>
                <div className="flex items-center justify-between gap-3"><span className={`truncate text-sm ${unread ? "font-semibold text-foreground" : "font-medium text-foreground/85"}`}>{last.sender_name || last.sender_email || thread.participant_emails?.[0] || "Unknown sender"}</span><time className="shrink-0 text-[11px] tabular-nums text-muted-foreground">{timestamp(last.created_at || thread.updated_at)}</time></div>
                <p className={`mt-2 truncate text-sm ${unread ? "text-foreground" : "text-muted-foreground"}`}>{thread.subject || "(No subject)"}</p>
                <p className="mt-1 line-clamp-2 text-[13px] leading-5 text-muted-foreground">{last.body_html?.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim() || "No preview available"}</p>
                <div className="mt-3 flex items-center gap-2 text-[11px] text-muted-foreground">{unread && <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-label="Unread" />}<span>{mailCategory(thread.category)}</span>{messages.length > 1 && <span>· {messages.length} messages</span>}{attachments && <Paperclip size={12} className="ml-auto" aria-label="Has attachments" />}</div>
              </button>
            </article>;
          })}
      </div>
    </section>
  );
}
