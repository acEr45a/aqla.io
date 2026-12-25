import React from "react";
import { Lock } from "lucide-react";

export default function ComingSoonCard({ game }) {
  const Icon = game.icon;
  return (
    <div className="relative w-[228px] shrink-0 aqla-panel rounded-2xl overflow-hidden">
      <div className={`relative grid min-h-28 w-full shrink-0 gap-2 overflow-hidden px-3 pt-2.5 pb-4 bg-gradient-to-br saturate-[.7] ${game.art}`}>
        <span className="absolute -left-5 -bottom-10 w-28 h-28 rounded-full border border-foreground/10" />
        <span className="relative justify-self-end flex flex-wrap justify-end items-center gap-1 rounded-full bg-background/70 px-2 py-1 text-xs text-muted-foreground backdrop-blur-sm">
          <Lock className="w-2.5 h-2.5" /> Soon
        </span>
        <Icon className={`relative size-10 justify-self-center self-center ${game.iconTone}`} strokeWidth={1.15} />
      </div>
      <div className="w-full px-4 py-3.5 [overflow-wrap:anywhere]">
        <p className="font-display text-base font-medium tracking-tight text-foreground">{game.name}</p>
        <p className="text-sm text-muted-foreground mt-0.5">{game.trains}</p>
        <p className="text-sm text-foreground/90 mt-2 leading-relaxed">{game.desc}</p>
        <p className="mt-3 text-xs text-muted-foreground">In development</p>
      </div>
    </div>
  );
}