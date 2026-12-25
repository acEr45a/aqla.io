import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import { ArrowUpRight, MoveRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import StoryExamples from "@/components/landing/StoryExamples";
import AqlaLogo from "@/components/AqlaLogo";
import PulseTeaser from "@/components/landing/PulseTeaser";
import CognitiveLandingNarrative from "@/components/landing/CognitiveLandingNarrative";
import { LocoScrollProvider, useLocoScroll } from "@/lib/LocoScrollProvider";
import { useMedia } from "@/components/story/useMedia";
import AttentionDemo from "@/pages/AttentionDemo";
import "@/components/landing/CognitiveLanding.css";
import "@/components/landing/CognitiveLandingFont.css";
import "@/components/landing/JudgeFlow.css";

// Static geometry. The browser moves the highlights on the scroll timeline.
const thread = (
  <svg className="cog-thread" viewBox="0 0 1000 3000" preserveAspectRatio="none" aria-hidden="true">
    {Array.from({ length: 11 }, (_, i) => {
      const shift = (i - 5) * 19;
      return <path key={i} opacity={i === 5 ? .65 : .13} strokeWidth={i === 5 ? 1.5 : .8}
        className={i === 5 ? "flow-current" : undefined} pathLength="1"
        d={`M690 0 C${820+shift} 200 ${1100-shift} 385 882 534 S${85+shift} 598 118 967 S${1120-shift} 1410 875 1760 S${35+shift} 1950 200 2330 S${900-shift} 2500 505 3000`}/>
    })}
  </svg>
);
const finale = (
  <svg className="cog-finale" aria-hidden="true" viewBox="0 0 1400 680" preserveAspectRatio="none">
    {Array.from({ length: 37 }, (_, i) => {
      const offset = i - 18;
      return <path key={i} d={`M-20 ${340+offset*7} C240 ${300+offset*21} 360 ${312-offset*36} 700 340 S1110 ${348+offset*34} 1420 ${340-offset*8}`}
        pathLength="1" className={i % 9 === 0 ? "flow-current" : undefined}
        strokeWidth={i % 9 === 0 ? 1.35 : .85} opacity={i % 9 === 0 ? .86 : .28}/>;
    })}
  </svg>
);
const orbit = (
  <svg className="cog-orbits" viewBox="-365 -215 730 430" aria-hidden="true">
    <g>
      {Array.from({length: 22}, (_, i) => (
        <ellipse key={i} rx={150 + i * 9} ry={129 + i * 2} transform={`rotate(${i * 2.1 - 25})`}
          opacity={i % 6 === 0 ? .88 : .38} className={i % 6 === 0 ? "flow-rim" : undefined} pathLength="1"/>
      ))}
    </g>
  </svg>
);

const LOCO_OPTIONS = { lenisOptions: { smoothWheel: true, syncTouch: false, lerp: 0.105 } };
function LandingContent({ native, reducedMotion }) {
  const { isAuthenticated } = useAuth();
  const [paused, setPaused] = useState(false);
  const [demoOpen, showDemo] = useState(false);
  const opener = useRef(null);
  const { instance, ready } = useLocoScroll();
  const { hash, key } = useLocation();
  const handledNavigation = useRef(null);
  function openDemo(event) {
    opener.current = event.currentTarget;
    showDemo(true);
  }

  useLayoutEffect(() => {
    if (!demoOpen) {
      opener.current?.focus({ preventScroll: true });
      opener.current = null;
      return;
    }
    const scroll = instance.current?.lenisInstance;
    scroll?.stop();
    return () => scroll?.start();
  }, [demoOpen, instance, ready]);

  useEffect(() => {
    // Switching between native and smooth scrolling must not replay a previous jump.
    if ((!native && !ready) || handledNavigation.current === key) return;
    if (!["#attention", "#your-story", "#make-space", "#pulse", "#home"].includes(hash)) {
      handledNavigation.current = null;
      return;
    }
    const target = document.getElementById(hash === "#make-space" ? "your-story" : hash.slice(1));
    const frame = requestAnimationFrame(() => {
      if (!target) return;
      handledNavigation.current = key;
      target.focus({ preventScroll: true });
      if (instance.current?.lenisInstance) instance.current.lenisInstance.scrollTo(target, { immediate: true });
      else target?.scrollIntoView({ behavior: "instant" });
    });
    return () => cancelAnimationFrame(frame);
  }, [hash, instance, key, native, ready]);

  return (
    <>
      <main className="cognitive-landing" data-motion={paused || reducedMotion || demoOpen ? "still" : "active"}>
        <header className="cog-nav" id="home" tabIndex={-1}>
          <Link to="/" aria-label="AQLA home"><AqlaLogo className="max-[360px]:[&>span]:hidden"/></Link>
          <nav aria-label="Main navigation">
            <a href="#attention">Digit demo</a>
            <a href="#your-story">Your story</a>
            <Link to="/docs">Guide</Link>
            {isAuthenticated ? <Link to="/dashboard">Dashboard</Link> : <Link to="/login">Sign in</Link>}
            <Button asChild className="cog-button cog-button-small"><Link to="/start">Get started</Link></Button>
          </nav>
        </header>
        <CognitiveLandingNarrative native={native} reducedMotion={reducedMotion} onDemo={openDemo} demoOpen={demoOpen} paused={paused} onPauseChange={setPaused}/>
        <div className="cog-flow">
          {thread}
        <section className="cog-task cog-chapter" tabIndex={-1} id="attention" aria-labelledby="attention-title">
          <div>
            <p className="cog-kicker">AQLA Labs · Attention</p>
            <h2 id="attention-title">Can you stop<br/>on <em>3?</em></h2>
            <p>Tap or press Space for each digit. When 3 appears, let it pass. After 36 digits, check every response.</p>
            <p className="cog-caption">One run can’t establish an attention problem.</p>
            <div className="cog-task-actions">
              <Button className="cog-button" onClick={openDemo} aria-haspopup="dialog">Digit demo <ArrowUpRight size={18}/></Button>
              <Link to="/docs" state={{ showMethod: true }} className="cog-text-link">Method & limits <MoveRight size={16}/></Link>
            </div>
            <Link to="/experiment" state={{ from: "/#attention" }} className="cog-text-link">Arrow experiment <MoveRight size={16} aria-hidden="true" /></Link>
          </div>
          <div className="cog-task-sample">
            <div className="cog-digits" role="group" aria-label="Example responses">
              <span>8<small>Press</small></span>
              <span>3<small>Hold</small></span>
              <span>5<small>Press</small></span>
              {orbit}
              <svg className="cog-response-path" viewBox="0 0 520 56" preserveAspectRatio="none" aria-hidden="true">
                <path pathLength="1" d="M0 44 H31 C61 44 57 10 80 10 S99 44 129 44 H391 C421 44 417 10 440 10 S459 44 489 44 H520"/>
                <circle cx="80" cy="10" r="4"/><circle cx="260" cy="44" r="4"/><circle cx="440" cy="10" r="4"/>
              </svg>
            </div>
            <p>{isAuthenticated ? "About 38 seconds · No automatic save" : "About 38 seconds · No account · Unsaved"}</p>
          </div>
        </section>
        <StoryExamples/>
        <div className="cog-pulse-chapter" id="pulse" tabIndex={-1}><PulseTeaser isAuthenticated={isAuthenticated}/></div>
        <section className="cog-closing cog-chapter" aria-labelledby="closing-title">
          {finale}
          <h2 id="closing-title">When did you<br/><em>take a break?</em></h2>
          <p>Your private Story shows the breaks you log alongside your focus sessions.</p>
          <div className="cog-end-actions">
            <Button asChild className="cog-button"><Link to="/start">Get started <ArrowUpRight size={18}/></Link></Button>
            <button className="cog-text-link" onClick={openDemo} aria-haspopup="dialog">Digit demo <MoveRight size={17}/></button>
          </div>
        </section>
        </div>
        <footer className="cog-footer">
          <a href="#home" aria-label="Back to top"><AqlaLogo/></a><span>© {new Date().getFullYear()} AQLA</span>
          <nav aria-label="More information"><Link to="/docs">Guide</Link><Link to="/privacy">Privacy</Link><Link to="/terms">Terms</Link></nav>
        </footer>
      </main>
      {demoOpen && <AttentionDemo onClose={() => showDemo(false)}/>}
    </>
  );
}

export default function Landing() {
  const reducedMotion = useMedia("(prefers-reduced-motion: reduce)");
  const native = useMedia("(max-width: 900px), (max-height: 639px), (max-aspect-ratio: 6/5), (pointer: coarse)") || reducedMotion;
  return (
    <LocoScrollProvider enabled={!native} options={LOCO_OPTIONS}>
      <LandingContent native={native} reducedMotion={reducedMotion}/>
    </LocoScrollProvider>
  );
}
