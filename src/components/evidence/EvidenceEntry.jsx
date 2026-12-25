import React, { useId } from "react";
import { ChevronDown } from "lucide-react";
import EvidencePassport, { GradeBadge } from "@/components/science/EvidencePassport";

export default function EvidenceEntry({ item, open, onToggle }) {
  const panelId = useId();
  return (
    <article>
      <h3>
        <button type="button" onClick={onToggle} aria-expanded={open} aria-controls={panelId}
          className="flex min-h-11 w-full items-center gap-3 rounded-xl p-4 text-left tracking-normal focus-visible:outline-primary sm:p-5">
          <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2">
            <span className="min-w-0 flex-auto basis-48 font-medium text-foreground">
              {item.name || "Unnamed record"}
            </span>
            <GradeBadge grade={item.evidence_grade} />
          </span>
          <ChevronDown aria-hidden="true" className={`h-4 w-4 shrink-0 text-muted-foreground ${open ? "rotate-180" : ""}`} />
        </button>
      </h3>
      <div id={panelId} hidden={!open} className="px-4 pb-5 sm:px-5">
        {open && <EvidencePassport ingredient={item} />}
      </div>
    </article>
  );
}
