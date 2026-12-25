import React from "react";

export default function WorkspacePage({ eyebrow, title, description, children }) {
  return (
    <div className="mx-auto min-w-0 max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
      <header className="mb-8 border-b border-border/70 pb-6">
        <p className="flex items-center gap-2 text-xs uppercase tracking-[0.15em] text-muted-foreground">
          <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-primary" />
          {eyebrow}
        </p>
        <h1 className="mt-3 text-balance [overflow-wrap:anywhere] text-3xl font-light text-foreground md:text-4xl">{title}</h1>
        {description && <div className="mt-3 max-w-xl [overflow-wrap:anywhere] text-sm leading-relaxed text-muted-foreground">{description}</div>}
      </header>
      {children}
    </div>
  );
}
