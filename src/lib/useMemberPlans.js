import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { checkInWindow, validCheckIns } from "./checkInSummary.js";

export default function useMemberPlans(owner) {
  const [snapshot, setSnapshot] = useState(null);
  const [revision, setRevision] = useState(0);
  const reload = useCallback(() => setRevision(value => value + 1), []);
  const { start, end } = checkInWindow(7);

  useEffect(() => {
    let cancelled = false;
    const owned = table => supabase.from(table).select("*").eq("created_by_id", owner);
    async function read() {
      const [plans, ratings] = await Promise.all([
        owned("protocols").order("created_at", { ascending: false }),
        owned("daily_check_ins").gte("date", start).lte("date", end),
      ]);
      if (plans.error || ratings.error) throw new Error("Could not load records");
      const mine = row => row.created_by_id === owner;
      const protocols = plans.data.filter(mine);
      const checkIns = validCheckIns(ratings.data.filter(mine), 7);
      if (!cancelled) setSnapshot({ protocols, checkIns });
    }
    read().catch(() => { if (!cancelled) setSnapshot({ failed: true }); });
    return () => { cancelled = true; };
  }, [owner, start, end, revision]);

  return { ...snapshot, reload, start, end, loading: !snapshot };
}
