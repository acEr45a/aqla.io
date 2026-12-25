import React from "react";
import WorkspacePage from "@/components/common/WorkspacePage";
import { PROTOCOL_FAMILIES } from "@/lib/protocols";

const topics = {
  SPARK: "Attention and focused work",
  FLOW: "Calm and concentration",
  DRIVE: "Long periods of mental effort",
  LEARN: "Memory and study routines",
  RESET: "Sleep and recovery routines",
  DIGITAL: "Screen habits and interruptions",
};

export default function Protocols() {
  return (
    <WorkspacePage eyebrow="Protocol library" title="Protocol families"
      description="Compare the focus of each family. Browsing leaves your current plan unchanged.">
      <ul className="aqla-panel divide-y divide-border rounded-2xl">
        {PROTOCOL_FAMILIES.map(family => (
          <li key={family.key} className="grid gap-2 px-5 py-5 sm:grid-cols-[10rem_1fr] sm:items-center sm:px-7">
            <h2 className="flex items-center gap-3 font-medium tracking-wide">
              <span aria-hidden="true" className="size-2 rounded-full" style={{ background: family.color }} />
              {family.name}
            </h2>
            <p className="pl-5 text-sm leading-relaxed text-muted-foreground sm:pl-0">
              {topics[family.key] || family.purpose}
            </p>
          </li>
        ))}
      </ul>
    </WorkspacePage>
  );
}
