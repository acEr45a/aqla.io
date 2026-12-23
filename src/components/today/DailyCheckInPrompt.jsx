import React, { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import { supabase } from "@/lib/supabase";
import { localDateKey } from "@/lib/dateKey";
import CheckInDialog from "@/components/today/CheckInDialog";

export default function DailyCheckInPrompt() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  // The dashboard owns its tour, invitation and manual check-in.
  const owner = ["/dashboard", "/today"].includes(pathname) ? null : user?.id;
  const [promptOwner, setPromptOwner] = useState(null);

  useEffect(() => {
    setPromptOwner(null);
    if (!owner) return;
    let active = true;
    async function check() {
      const today = localDateKey();
      const key = 'aqla-daily-check-in-prompt-' + today + '-' + owner;
      if (localStorage.getItem(key)) return;
      const { data, error } = await supabase.from("daily_check_ins").select("id, valid")
        .eq("created_by_id", owner).eq("date", today);
      if (!active || error || !data || data.some(row => row.valid !== false)) return;
      localStorage.setItem(key, "shown");
      setPromptOwner(owner);
    }
    // A failed optional prompt must never interrupt the dashboard.
    check().catch(() => {});
    return () => { active = false; };
  }, [owner]);

  return <CheckInDialog open={!!owner && promptOwner === owner}
    onOpenChange={() => setPromptOwner(null)}
    onSaved={() => window.dispatchEvent(new Event("aqla:check-in-saved"))} />;
}
