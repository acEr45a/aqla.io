import React from "react";
import { useNavigate } from "react-router-dom";
import { Inbox, Send, Star, Archive, Trash2, AlertOctagon, Settings, Plus, ArrowLeft, PanelLeftClose, PanelLeftOpen, List } from "lucide-react";
import { MAIL_EMAIL, MAIL_CATEGORIES, MAIL_ACTION, MAIL_PRIMARY } from "@/lib/inboxMailConfig";

const FOLDERS = [
  { id: "inbox", label: "Inbox", icon: Inbox },
  { id: "starred", label: "Starred", icon: Star },
  { id: "sent", label: "Sent", icon: Send },
  { id: "archive", label: "Archive", icon: Archive },
  { id: "spam", label: "Spam", icon: AlertOctagon },
  { id: "trash", label: "Trash", icon: Trash2 },
];

export default function Sidebar({ activeFolder, setActiveFolder, activeCategory, setActiveCategory, setActiveTag, counts = {}, onCompose, onOpenSettings, collapsed, setCollapsed, isSuperAdmin, globalAuditMode, setGlobalAuditMode }) {
  const navigate = useNavigate();
  const labelClass = collapsed ? "sr-only" : "hidden lg:inline";
  const chooseFolder = (folder) => {
    setActiveFolder(folder);
    setActiveCategory(null);
    setActiveTag(null);
    setGlobalAuditMode(false);
  };
  return (
    <aside aria-label="Mailbox navigation" className={`flex w-14 shrink-0 flex-col border-r border-border bg-card ${collapsed ? "lg:w-16" : "lg:w-[13.875rem]"}`}>
      <div className="flex h-[4.5rem] items-center justify-center gap-1 px-2 lg:px-3">
        <button type="button" onClick={() => navigate("/today")} className={`${MAIL_ACTION} px-2`} aria-label="Back to AQLA" title="Back to AQLA"><ArrowLeft size={17} /></button>
        {!collapsed && <span className="hidden flex-1 whitespace-nowrap text-[15px] font-semibold tracking-tight lg:block">AQLA <span className="font-normal text-muted-foreground">/ mail</span></span>}
        <button type="button" onClick={() => setCollapsed(!collapsed)} className={`${MAIL_ACTION} hidden px-1 lg:inline-flex`} aria-label={collapsed ? "Expand navigation" : "Collapse navigation"}>{collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}</button>
      </div>
      <div className="px-2 pb-6 lg:px-4">
        <button type="button" onClick={onCompose} className={`${MAIL_PRIMARY} w-full px-2 lg:justify-start lg:px-3`} title="Compose"><Plus size={18} /><span className={labelClass}>Compose</span></button>
      </div>
      <nav aria-label="Mail folders" className="space-y-1 px-2 lg:px-3">
        {FOLDERS.map(({ id, label, icon: Icon }) => {
          const active = activeFolder === id && !globalAuditMode;
          return <button key={id} type="button" title={label} aria-current={active ? "page" : undefined} onClick={() => chooseFolder(id)} className={`${MAIL_ACTION} w-full px-2 lg:justify-start lg:px-3 ${active ? "bg-accent !text-primary" : ""}`}>
            <Icon size={17} strokeWidth={1.6} /><span className={`${labelClass} flex-1 text-left`}>{label}</span>
            {!collapsed && counts[id] > 0 && <span className="hidden text-xs tabular-nums text-muted-foreground lg:inline">{counts[id]}</span>}
          </button>;
        })}
      </nav>
      {!collapsed && <div className="mx-6 mt-8 hidden border-t border-border pt-5 lg:block">
        <label htmlFor="mail-category" className="mb-2 block text-xs text-muted-foreground">Category</label>
        <select id="mail-category" value={activeCategory || ""} onChange={(event) => { setActiveCategory(event.target.value || null); setGlobalAuditMode(false); }} className="w-full rounded-md bg-card py-2 text-sm text-foreground/85 focus:outline-none focus:ring-2 focus:ring-primary">
          <option value="">All mail</option>{MAIL_CATEGORIES.map((category) => <option key={category}>{category}</option>)}
        </select>
      </div>}
      <div className="mt-auto space-y-1 px-2 py-4 lg:px-3">
        {isSuperAdmin && <button type="button" onClick={() => setGlobalAuditMode(!globalAuditMode)} className={`${MAIL_ACTION} w-full px-2 lg:justify-start lg:px-3 ${globalAuditMode ? "bg-accent !text-primary" : ""}`} title="Message activity" aria-pressed={globalAuditMode}><List size={17} /><span className={labelClass}>Message activity</span></button>}
        <button type="button" onClick={onOpenSettings} className={`${MAIL_ACTION} w-full px-2 lg:justify-start lg:px-3`} title="Mail settings"><Settings size={17} /><span className={labelClass}>Settings</span></button>
        {!collapsed && <div className="hidden border-t border-border px-3 pt-4 lg:block"><p className="text-xs text-muted-foreground">{MAIL_EMAIL}</p><p className="mt-1 text-[11px] text-muted-foreground">Configured mailbox</p></div>}
      </div>
    </aside>
  );
}
