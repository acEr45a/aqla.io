import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import * as AlertDialog from "@radix-ui/react-alert-dialog";
import {
  BookOpen,
  Focus,
  Pause,
  Play,
  RotateCcw,
  Leaf,
  Sun,
  Coffee,
  Droplet,
  Footprints,
  Smartphone,
  RefreshCw,
  X,
} from "lucide-react";
import BrainScene from "@/components/story/BrainScene";
import ExperimentHistory from "@/components/story/ExperimentHistory";
import useStoryWorkspace from "@/components/story/useStoryWorkspace";
import useStorySetupHandoff from "@/components/onboarding/useStorySetupHandoff";
import { useMedia } from "@/components/story/useMedia";
import { STORY_REGIONS, getSessionTiming, buildStorySummary, formatActiveTime } from "../../shared/story/model.js";
import "@/components/landing/CognitiveLanding.css";
import "@/components/story/YourMind.css";
const EMPTY_EVENTS = [];
const RECOVERY = [
  { key: "break", label: "Break", icon: Coffee },
  { key: "daylight", label: "Daylight", icon: Sun },
  { key: "movement", label: "Movement", icon: Footprints },
  { key: "water", label: "Water", icon: Droplet },
  { key: "screen_free", label: "Screen-free", icon: Smartphone },
];
const SOURCE = {
  web_session: "Recorded web session",
  self_report: "Self-reported recovery",
  questionnaire: "Questionnaire",
  recorded_baseline: "Recorded baseline",
};
function eventTime(value) {
  return new Date(value).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
function SessionClock({ session, serverNow, locked, mutate, discardTrigger, confirm }) {
  // Measure elapsed time from the latest server sample. Keep the controls
  // mounted on refresh so keyboard focus stays on the same action.
  const [tick, setTick] = useState({ at: serverNow, elapsedMs: 0 });
  const elapsedMs = tick.at === serverNow ? tick.elapsedMs : 0;
  const timing = getSessionTiming(session, Date.parse(serverNow) + elapsedMs);
  const ready = timing.status === "ready_to_finish";
  const paused = timing.status === "paused";
  useEffect(() => {
    if (paused || ready) return;
    const receivedAt = performance.now();
    const tick = () => setTick({ at: serverNow, elapsedMs: performance.now() - receivedAt });
    const interval = window.setInterval(tick, 1000);
    return () => window.clearInterval(interval);
  }, [serverNow, paused, ready]);
  const remaining = Math.max(0, Math.ceil(timing.remainingSeconds));
  const mins = Math.floor(remaining / 60),
    secs = remaining % 60;
  return (
    <>
      <div className="mind-clock" role="timer" aria-label={`${mins} minutes ${secs} seconds remaining`}>
        {String(mins).padStart(2, "0")}
        <span>:</span>
        {String(secs).padStart(2, "0")}
        <small>
          {ready
            ? "Time reached. Finish to save this session."
            : paused
              ? "Paused time is excluded"
              : "Your session is running"}
        </small>
      </div>
      <div className="mind-session-actions">
        {!ready && (
          <button
            className="mind-secondary"
            disabled={locked}
            onClick={() => mutate(paused ? "resumeSession" : "pauseSession", { sessionId: session.id })}
          >
            {paused ? <Play size={16} /> : <Pause size={16} />} {paused ? "Resume" : "Pause"}
          </button>
        )}
        <button
          className="cog-button"
          disabled={locked}
          onClick={() => mutate("finishSession", { sessionId: session.id })}
        >
          Finish &amp; save
        </button>
        <button
          ref={discardTrigger}
          className="mind-quiet-button"
          disabled={locked}
          onClick={() => confirm(session.id)}
        >
          Discard
        </button>
      </div>
    </>
  );
}

export default function YourMind({ preview = false }) {
  const [layer, setLayer] = useState("story"),
    [range, setRange] = useState("today"),
    [selectedRegion, setSelectedRegion] = useState(null),
    [selectedId, setSelectedId] = useState(null),
    [paused, setPaused] = useState(false),
    [view, setView] = useState("threequarter"),
    [resetToken, setResetToken] = useState(0),
    [kind, setKind] = useState("focus"),
    [duration, setDuration] = useState(50),
    [label, setLabel] = useState(""),
    [recovery, setRecovery] = useState(false),
    [confirmDiscard, setConfirmDiscard] = useState(null);
  const reducedMotion = useMedia("(prefers-reduced-motion: reduce)");
  const progressRef = useRef(1);
  const [staticView, setStaticView] = useState(false);
  const onStatic = React.useCallback(() => setStaticView(true), []);
  const dockRef = useRef(null);
  const recoveryRef = useRef(null);
  useEffect(() => {
    if (recovery)
      recoveryRef.current?.scrollIntoView({ block: "nearest", behavior: reducedMotion ? "instant" : "smooth" });
  }, [recovery, reducedMotion]);
  const jumpToDock = () => {
    dockRef.current?.focus({ preventScroll: true });
    dockRef.current?.scrollIntoView({ block: "center", behavior: reducedMotion ? "instant" : "smooth" });
  };
  const { snapshot, loading, busy, error, saveError, needsReconcile, refresh, mutate } = useStoryWorkspace(
    range,
    preview,
  );
  const session = snapshot?.activeSession;
  const setupNotice = useStorySetupHandoff({ snapshot, loading, preview, setKind, setDuration, setLabel });
  const events = snapshot?.events || EMPTY_EVENTS;
  const visibleEvents = useMemo(
    () => events.filter((event) => !selectedRegion || event.regionKey === selectedRegion),
    [events, selectedRegion],
  );
  const selected = events.find((event) => event.id === selectedId);
  const baseline = snapshot?.baseline;
  const domain = baseline?.domains?.find((item) => item.key === selectedRegion);
  const summary = useMemo(() => buildStorySummary(visibleEvents), [visibleEvents]);
  const activity = useMemo(() => {
    const map = {};
    if (layer === "story")
      events.forEach((event) => {
        if (event.regionKey) map[event.regionKey] = Math.min(1, (map[event.regionKey] || 0) + 0.18);
      });
    return map;
  }, [events, layer]);
  const unavailable = snapshot?.status !== "ready";
  const locked = preview || loading || busy || needsReconcile || unavailable;
  useEffect(() => {
    if (selectedId && !events.some((event) => event.id === selectedId)) setSelectedId(null);
  }, [events, selectedId]);
  useEffect(() => {
    if (confirmDiscard && session?.id !== confirmDiscard) setConfirmDiscard(null);
  }, [session?.id, confirmDiscard]);
  const discardTrigger = useRef(null);
  const chooseRegion = (value) => {
    setSelectedRegion(value);
    setSelectedId(null);
  };
  return (
    <div className="mind-workspace">
      {preview ? (
        <div className="mind-preview-banner">
          Development preview · read-only · no user records or account connection <Link to="/login">Sign in</Link>
        </div>
      ) : null}
      {setupNotice ? (
        <div className="mind-status" role="status">
          <span>{setupNotice}</span>
          {!unavailable && <button onClick={jumpToDock}>Go to timer</button>}
        </div>
      ) : null}
      <header className="mind-heading">
        <div>
          <h1>Your mind</h1>
          <p>Focus, learning and recovery. {!preview && <a className="mind-run-link" href="#experiments" onClick={() => setLayer("story")}>View experiments ↓</a>}</p>
        </div>
        <div className="mind-header-controls">
          <div className="cog-segment" role="group" aria-label="Map layer">
            {[
              ["story", "Story"],
              ["baseline", "Baseline"],
            ].map(([key, title]) => (
              <button
                key={key}
                aria-pressed={layer === key}
                onClick={() => {
                  setLayer(key);
                  setSelectedId(null);
                }}
              >
                {title}
              </button>
            ))}
          </div>
          <div className="cog-segment" role="group" aria-label="Time range">
            {[
              ["today", "Today"],
              ["7d", "7 days"],
              ["30d", "30 days"],
            ].map(([key, title]) => (
              <button key={key} aria-pressed={range === key} onClick={() => setRange(key)}>
                {title}
              </button>
            ))}
          </div>
        </div>
      </header>
      {error || snapshot?.storyMessage ? (
        <div className={`mind-status ${error ? "is-error" : ""}`} role={error ? "alert" : "status"}>
          <span>{error || snapshot.storyMessage}</span>
          {!preview ? (
            <button disabled={busy || loading} onClick={() => refresh()}>
              <RefreshCw size={16} />
              {loading ? "Refreshing…" : "Refresh records"}
            </button>
          ) : null}
        </div>
      ) : null}
      <div className="mind-scene-layout">
        <section className="mind-scene" aria-label="Illustrative cognitive map">
          <div className="mind-scene-toolbar">
            <span>{layer === "story" ? "Your recorded story" : "Your recorded baseline"}</span>
            {!unavailable && !setupNotice && (
              <button className="mind-jump" onClick={jumpToDock}>
                {session ? "View timer" : "Timer & recovery"}
              </button>
            )}
            {!staticView && !reducedMotion && (
              <button onClick={() => setPaused((value) => !value)} aria-pressed={paused}>
                {paused ? <Play size={15} /> : <Pause size={15} />} {paused ? "Resume visual" : "Pause visual"}
              </button>
            )}
            {!staticView && (
              <button
                onClick={() => {
                  setView("threequarter");
                  setResetToken((value) => value + 1);
                }}
              >
                <RotateCcw size={15} /> Reset view
              </button>
            )}
          </div>
          <div className="mind-brain">
            <BrainScene
              mode="workspace"
              onStatic={onStatic}
              progressRef={progressRef}
              selectedRegion={selectedRegion}
              activityByRegion={activity}
              onSelectRegion={chooseRegion}
              paused={paused}
              reducedMotion={reducedMotion}
              resetToken={resetToken}
              view={view}
            />
          </div>
          {!staticView && (
            <div className="mind-pose" role="group" aria-label="Brain view">
              {[
                ["front", "Front"],
                ["side", "Side"],
                ["threequarter", "Three-quarter"],
              ].map(([key, title]) => (
                <button
                  key={key}
                  aria-pressed={view === key}
                  onClick={() => {
                    setView(key);
                    setResetToken((value) => value + 1);
                  }}
                >
                  {title}
                </button>
              ))}
            </div>
          )}
          <p className="mind-map-caption">
            This map groups your records by topic. It doesn’t measure brain activity.
            {!staticView && " Drag to rotate."}
          </p>
        </section>
        <aside className="mind-details" aria-label="Selected record or region" aria-live="polite">
          <div className="mind-detail-heading">
            <span>{selected ? "Selected moment" : selectedRegion ? "Selected domain" : "A closer look"}</span>
            {selectedRegion || selected ? (
              <button
                aria-label="Clear selection"
                onClick={() => {
                  setSelectedRegion(null);
                  setSelectedId(null);
                }}
              >
                <X size={18} />
              </button>
            ) : null}
          </div>
          <h2>{selected?.label || (selectedRegion ? STORY_REGIONS[selectedRegion] : "Explore your records")}</h2>
          {selected ? (
            <>
              <p className="mind-detail-duration">
                {selected.activeSeconds == null ? "Logged moment" : formatActiveTime(selected.activeSeconds)}
              </p>
              <dl>
                <dt>When</dt>
                <dd>{eventTime(selected.occurredAt)}</dd>
                <dt>Source</dt>
                <dd>{SOURCE[selected.source] || selected.source}</dd>
                <dt>Illustrative association</dt>
                <dd>{STORY_REGIONS[selected.regionKey] || "All regions"}</dd>
              </dl>
              <p className="cog-muted">
                Time spent on a task can’t tell you how well you concentrated or what you learned.
              </p>
            </>
          ) : (
            <>
              <p>
                {selectedRegion
                  ? "Select a moment in the timeline to see its time and source. This association is used to organize records."
                  : "Select a region or a timeline entry to see its details."}
              </p>
              {layer === "baseline" && domain ? (
                <div className="mind-baseline-value">
                  <span>{Number.isFinite(domain.score) ? domain.score : "—"}</span>
                  <small>Recorded composite · {domain.data_sources?.join?.(", ") || "source not recorded"}</small>
                  {domain.updated_at || domain.created_at ? (
                    <small>{eventTime(domain.updated_at || domain.created_at)}</small>
                  ) : null}
                </div>
              ) : null}
              <p className="cog-muted">Highlights show where you’ve logged an entry or selected a topic.</p>
            </>
          )}
        </aside>
      </div>
      <section className="mind-region-controls" aria-label="Select a cognitive domain">
        <button aria-pressed={!selectedRegion} onClick={() => chooseRegion(null)}>
          All regions
        </button>
        {Object.entries(STORY_REGIONS).map(([key, title]) => (
          <button key={key} aria-pressed={selectedRegion === key} onClick={() => chooseRegion(key)}>
            {title}
          </button>
        ))}
      </section>
      {layer === "story" ? (
        <>
        <section className="mind-timeline" aria-labelledby="mind-story-title">
          <div className="mind-section-heading">
            <div>
              <h2 id="mind-story-title">Your story</h2>
              <p>
                {loading && !snapshot
                  ? "Checking availability…"
                  : unavailable && !preview
                    ? "Session activity is unavailable. Any available baseline records appear below."
                    : summary.text}
              </p>
            </div>
            <span>{range === "today" ? "Today" : range === "7d" ? "Past 7 days" : "Past 30 days"}</span>
          </div>
          {loading && !snapshot ? (
            <p role="status">Loading your records…</p>
          ) : visibleEvents.length ? (
            <div className="mind-event-list">
              {visibleEvents.map((event) => (
                <button
                  key={event.id}
                  aria-pressed={selectedId === event.id}
                  onClick={() => {
                    setSelectedId(event.id);
                    setSelectedRegion(event.regionKey || null);
                  }}
                >
                  <time dateTime={event.occurredAt}>{eventTime(event.occurredAt)}</time>
                  <span className={`mind-event-dot ${event.kind.includes("recovery") ? "is-recovery" : ""}`} />
                  <strong>{event.label}</strong>
                  <small>
                    {event.activeSeconds == null ? SOURCE[event.source] : formatActiveTime(event.activeSeconds)}
                  </small>
                </button>
              ))}
            </div>
          ) : (
            <div className="mind-empty">
              <Leaf size={23} />
              <h3>
                {unavailable && !preview
                  ? "Session and recovery history unavailable."
                  : selectedRegion
                    ? "No moments in this domain for this range."
                    : "No session or recovery records in this view"}
              </h3>
              <p>
                {unavailable
                  ? "Recording and saved sessions are unavailable. You can still check the Baseline tab for earlier results."
                  : "Finish a focus or learning session, or log a recovery action. It will appear in your timeline."}
              </p>
            </div>
          )}
        </section>
        {!preview && <ExperimentHistory />}
        </>
      ) : (
        <section className="mind-baseline" aria-labelledby="mind-baseline-title">
          <div className="mind-section-heading">
            <div>
              <h2 id="mind-baseline-title">Your baseline</h2>
              <p>
                Latest recorded composites and their available source labels. This is separate from session
                activity.
              </p>
            </div>
            <Link to="/tests">View practice tasks</Link>
          </div>
          {baseline?.message ? (
            <p role={baseline.status === "unavailable" ? "alert" : "status"}>{baseline.message}</p>
          ) : null}
          {baseline?.domains?.length ? (
            <div className="mind-baseline-grid">
              {baseline.domains.map((item) => (
                <button
                  key={item.key}
                  aria-pressed={selectedRegion === item.key}
                  onClick={() => chooseRegion(item.key)}
                >
                  <span>{item.label || STORY_REGIONS[item.key]}</span>
                  <strong>{Number.isFinite(item.score) ? item.score : "—"}</strong>
                  <small>Recorded composite</small>
                  <small>{item.data_sources?.join?.(", ") || "Source not recorded"}</small>
                </button>
              ))}
            </div>
          ) : (
            <div className="mind-empty">
              <h3>
                {baseline?.status === "unavailable"
                  ? "Baseline records could not be loaded."
                  : "No baseline recorded yet."}
              </h3>
              <p>
                Your timeline works without a baseline. Practice tasks show individual results and don’t create a
                baseline.
              </p>
              <Link className="cog-text-link" to="/tests">
                View practice tasks
              </Link>
            </div>
          )}
          <p className="mind-baseline-note">
            Older scores may combine questionnaires and task results. Only the latest recorded scores and available
            sources appear here.
          </p>
        </section>
      )}
      <section
        ref={dockRef}
        tabIndex={-1}
        className="mind-dock"
        aria-label="Focus and recovery dock"
        aria-busy={busy}
      >
        <div className="mind-dock-title">
          <h2>
            {session
              ? session.status === "paused"
                ? "Your session is paused"
                : session.kind === "learning"
                  ? "Learning session"
                  : "Focus session"
              : "Start a new session"}
          </h2>
          <p>
            {session
              ? session.label || `${session.kind === "learning" ? "Learning" : "Focus"} session`
              : "Set a timer or log a break."}
          </p>
        </div>
        {session ? (
          <SessionClock
            session={session}
            serverNow={snapshot.serverNow}
            locked={locked}
            mutate={mutate}
            discardTrigger={discardTrigger}
            confirm={setConfirmDiscard}
          />
        ) : (
          <>
            <div className="mind-session-setup">
              <div className="cog-segment" role="group" aria-label="Session type">
                {[
                  ["focus", "Focus", Focus],
                  ["learning", "Learning", BookOpen],
                ].map(([key, title, Icon]) => (
                  <button key={key} aria-pressed={kind === key} onClick={() => setKind(key)} disabled={busy}>
                    <Icon size={18} />
                    {title}
                  </button>
                ))}
              </div>
              <label className="mind-duration">
                Duration
                <select
                  value={duration}
                  onChange={(event) => setDuration(Number(event.target.value))}
                  disabled={busy}
                >
                  {[25, 50, 90].map((value) => (
                    <option key={value} value={value}>
                      {value} minutes
                    </option>
                  ))}
                </select>
              </label>
              <label className="mind-label">
                <span>Session label (optional)</span>
                <input
                  value={label}
                  maxLength={80}
                  onChange={(event) => setLabel(event.target.value)}
                  placeholder="What will you work on?"
                  disabled={busy}
                />
              </label>
            </div>
            <button
              className="cog-button"
              disabled={locked}
              onClick={() => mutate("startSession", { kind, durationMinutes: duration, label: label.trim() })}
            >
              <Play size={17} />
              {busy ? "Confirming…" : "Start session"}
            </button>
          </>
        )}
        <button
          className="mind-recovery-button"
          disabled={locked}
          onClick={() => setRecovery((value) => !value)}
          aria-expanded={recovery}
        >
          <Leaf size={23} />
          <span>Log recovery</span>
        </button>
        {saveError && (
          <p className="mind-dock-note is-error" role="alert">
            {saveError}
          </p>
        )}
        {unavailable && !loading && !saveError ? (
          <p className="mind-dock-note">
            {preview
              ? "Recording is disabled in this read-only preview."
              : "Session recording is currently unavailable. Nothing is recorded locally."}
          </p>
        ) : null}
        {needsReconcile && !busy && !saveError ? (
          <p className="mind-dock-note" role="alert">
            Save status is uncertain. Refresh records to confirm the latest session before continuing.
          </p>
        ) : null}
      </section>
      {recovery ? (
        <section ref={recoveryRef} className="mind-recovery-panel" aria-label="Recovery actions">
          <h2>Log a recovery action</h2>
          <p>Choose what you did. Only your selection and the time are recorded.</p>
          <div>
            {RECOVERY.map((item) => (
              <button
                key={item.key}
                disabled={locked}
                onClick={async () => {
                  await mutate("logRecovery", { kind: item.key });
                  setRecovery(false);
                }}
              >
                <item.icon size={24} />
                {item.label}
              </button>
            ))}
          </div>
        </section>
      ) : null}
      <AlertDialog.Root
        open={Boolean(confirmDiscard)}
        onOpenChange={(open) => {
          if (!open) setConfirmDiscard(null);
        }}
      >
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="mind-dialog-overlay" />
          <AlertDialog.Content
            className="mind-dialog-content"
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              discardTrigger.current?.focus();
            }}
          >
            <AlertDialog.Title>Discard this session?</AlertDialog.Title>
            <AlertDialog.Description>
              It will not appear as a completed moment in your story.
            </AlertDialog.Description>
            <div>
              <AlertDialog.Cancel className="mind-secondary">Keep session</AlertDialog.Cancel>
              <button
                className="mind-secondary"
                disabled={locked || !confirmDiscard || session?.id !== confirmDiscard}
                onClick={async () => {
                  const sessionId = confirmDiscard;
                  if (session?.id !== sessionId) return;
                  await mutate("discardSession", { sessionId });
                  setConfirmDiscard(null);
                }}
              >
                Discard session
              </button>
            </div>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </div>
  );
}
