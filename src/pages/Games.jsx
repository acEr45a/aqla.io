import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import WorkspacePage from "@/components/common/WorkspacePage";
import { apiClient } from "@/api/apiClient";
import { CATEGORIES, GAMES, gamesIn, UPCOMING_GAMES } from "@/lib/gamesCatalog";
import GameRow from "@/components/games/GameRow";
import GamePlayer from "@/components/games/GamePlayer";

export default function Games() {
  const [rows, setRows] = useState([]);
  const [ratings, setRatings] = useState([]);
  const [active, setActive] = useState(null);

  const load = useCallback(async () => {
    const [sessions, gameRatings] = await Promise.all([
      apiClient.entities.GameSession.list("-created_date", 300),
      apiClient.entities.GameRating.list("-created_date", 500),
    ]);
    setRows(sessions);
    setRatings(gameRatings);
  }, []);
  useEffect(() => { load(); }, [load]);

  // per-game-type: best score + number of sessions
  const stats = useMemo(() => {
    const s = {};
    rows.forEach((r) => {
      const key = r.game_id;
      const e = s[key] || { best: null, plays: 0 };
      e.plays += 1;
      const v = Math.round(r.score);
      e.best = e.best == null ? v : Math.max(e.best, v);
      s[key] = e;
    });
    return s;
  }, [rows]);

  // per-game: average star rating + count
  const ratingByGame = useMemo(() => {
    const r = {};
    ratings.forEach((item) => {
      const e = r[item.game_id] || { avg: 0, count: 0, sum: 0 };
      e.sum += item.stars || 0;
      e.count += 1;
      e.avg = e.sum / e.count;
      r[item.game_id] = e;
    });
    return r;
  }, [ratings]);

  const untrained = GAMES.filter((g) => !stats[g.id]);

  if (active) {
    return <GamePlayer game={active} best={stats[active.id]?.best}
      onClose={() => setActive(null)} onRecorded={load} />;
  }

  return (
    <WorkspacePage eyebrow="Practice" title="Games"
      description="Choose a game to practice a specific task. Scores describe how you played that game. They don’t measure changes in everyday ability.">
      <Link to="/tests" className="inline-flex min-h-11 items-center text-sm text-primary underline underline-offset-4">
        Explore practice tasks →
      </Link>

      {untrained.length > 0 && (
        <GameRow category={{ name: "Explore games", blurb: "Pick a game or browse by category below." }}
          games={untrained} stats={stats} ratings={ratingByGame} onPlay={setActive} />
      )}

      {CATEGORIES.map((c) => (
        <GameRow key={c.key} category={c} games={gamesIn(c.key)} stats={stats} ratings={ratingByGame} onPlay={setActive} />
      ))}

      <GameRow upcoming category={{ name: "In development", blurb: "These games aren’t available to play yet." }}
        games={UPCOMING_GAMES} />
    </WorkspacePage>
  );
}