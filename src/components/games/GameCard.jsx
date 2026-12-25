import React from "react";
import { Play, Star } from "lucide-react";

export default function GameCard({ game, best, plays, rating, onPlay }) {
  const Icon = game.icon;
  return (
    <button type="button" onClick={() => onPlay(game)}
      className="group relative flex flex-col w-[228px] hover:border-primary/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2 motion-safe:transition-transform motion-safe:hover:-translate-y-1 shrink-0 text-left aqla-panel rounded-2xl overflow-hidden">
      <div className={`relative grid min-h-28 w-full shrink-0 gap-2 overflow-hidden px-3 pt-2.5 pb-4 bg-gradient-to-br saturate-[.7] ${game.art}`}>
        <span className="absolute -left-5 -bottom-10 w-28 h-28 rounded-full border border-foreground/10" />
        <span className="absolute left-8 -bottom-16 w-32 h-32 rounded-full border border-foreground/5" />
        <span className="relative justify-self-end flex flex-wrap justify-end items-center gap-1.5">
          {game.specialty && (
            <span className="rounded-full bg-primary/80 px-2 py-1 text-xs font-medium uppercase tracking-wide text-primary-foreground backdrop-blur-sm">Specialty</span>
          )}
          <span className="rounded-full bg-background/60 px-2 py-1 text-xs text-foreground tabular-nums backdrop-blur-sm">{game.minutes}</span>
        </span>
        <Icon className={`relative size-10 justify-self-center self-center ${game.iconTone}`} strokeWidth={1.15} />
        <span className="absolute inset-0 hidden group-hover:flex group-focus-visible:flex items-center justify-center bg-background/55">
          <Play className="w-7 h-7 text-foreground" strokeWidth={1.5} />
        </span>
      </div>
      <div className="w-full px-4 py-3.5 [overflow-wrap:anywhere]">
        <p className="font-display text-base font-medium tracking-tight text-foreground">{game.name}</p>
        <p className="text-sm text-muted-foreground mt-0.5">{game.trains}</p>
        <p className="text-sm text-foreground/90 mt-2 leading-relaxed">{game.desc}</p>
        <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground tabular-nums">
          <span>{best != null ? `Best ${best}` : "Not played"}</span>
          {plays > 0 && <span className="text-border">·</span>}
          {plays > 0 && <span>{plays} {plays === 1 ? "session" : "sessions"}</span>}
        </div>
        {rating && rating.count > 0 && (
          <div className="mt-1.5 flex items-center gap-1 text-xs text-muted-foreground tabular-nums">
            <Star className="w-3 h-3 fill-primary text-primary" strokeWidth={1.5} />
            <span className="text-foreground">{rating.avg.toFixed(1)}</span>
            <span>· {rating.count} {rating.count === 1 ? "rating" : "ratings"}</span>
          </div>
        )}
      </div>
    </button>
  );
}