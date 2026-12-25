import { useAuth } from "@/lib/AuthContext";
import PageLoader from "@/components/common/PageLoader";
import React, { useEffect, useState } from "react";
import { Outlet, NavLink, useLocation } from "react-router-dom";

import ReassessmentPrompt from "@/components/ReassessmentPrompt";
import DailyCheckInPrompt from "@/components/today/DailyCheckInPrompt";
import RecommendationModal from "@/components/today/RecommendationModal";
import UserAccountBox from "@/components/UserAccountBox";
import MobileNav from "@/components/nav/MobileNav";
import AqlaLogo from "@/components/AqlaLogo";
import { Sun, Radar, ClipboardList, FlaskConical, TrendingUp, Gamepad2, Settings, ShieldCheck, ListChecks, Mail, ChevronDown, Globe2, History } from "lucide-react";
import { apiClient } from "@/api/apiClient";
import { getPublicSettings } from "@/lib/captcha";
import { getVisitMeta } from "@/lib/visitMeta";
import { localDateKey } from "@/lib/dateKey";
import PulseActivityReporter from "@/components/pulse/PulseActivityReporter";

const primaryNav = [
  { to: "/dashboard", label: "Today", icon: Sun },
  { to: "/mind", label: "Your mind", icon: Radar },
  { to: "/progress", label: "Results", icon: TrendingUp },
];

const tools = [
  { to: "/history", label: "History", icon: History },
  { to: "/tests", label: "Practice tasks", icon: ListChecks },
  { to: "/protocol", label: "Protocol", icon: ClipboardList },
  { to: "/community", label: "The Pulse", icon: Globe2 },
  { to: "/games", label: "Games", icon: Gamepad2 },
  { to: "/toolkit", label: "AQLA Labs", icon: FlaskConical },
];

function DesktopLinks({ items }) {
  return items.map(({ to, label, icon: Icon }) => (
    <NavLink key={to} to={to} className={({ isActive }) =>
      `flex min-h-11 items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-colors ${
        isActive ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground hover:bg-secondary/50"}`}>
      <Icon aria-hidden="true" className="w-4 h-4" strokeWidth={1.75} />
      {label}
    </NavLink>
  ));
}

export default function AppLayout() {
  const { user } = useAuth();
  const { pathname } = useLocation();

  useEffect(() => {
    apiClient.appLogs?.logUserInApp?.(pathname).catch(() => {});
    const meta = getVisitMeta();
    apiClient.entities.SiteVisit.create({
      path: pathname,
      date: localDateKey(),
      ...meta,
    }, false).catch(() => {});
  }, [pathname]);

  // Reset member UI on account changes without replaying guest sync or visit logging.
  return (
    <>
      <MemberShell key={user?.id} pathname={pathname} />
    </>
  );
}

function MemberShell({ pathname }) {
  const { user, isStaff } = useAuth();
  const role = user?.role;
  const [testMode, setTestMode] = useState(false);
  const allowPrompts = pathname !== "/mind" && pathname !== "/toolkit";
  useEffect(() => {
    let readIsCurrent = true;
    const onTestMode = (event) => {
      readIsCurrent = false;
      setTestMode(event.detail === true);
    };
    window.addEventListener("aqla:test-mode", onTestMode);
    getPublicSettings().then((s) => {
      if (readIsCurrent) setTestMode(s.test_mode === true);
    }).catch(() => {});
    return () => {
      readIsCurrent = false;
      window.removeEventListener("aqla:test-mode", onTestMode);
    };
  }, []);
  const extraNav = [];
  if (isStaff) {
    extraNav.push({ to: "/inbox", label: "Inbox", icon: Mail });
    extraNav.push({ to: "/admin", label: "Admin", icon: ShieldCheck });
  }
  const secondaryNav = [...tools, ...extraNav, { to: "/settings", label: "Settings", icon: Settings }];
  return (
    <div className="aqla-member min-h-screen bg-background aqla-glow">
      <a href="#member-content" className="sr-only focus:fixed focus:not-sr-only focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-3 focus:text-primary-foreground">
        Skip to main content
      </a>
      <PulseActivityReporter />
      {/* Member-only overlays */}
      {!isStaff && allowPrompts && <DailyCheckInPrompt />}
      {!isStaff && allowPrompts && <RecommendationModal />}
      <aside className="hidden md:flex fixed inset-y-0 left-0 w-56 flex-col overflow-y-auto border-r border-border/60 bg-sidebar/60 backdrop-blur-md z-40">
        <div className="px-6 py-7 [@media(max-height:500px)]:py-3 flex items-center gap-2.5">
          <AqlaLogo showWordmark={false} className="shrink-0 text-foreground" />
          <div className="min-w-0">
            <span className="font-display text-xl tracking-tight text-foreground">AQLA</span>
            <span className="block text-[11px] text-muted-foreground mt-0.5">Your cognitive story</span>
          </div>
        </div>
        <nav aria-label="Main" className="flex-1 min-h-28 overflow-y-auto px-3 space-y-1 py-2">
          <DesktopLinks items={primaryNav} />
          <details className="group" open={tools.some(item => item.to === pathname)}>
            <summary className="flex items-center justify-between cursor-pointer list-none px-3 py-3 text-sm text-muted-foreground hover:text-foreground">
              More <ChevronDown className="w-4 h-4 group-open:rotate-180" />
            </summary>
            <DesktopLinks items={tools} />
          </details>
          <DesktopLinks items={extraNav} />
        </nav>
        <UserAccountBox />
      </aside>

      <main id="member-content" tabIndex={-1} className="md:pl-56 pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-10">
        {testMode && isStaff && (
          <div className="bg-amber-500/15 border-b border-amber-500/30 px-4 py-2 text-center text-xs text-amber-300">
            Test Mode is ON for staff QA. Sign-in verification is unchanged.
          </div>
        )}
        {pathname === "/dashboard" && role && !isStaff && <ReassessmentPrompt />}
        <React.Suspense fallback={<PageLoader inline />}>
          <Outlet />
        </React.Suspense>
      </main>

      <MobileNav primary={primaryNav} secondary={secondaryNav} />
    </div>
  );
}
