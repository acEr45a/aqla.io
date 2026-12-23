import React, { useState } from "react";
import { Link } from "react-router-dom";
import { ExternalLink, Maximize2, Minimize2 } from "lucide-react";
import InboxPage from "@/pages/InboxPage";
import { MAIL_EMAIL, MAIL_ACTION } from "@/lib/inboxMailConfig";

export default function AdminInboxEmbed() {
  const [expanded, setExpanded] = useState(false);
  return <section aria-label="Admin mail" className="min-w-0 space-y-4">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="text-xl font-semibold tracking-tight text-foreground">Mail</h2><p className="mt-1 text-sm text-muted-foreground">{MAIL_EMAIL}</p></div>
      <div className="flex flex-wrap gap-1"><button type="button" onClick={() => setExpanded(!expanded)} aria-expanded={expanded} className={MAIL_ACTION}>{expanded ? <Minimize2 size={15} /> : <Maximize2 size={15} />}<span>{expanded ? "Compact view" : "Expand"}</span></button><Link to="/inbox" className={MAIL_ACTION}><ExternalLink size={15} />Open mailbox</Link></div>
    </header>
    <div className={`min-w-0 overflow-hidden rounded-xl border border-border bg-background ${expanded ? "h-[85dvh]" : "h-[min(44rem,80dvh)] min-h-[28rem]"}`}><InboxPage embedded /></div>
  </section>;
}
