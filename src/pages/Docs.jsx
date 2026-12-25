import React, { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import { ArrowRight } from "lucide-react";
import AqlaLogo from "@/components/AqlaLogo";
import WorkspacePage from "@/components/common/WorkspacePage";

const memberGuides = (isAuthenticated) => [
  {
    id: "how-it-works",
    title: "Record a session",
    steps: [
      "Open Your mind and choose Focus or Learning. Pick 25, 50 or 90 minutes. A label is optional. If recording is unavailable, the session controls stay disabled.",
      "Select Start session. Pause the timer if you step away. Paused time is excluded. Pause visual only stops the illustration.",
      "Choose Finish & save, even when the timer reaches zero. If the save status is uncertain, refresh your records before trying again.",
    ],
    links: [["Open Your mind", "/mind"]],
  },
  {
    id: "the-platform",
    title: "Read your Story",
    steps: [
      "Choose Today, 7 days or 30 days. Select a timeline entry to see where it appears on the illustration.",
      "Use Log recovery to record an action you chose, such as a break or a walk. The lights organize your records. They don’t measure brain activity or recovery.",
    ],
    links: [["View your Story", "/mind"]],
  },
  {
    id: "check-ins",
    title: "Track how you feel",
    steps: [
      "On Today, open Daily check-in. Rate clarity, energy, sleep quality and stress from 1 to 10. Review your answers before saving.",
      "Today shows the date of your latest check-in and how many days you checked in over the past week. Open Results to compare your self-ratings over time.",
    ],
    links: [["Open Today", isAuthenticated ? "/dashboard" : "/login?returnTo=%2Fdashboard"], ["View Results", "/progress"]],
  },
  {
    id: "practice",
    title: "Choose a practice mode",
    steps: [
      "Open AQLA Labs for six untimed practice steps. Choose Respond or Hold for each digit. Practice stays unsaved.",
      "Start a timed digit or arrow run while signed in. To keep the summary, choose Save to my Story and wait for confirmation. If the save fails, retry before closing.",
      "Practice tasks keep separate results and dates. The attention task there uses different timing from the demo.",
      "The optional questionnaire summarizes your own answers. Its results are separate from timed practice.",
    ],
    links: [["Open AQLA Labs", "/toolkit"], ["Saved practice", "/tests"], ["Questionnaire", "/assessment"]],
  },
  {
    id: "pulse",
    title: "The Pulse",
    steps: [
      import.meta.env.VITE_PULSE_ENABLED === "true"
        ? "When the map is available, it shows country totals and recent game completions from members who choose to share."
        : "You can explore the map while sharing is offline. No live activity is shown.",
      "Country sharing is off by default. One switch covers your presence and completed games you save. Your connection gives an approximate country, which a VPN can change.",
      "Shared game entries show the country and time. Names, scores and your personal timeline stay off the map and feed.",
    ],
    links: [isAuthenticated ? ["Explore the map", "/community"] : ["Sign in to see the map", "/login?returnTo=%2Fcommunity"]],
  },
];

const linkStyle = "inline-flex min-h-11 items-center gap-2 rounded-sm text-sm text-primary hover:underline focus-visible:outline-primary focus-visible:outline-offset-4";

export default function Docs() {
  const { isAuthenticated } = useAuth();
  const guides = memberGuides(isAuthenticated);
  const { hash, state } = useLocation();
  const showMethod = state?.showMethod === true;
  useEffect(() => {
    if (!hash && !showMethod) return;
    const section = document.getElementById(hash ? hash.slice(1) : "demo-guide");
    if (!section) return;
    const frame = requestAnimationFrame(() => {
      section.scrollIntoView({ block: "start" });
      section.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [hash, showMethod]);
  return (
    <div className="min-h-screen bg-background text-foreground [overflow-wrap:anywhere]">
      <nav aria-label="Site" className="mx-auto flex max-w-4xl items-center justify-between px-4 pt-5 sm:px-6">
        <Link to="/" aria-label="AQLA home" className="flex min-h-11 items-center"><AqlaLogo /></Link>
        <Link to={isAuthenticated ? "/dashboard" : "/login"} className={linkStyle}>
          {isAuthenticated ? "Dashboard" : "Sign in"} <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </nav>
      <main>
        <WorkspacePage eyebrow="AQLA guides" title="Getting started"
          description={isAuthenticated ? "Try the arrows or digits, record a session or review your Story." : "Try the arrows or digits without an account, or sign in to record a session and review your Story."}>
          <section id="experiment" tabIndex={-1} className="mb-8 scroll-mt-4 border-b border-border pb-6" aria-labelledby="experiment-title">
            <p className="text-sm font-medium text-primary">Arrow experiment · {isAuthenticated ? "No automatic save" : "Unsaved"}</p>
            <h2 id="experiment-title" className="mt-2 text-3xl font-light">When the arrows disagree, what changes for you?</h2>
            <div className="mt-5 grid items-center gap-5 md:grid-cols-[3fr_2fr]">
              <p className="max-w-md leading-relaxed text-muted-foreground">
                Use the left and right arrow keys or on-screen buttons to follow the middle arrow. In both examples, the answer is right. Will the other arrows change your speed, your accuracy or neither?
              </p>
              <figure className="grid justify-items-center gap-2">
                <div aria-hidden="true" className="whitespace-nowrap text-center text-3xl leading-relaxed text-foreground">
                  → → → → →<br />← ← → ← ←
                </div>
                <figcaption className="text-center text-sm text-muted-foreground">
                  <span aria-hidden="true">Matching above, conflicting below</span>
                  <span className="sr-only">Matching row, all five point right. Conflicting row, only the middle arrow points right.</span>
                </figcaption>
              </figure>
            </div>
            <Link to="/experiment" state={{ from: "/docs#experiment" }} className="mt-5 inline-flex min-h-11 items-center gap-3 rounded-full bg-primary px-5 font-medium text-primary-foreground hover:bg-primary/90 focus-visible:outline focus-visible:outline-offset-4 focus-visible:outline-ring">
              Try the arrow experiment <ArrowRight size={16} aria-hidden="true" />
            </Link>
            <details className="mt-4">
              <summary className="cursor-pointer py-3 font-medium hover:text-primary focus-visible:outline focus-visible:outline-offset-4 focus-visible:outline-ring">Arrow task method and limits</summary>
              <dl className="grid gap-x-6 gap-y-1 leading-relaxed text-muted-foreground sm:grid-cols-[9rem_1fr] sm:gap-y-4">
                <dt className="font-medium text-foreground">Timing</dt>
                <dd>After untimed practice, 24 shuffled trials take about 36 seconds. Each row allows 1,200 milliseconds for the first response, followed by a 300 millisecond gap. Stick with one input method throughout.</dd>
                <dt className="mt-3 font-medium text-foreground sm:mt-0">Comparison</dt>
                <dd>Each group has six left and six right targets. Compare correct, wrong and unanswered counts out of 12 alongside the median time for correct responses. Subtract the matching median from the conflicting median. A positive difference means correct responses were slower on conflicting rows in this run.</dd>
                <dt className="mt-3 font-medium text-foreground sm:mt-0">Small samples</dt>
                <dd>With fewer than six correct responses in either group, we show the counts and withhold the difference. This display rule is provisional and has no validated scientific meaning.</dd>
                <dt className="mt-3 font-medium text-foreground sm:mt-0">Limits</dt>
                <dd>This short <a className="text-primary underline" href="https://pmc.ncbi.nlm.nih.gov/articles/PMC6204061/">arrow flanker task</a> always includes neighboring arrows, so it cannot show how you would respond to a single arrow alone. Practice, earlier trials and <a className="text-primary underline" href="https://peerj.com/articles/9414/">device timing</a> can influence results. One run cannot diagnose an attention problem or establish a lasting trait.</dd>
                <dt className="mt-3 font-medium text-foreground sm:mt-0">Privacy</dt>
                <dd>{isAuthenticated
                  ? "Choose Save to my Story after the run and wait for confirmation. Only the summary goes into your private Story. Individual answers stay on this page."
                  : "Closing clears this guest run. Signing in later won’t add it to your Story."} Nothing from this experiment goes to The Pulse.</dd>
              </dl>
            </details>
          </section>
          <section id="demo-guide" tabIndex={-1} className="aqla-panel rounded-2xl p-5 sm:p-7" aria-labelledby="demo-title">
            <div className="grid items-center gap-5 md:grid-cols-[3fr_2fr] md:gap-x-10">
              <div>
                <p className="text-sm font-medium text-primary">{isAuthenticated ? "Digit demo · No automatic save" : "Guest demo · Unsaved"}</p>
                <h2 id="demo-title" className="mt-2 text-3xl font-light">Can you stop on 3?</h2>
                <p className="mt-3 max-w-md leading-relaxed text-muted-foreground">
                  Tap or press Space for each digit. When 3 appears, let it pass. After 36 digits, review every response.
                </p>
              </div>
              <ol aria-label="Example responses" className="grid w-full max-w-xs grid-cols-3 items-baseline justify-self-center text-center md:row-span-2">
                {[8, 3, 5].map(digit => (
                  <li key={digit} className={digit === 3 ? "text-primary" : "text-muted-foreground"}>
                    <span className="block text-5xl font-light tabular-nums md:text-7xl">{digit}</span>
                    <span className="mt-2 block text-sm">{digit === 3 ? "Hold" : "Press"}</span>
                  </li>
                ))}
              </ol>
              <Link to="/#attention" className="inline-flex min-h-11 items-center gap-3 justify-self-start rounded-full bg-primary px-5 font-medium text-primary-foreground hover:bg-primary/90 focus-visible:outline focus-visible:outline-offset-4 focus-visible:outline-ring">
                Explore the demo <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
            <details open={showMethod} className="mt-6 border-t border-border">
              <summary className="cursor-pointer pt-4 pb-2 font-medium hover:text-primary focus-visible:outline focus-visible:outline-offset-4 focus-visible:outline-ring">Method, source and limits</summary>
              <div className="mt-3 leading-relaxed text-muted-foreground">
                <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-[9rem_1fr] sm:gap-y-4">
                  <dt className="font-medium text-foreground">Timing</dt>
                  <dd>Each digit from 1 to 9 appears four times in shuffled order. The demo schedules 850 milliseconds per digit and a 200 millisecond gap. Only the first response while the digit is visible counts.</dd>
                  <dt className="mt-3 font-medium text-foreground sm:mt-0">Reading the counts</dt>
                  <dd>Pressing on a 3 is a false alarm. With only four 3s, one false alarm changes the rate by 25 percentage points. Skipping any of the other 32 digits counts as a miss.</dd>
                  <dt className="mt-3 font-medium text-foreground sm:mt-0">Limits</dt>
                  <dd>Strategy, practice and device delays can affect a run. These counts alone can’t establish an attention problem.</dd>
                  <dt className="mt-3 font-medium text-foreground sm:mt-0">Source</dt>
                  <dd>This adaptation of the Sustained Attention to Response Task uses different timing and fewer trials than the published procedure.
                    <div>
                      <a href="https://www.scienceofbehaviorchange.org/wp-content/uploads/2017/10/manly_etal_1999.pdf#page=3" target="_blank" rel="noopener noreferrer" className={linkStyle}>
                        Manly et al. (1999), section 2.2.1 (PDF)
                      </a>
                    </div>
                  </dd>
                </dl>
              </div>
            </details>
          </section>

          <section id="repeat-experiments" className="aqla-panel rounded-2xl p-5 sm:p-7" aria-labelledby="repeat-heading">
            <h2 id="repeat-heading" className="text-3xl font-light">Does the pattern repeat?</h2>
            <div className="mt-4 max-w-3xl space-y-4 leading-relaxed text-muted-foreground">
              <p>Before you repeat the task, decide what you expect to change. Use the same device and controls. Save each completed run you want to compare, including the ones that surprise you.</p>
              <p><strong className="text-foreground">Arrows.</strong> Compare the two medians alongside errors and missed responses. A smaller gap could mean you got slower on matching rows. Check both times before you draw a conclusion.</p>
              <p><strong className="text-foreground">Digits.</strong> Fewer presses on 3 can happen if you respond less often overall. Check how many other digits you missed, too.</p>
              <p>Story groups runs by task, version and controls. Mouse and touch share a category. Points represent attempts in order, even if weeks passed between them. A change could reflect practice or timing differences. These runs alone cannot tell you what caused it.</p>
              {isAuthenticated && <Link className={linkStyle} to="/mind#experiments">Compare saved runs <ArrowRight size={16} aria-hidden="true" /></Link>}
            </div>
          </section>

          <div className="mt-10 flex flex-wrap items-center justify-between gap-x-4">
            <h2 className="text-2xl font-light">Member guides</h2>
            <Link to="/start" className={linkStyle}>Get started <ArrowRight size={16} aria-hidden="true" /></Link>
          </div>
          {!isAuthenticated && <p className="mt-2 text-sm text-muted-foreground">Opening a member workspace requires sign-in. You can explore the examples here without an account.</p>}
          <div className="mt-4 divide-y divide-border border-y border-border">
            {guides.map(({ id, title, steps, links }, index) => (
              <section key={id} id={id} tabIndex={-1} className="grid gap-4 py-7 sm:grid-cols-[1fr_2fr] sm:gap-8">
                <h3 className="flex items-baseline gap-3 text-lg">
                  <span aria-hidden="true" className="text-xs tabular-nums text-primary">0{index + 1}</span>
                  {title}
                </h3>
                <div className="min-w-0">
                  {steps.map(step => <p key={step} className="mb-3 text-sm leading-relaxed text-muted-foreground">{step}</p>)}
                  <div className="flex flex-wrap gap-x-5">
                    {id === "how-it-works" && <Link to="/#your-story" className={linkStyle}>See the session preview <ArrowRight size={15} aria-hidden="true" /></Link>}
                    {id === "pulse" && <Link to="/#pulse" className={linkStyle}>Back to the globe <ArrowRight size={15} aria-hidden="true" /></Link>}
                    {links.map(([label, to]) => <Link key={to} to={to} className={linkStyle}>{label}<ArrowRight size={15} aria-hidden="true" /></Link>)}
                  </div>
                </div>
              </section>
            ))}
          </div>

          <section id="data-privacy" className="mt-9 space-y-3 text-sm leading-relaxed text-muted-foreground">
            <h2 className="text-2xl font-light text-foreground">Privacy and previews</h2>
            <p>Keep session labels general. Leave out prompts, code, URLs and personal details. Story entries stay separate from Pulse. Example timelines and Pulse previews use sample data.</p>
            <p id="chrome-extension">Web sessions start in Your mind when recording is available. The browser extension and MCP integration don’t record Story sessions here.</p>
          </section>
          <footer className="mt-7 flex flex-wrap gap-x-6 border-t border-border pt-4">
            <Link className={linkStyle} to="/">Home</Link>
            <Link className={linkStyle} to="/privacy">Privacy policy</Link>
            <Link className={linkStyle} to="/terms">Terms of use</Link>
          </footer>
        </WorkspacePage>
      </main>
    </div>
  );
}
