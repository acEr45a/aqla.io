import React from "react";
import { NavLink } from "react-router-dom";
import { Settings, ShieldCheck } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";

const iconClass = ({ isActive }) => `shrink-0 rounded-lg p-2.5 transition-colors ${
  isActive ? "bg-sidebar-primary text-sidebar-primary-foreground" : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
}`;

export default function UserAccountBox() {
  const { user, isStaff } = useAuth();

  return (
    <div data-tour="settings" className="mx-3 mb-4 flex items-center gap-2 rounded-xl border border-sidebar-border bg-sidebar-accent/60 p-3">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-sidebar-accent-foreground">
          {user?.full_name || "Account"}
        </p>
        <p className="mt-0.5 truncate text-xs text-sidebar-foreground">
          {user?.email || "Email unavailable"}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {isStaff && (
          <NavLink to="/admin" aria-label="Admin console" title="Admin console" className={iconClass}>
            <ShieldCheck className="h-4 w-4" strokeWidth={1.75} />
          </NavLink>
        )}
        <NavLink to="/settings" aria-label="Settings" className={iconClass}>
          <Settings className="h-4 w-4" strokeWidth={1.75} />
        </NavLink>
      </div>
    </div>
  );
}
