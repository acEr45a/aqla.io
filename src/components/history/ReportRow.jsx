import React, { useState } from "react";
import { FileDown, Loader2 } from "lucide-react";

const KIND_LABELS = { daily: "Daily plan", weekly: "Weekly report", end_of_plan: "Cycle report", plan: "Plan report" };
const KIND_COLORS = { daily: "#C9F24E", weekly: "#5FD4E8", end_of_plan: "#7B94FF", plan: "#B89CF6" };

export default function ReportRow({ kind, title, date, subtitle, onDownload, disabled, disabledReason }) {
  const [loading, setLoading] = useState(false);
  const handleClick = async () => {
    setLoading(true);
    try {
      await onDownload();
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 sm:flex sm:gap-4 bg-card/60 px-4 md:px-5 py-4">
      <span className="justify-self-start text-xs font-medium px-2.5 py-1 rounded-full border shrink-0"
        style={{ color: KIND_COLORS[kind], borderColor: `${KIND_COLORS[kind]}40`, background: `${KIND_COLORS[kind]}10` }}>
        {KIND_LABELS[kind] || kind}
      </span>
      <div className="col-span-2 row-start-2 flex-1 min-w-0 [overflow-wrap:anywhere]">
        <p className="text-sm text-foreground">{title}</p>
        <p className="text-xs text-muted-foreground mt-0.5">{subtitle || date}</p>
        {disabled && disabledReason && (
          <p className="mt-1 text-[11px] text-[#F2C04E]">⚠️ {disabledReason}</p>
        )}
      </div>
      <button aria-label={`Download PDF for ${title}`} aria-busy={loading} onClick={handleClick} disabled={loading || disabled}
        className="col-start-2 row-start-1 inline-flex min-h-11 items-center gap-1.5 px-3.5 py-2 rounded-full border border-border hover:border-foreground/30 transition-colors text-xs text-foreground disabled:opacity-50 shrink-0">
        {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileDown className="w-3.5 h-3.5" />}
        PDF
      </button>
    </div>
  );
}