import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, BookOpen, Focus } from "lucide-react";
import AqlaLogo from "@/components/AqlaLogo";
import { useAuth } from "@/lib/AuthContext";
import { DEFAULT_STORY_SETUP, STORY_DURATIONS, validateStorySetup } from "../../shared/onboarding/handoff.js";
import "@/components/onboarding/StoryOnboarding.css";

export function FirstChapter() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [setup, setSetup] = useState(() => ({ ...DEFAULT_STORY_SETUP }));
  const update = patch => setSetup(current => ({ ...current, ...patch }));
  const continueToMind = event => {
    event.preventDefault();
    const validated = validateStorySetup(setup);
    if (validated && user?.id) navigate("/mind", { state: { storySetup: validated, storySetupFor: user.id } });
  };
  return <main className="story-onboarding-main story-onboarding-setup">
    <div className="story-onboarding-intro"><p className="story-onboarding-context">Your first chapter</p><h1>What are you making time for?</h1><p>Choose a little space for your work. You can change these choices in Your Mind before starting.</p><p className="story-onboarding-small">No assessment needed. Nothing starts automatically.</p></div>
    <form onSubmit={continueToMind} className="story-onboarding-form">
      <fieldset><legend>Session type</legend><div className="story-onboarding-types">{[["focus", "Focus", "Work on something that matters.", Focus], ["learning", "Learning", "Spend time understanding something new.", BookOpen]].map(([kind, title, description, Icon]) => <label key={kind} className={setup.kind === kind ? "is-selected" : ""}><input type="radio" name="session-type" value={kind} checked={setup.kind === kind} onChange={() => update({ kind })}/><Icon size={22} aria-hidden="true"/><span><strong>{title}</strong><small>{description}</small></span></label>)}</div></fieldset>
      <fieldset><legend>Time to set aside</legend><div className="story-onboarding-durations">{STORY_DURATIONS.map(durationMinutes => <label key={durationMinutes}><input type="radio" name="session-duration" value={durationMinutes} checked={setup.durationMinutes === durationMinutes} onChange={() => update({ durationMinutes })}/><span>{durationMinutes} min</span></label>)}</div></fieldset>
      <label className="story-onboarding-label" htmlFor="story-session-label">Session label <span>(optional)</span><input id="story-session-label" value={setup.label} onChange={event => update({ label: event.target.value })} maxLength={80} placeholder="What will you work on?" autoComplete="off"/><small>Up to 80 characters. Your choice stays private.</small></label>
      <p className="story-onboarding-availability">This step sets up a session without saving it. Your mind will check whether recording is available before you can start.</p>
      <div className="story-onboarding-actions"><button className="story-onboarding-primary" type="submit">Prepare my session <ArrowRight size={18} aria-hidden="true"/></button><Link to="/mind">Explore first</Link></div>
    </form>
  </main>;
}

export function StoryWelcome() {
  return <main className="story-onboarding-main story-onboarding-welcome"><div><p className="story-onboarding-context">Proud to be human.</p><h1>Start your story.</h1><p>A private record of what you focus on, learn and make time for.</p><div className="story-onboarding-actions"><Link className="story-onboarding-primary" to="/register?returnTo=%2Fstart">Get started <ArrowRight size={18} aria-hidden="true"/></Link><Link to="/login?returnTo=%2Fstart">Already a member? Sign in</Link></div><p className="story-onboarding-small">No test to pass. No brain score to chase.<br/>Begin with the time you choose to give.</p></div><div className="story-onboarding-record-line" aria-hidden="true"><span/><span/><span/><i/></div></main>;
}

export default function Start() {
  const { isAuthenticated, isLoadingAuth, authError, user } = useAuth();
  return <div className="story-onboarding"><header className="story-onboarding-header"><Link to="/" aria-label="AQLA home"><AqlaLogo/></Link>{isAuthenticated ? <Link to="/mind">Your Mind</Link> : <Link to="/login?returnTo=%2Fstart">Sign in</Link>}</header>
    {isLoadingAuth ? <main className="story-onboarding-main"><p role="status">Checking your account…</p></main> : authError ? <main className="story-onboarding-main"><h1>Your account could not be checked.</h1><p role="alert">Please sign in again to continue. No session has started.</p><Link className="story-onboarding-primary" to="/login?returnTo=%2Fstart">Sign in</Link></main> : isAuthenticated ? <FirstChapter key={user?.id}/> : <StoryWelcome/>}
    <footer className="story-onboarding-footer"><span>Your story is private. Community sharing is a separate choice.</span><Link to="/privacy">Privacy</Link></footer>
  </div>;
}
