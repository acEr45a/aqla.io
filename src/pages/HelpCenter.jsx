import React, { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import { Radar, CalendarCheck, ArrowRight, MessageCircle, Flag, ChartNoAxesColumn, ChevronDown } from "lucide-react";
import WorkspacePage from "@/components/common/WorkspacePage";
import HelpAgentChat from "@/components/help/HelpAgentChat";
import IssueReportForm from "@/components/help/IssueReportForm";

const guides = [
  {
    id: "brain-map", icon: Radar, question: "What does the brain map show?",
    answer: "Select a region in Your mind to filter your timeline. The lights represent recorded activities and your selection. They don’t measure brain activity. The Baseline layer shows available assessment records separately.",
    path: "/mind", action: "Open Your mind",
  },
  {
    id: "daily-check-in", icon: CalendarCheck, question: "How do I record a check-in?",
    answer: "Open Today and choose Daily check-in. Rate your clarity, energy, sleep quality and stress as you experience them. If the button says Check-in complete, today’s entry is already saved.",
    path: "/dashboard", action: "Go to Today",
  },
  {
    id: "task-results", icon: ChartNoAxesColumn, question: "How should I read a task result?",
    answer: "Each result describes one attempt. Look at the units and the number of opportunities for each response. Practice and device timing can affect a result. Review self-ratings separately.",
    path: "/progress", action: "View results",
  },
];

function SupportPanel({ icon: Icon, title, hint, children }) {
  const [visited, setVisited] = useState(false);
  return (
    <details className="group border-t border-border/70" onToggle={e => { if (e.currentTarget.open) setVisited(true); }}>
      <summary className="flex cursor-pointer list-none items-center gap-3 py-5">
        <Icon className="size-5 shrink-0 text-primary" strokeWidth={1.6} />
        <span className="flex-1">{title}<span className="mt-1 block text-sm text-muted-foreground">{hint}</span></span>
        <ChevronDown className="size-4 shrink-0 group-open:rotate-180" />
      </summary>
      {visited && <div className="pb-5">{children}</div>}
    </details>
  );
}

export default function HelpCenter() {
  const { hash } = useLocation();
  const { user } = useAuth();
  return (
    <WorkspacePage eyebrow="Support" title="Help Center" description="Find a guide, ask the assistant or send an issue to the AQLA team.">
      <h2 className="mb-4 text-xl">Using AQLA</h2>
      <div className="aqla-panel divide-y divide-border/70 rounded-2xl px-4 sm:px-6">
        {guides.map(({ id, icon: Icon, question, answer, path, action }) => (
          <details id={id} key={id} open={hash === '#' + id} className="group scroll-mt-6">
            <summary className="flex cursor-pointer list-none items-center gap-3 py-5">
              <Icon className="size-5 shrink-0 text-muted-foreground group-open:text-primary" strokeWidth={1.6} />
              <span className="flex-1">{question}</span>
              <ChevronDown className="size-4 shrink-0 group-open:rotate-180" />
            </summary>
            <div className="max-w-2xl pb-4 text-sm leading-relaxed sm:pl-8">
              <p className="text-muted-foreground">{answer}</p>
              <Link to={path} className="mt-2 inline-flex min-h-11 items-center gap-2 text-primary hover:underline">{action}<ArrowRight size={16} /></Link>
            </div>
          </details>
        ))}
      </div>
      <h2 className="mb-4 mt-10 text-xl">Get support</h2>
      <SupportPanel key={'chat-' + user?.id} title="Ask the assistant" hint="Open an AI conversation about AQLA features." icon={MessageCircle}>
        <HelpAgentChat />
      </SupportPanel>
      <SupportPanel key={'issue-' + user?.id} title="Report an issue" hint="Tell the team what happened. Leave out passwords and private details." icon={Flag}>
        <IssueReportForm owner={user?.id} />
      </SupportPanel>
    </WorkspacePage>
  );
}
