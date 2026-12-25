import React, { useEffect, useId, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import GameCard from "./GameCard";
import ComingSoonCard from "./ComingSoonCard";

export default function GameRow({ category, games, stats, ratings, onPlay, upcoming = false }) {
  const rail = useRef(null);
  const id = useId();
  const [edges, setEdges] = useState({ left: false, right: false });

  useEffect(() => {
    const node = rail.current;
    if (!node) return;
    const measure = () => {
      const left = node.scrollLeft > 1;
      const right = node.scrollWidth - node.clientWidth - node.scrollLeft > 1;
      setEdges(old => old.left === left && old.right === right ? old : { left, right });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    node.addEventListener("scroll", measure, { passive: true });
    return () => {
      observer.disconnect();
      node.removeEventListener("scroll", measure);
    };
  }, [games.length]);

  function scroll(direction) {
    const node = rail.current;
    if (!node || node.children.length < 2) return;
    const step = node.children[1].offsetLeft - node.children[0].offsetLeft;
    const perPage = Math.max(1, Math.floor(node.clientWidth / step));
    node.scrollBy({
      left: direction * perPage * step,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  }

  function handleRailKey(event) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    scroll(event.key === "ArrowLeft" ? -1 : 1);
  }

  const overflowing = edges.left || edges.right;
  const keyboardRail = upcoming && overflowing;
  if (!games.length) return null;
  return (
    <section aria-labelledby={id} className="mt-6 border-t border-border/60 pt-5">
      <div className="flex items-center justify-between gap-2">
        <h2 id={id} className="min-w-0 text-lg font-medium text-foreground sm:text-xl">{category.name}</h2>
        {overflowing && (
          <div className="flex shrink-0 gap-1">
            {[-1, 1].map(direction => {
              const previous = direction < 0;
              const Icon = previous ? ChevronLeft : ChevronRight;
              const enabled = previous ? edges.left : edges.right;
              return (
                <button key={direction} type="button" aria-controls={id + "-games"}
                  aria-label={(previous ? "Previous games in " : "Next games in ") + category.name}
                  aria-disabled={!enabled} onClick={() => enabled && scroll(direction)}
                  className="grid h-11 w-11 place-items-center rounded-full border border-border text-foreground hover:bg-secondary aria-disabled:cursor-default aria-disabled:opacity-40">
                  <Icon aria-hidden="true" size={18} />
                </button>
              );
            })}
          </div>
        )}
      </div>
      <p className="mt-1 text-sm text-muted-foreground">{category.blurb}</p>
      <div ref={rail} id={id + "-games"} role="group" aria-labelledby={id}
        tabIndex={keyboardRail ? 0 : undefined}
        onKeyDown={keyboardRail ? handleRailKey : undefined}
        className="relative -mx-2 flex snap-x snap-proximity gap-4 overflow-x-auto overscroll-x-contain scroll-px-2 px-2 pb-3 pt-5 [scrollbar-width:thin] [scrollbar-color:var(--aqla-border)_transparent] [&>*]:snap-start [&>*]:max-w-[90%] rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2">
        {games.map(game => upcoming ? (
          <ComingSoonCard key={game.id} game={game} />
        ) : (
          <GameCard key={game.id} game={game} onPlay={onPlay}
            best={stats[game.id]?.best} plays={stats[game.id]?.plays || 0}
            rating={ratings?.[game.id]} />
        ))}
      </div>
    </section>
  );
}
