import React from "react";

export default function SettingsSection({ title, hint, children }) {
  return (
    <section className="aqla-panel rounded-2xl px-5 pt-5 pb-2 mt-6">
      <h2 className="font-display text-lg text-foreground">{title}</h2>
      {hint && <p className="text-sm text-muted-foreground mt-1.5 leading-relaxed">{hint}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}