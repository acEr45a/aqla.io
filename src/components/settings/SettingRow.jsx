import React from "react";

export default function SettingRow({ title, description, controlId, children }) {
  const Title = controlId ? 'label' : 'p';
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-4 border-b border-border/50 last:border-0">
      <div className="min-w-[8rem] flex-1">
        <Title htmlFor={controlId} className="block text-sm font-medium text-foreground leading-snug">{title}</Title>
        {description && (
          <p className="text-xs text-muted-foreground mt-1 leading-relaxed max-w-sm">{description}</p>
        )}
      </div>
      <div className="min-w-0 max-w-full [overflow-wrap:anywhere]">{children}</div>
    </div>
  );
}