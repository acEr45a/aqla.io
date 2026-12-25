import React, { useEffect, useState } from "react";
import { apiClient } from "@/api/apiClient";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ShieldCheck, UserRound, Stethoscope } from "lucide-react";

const ROLE_TONE = {
  admin: "bg-primary/10 text-primary",
  clinician: "bg-[#7B94FF]/10 text-[#7B94FF]",
  user: "bg-secondary text-muted-foreground",
};

const ROLE_ICON = {
  admin: ShieldCheck,
  clinician: Stethoscope,
  user: UserRound,
};

export default function AdminRolePanel() {
  const [state, setState] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState("");

  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    apiClient.functions.invoke("manageUserRoles", {}).then(({ data }) => {
      if (!Array.isArray(data?.users) || !data.currentUserId) throw new Error();
      if (active) setState(data);
    }).catch(() => {
      if (active) setError("Could not load member access.");
    });
    return () => { active = false; };
  }, [attempt]);

  const setRole = async (user, role) => {
    setBusyId(user.id);
    try {
      const { data } = await apiClient.functions.invoke("manageUserRoles", {
        action: "set_role", user_id: user.id, previousRole: user.role, role,
      });
      if (!Array.isArray(data?.users) || data.currentUserId !== state.currentUserId) throw new Error();
      setState(data);
    } catch {
      setError("Role change unconfirmed. Reload to check current access.");
    } finally {
      setBusyId(null);
    }
  };

  if (error) return (
    <div role="alert" className="aqla-panel rounded-2xl p-5 text-sm">
      {error}
      <button className="ml-3 underline" onClick={() => {
        setState(null);
        setError("");
        setAttempt(value => value + 1);
      }}>Reload roles</button>
    </div>
  );

  if (!state) return <div className="aqla-panel rounded-2xl p-5 text-sm text-muted-foreground">Loading roles…</div>;

  return (
    <section className="aqla-panel overflow-hidden rounded-2xl">
      <div className="p-5">
        <p className="font-display text-foreground">Access control</p>
        <p className="mt-1 text-xs text-muted-foreground">Assign members to standard, clinician, or admin access.</p>
      </div>
      <div className="divide-y divide-border/40 border-t border-border/60">
        {state.users.map((user) => {
          const Icon = ROLE_ICON[user.role] || UserRound;
          const isSelf = user.id === state.currentUserId;
          return (
            <div key={user.id} className="flex flex-wrap items-center gap-3 px-5 py-4">
              <div className={`rounded-lg p-2 ${ROLE_TONE[user.role] || ROLE_TONE.user}`}>
                <Icon className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm text-foreground">{user.name}{isSelf && <span className="ml-2 text-xs text-muted-foreground">(you)</span>}</p>
                <p className="truncate text-xs text-muted-foreground">{user.email}</p>
              </div>
              {!Object.hasOwn(ROLE_ICON, user.role) ? <span>{user.role === "super_admin" ? "Super admin" : "Restricted"}</span> : <Select
                value={user.role}
                disabled={isSelf || busyId !== null}
                onValueChange={(role) => setRole(user, role)}
              >
                <SelectTrigger aria-label={`Role for ${user.name}`} className="w-[150px] h-9 rounded-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="user">Member</SelectItem>
                  <SelectItem value="clinician">Clinician</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
                </SelectContent>
              </Select>}
            </div>
          );
        })}
      </div>
    </section>
  );
}