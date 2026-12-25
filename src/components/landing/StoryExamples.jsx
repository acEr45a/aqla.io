import React, { useState } from "react";
import { Link } from "react-router-dom";
import { BookOpen, Focus, Footprints, MoveRight } from "lucide-react";
import { Toggle } from "@/components/ui/toggle";
import { SESSION_DURATIONS } from "../../../shared/story/model.js";
import "./StoryExamples.css";

const MOMENTS = [
  { icon: Focus, time: "09:14", name: "Sketch a circuit", type: "Focus", note: "A focus session records time spent on the task. Paused time is left out." },
  { icon: Footprints, time: "10:58", name: "Walk outside", type: "Recovery", note: "A break you log yourself. No location or step count is needed." },
  { icon: BookOpen, time: "11:15", name: "Read about synapses", type: "Learning", note: "A learning session records the time you spent reading. You choose the label." },
];

const ticks = Array.from({ length: 100 }, (_, index) => (
  <line key={index} x1="100" x2="100" y1="4" y2={index % 5 === 0 ? 12 : 8}
    transform={`rotate(${index * 3.6} 100 100)`} />
));

export default function StoryExamples() {
  const [selected, setSelected] = useState("Focus");
  const [kind, setKind] = useState("Focus");
  const [durations, setDurations] = useState({ Focus: 50, Learning: 25 });
  const duration = durations[kind];

  function choose(type) {
    setSelected(type);
    if (type !== "Recovery") setKind(type);
  }

  function setDuration(value) {
    setDurations(current => ({ ...current, [kind]: value }));
    setSelected(kind);
  }

  return (
    <section className="cog-story cog-chapter" id="your-story" tabIndex={-1} aria-labelledby="story-title">
      <div className="cog-story-intro">
        <h2 id="story-title">What did your<br />day <em>look like?</em></h2>
        <p>Choose a session and change its length to see how it fits into a morning. Select a moment to see what the record includes.</p>
      </div>
      <div className="cog-examples">
        <div className="cog-dock">
          <h3>Session preview</h3>
          <div className="cog-map-options" role="group" aria-label="Example session type">
            {Object.keys(durations).map(type => (
              <Toggle key={type} pressed={kind === type} onPressedChange={() => choose(type)}>{type}</Toggle>
            ))}
          </div>
          <div className="cog-dial" aria-live="polite" aria-atomic="true">
            <svg className="cog-progress" viewBox="0 0 200 200" aria-hidden="true">
              <g className="story-ticks">{ticks}</g>
              <circle cx="100" cy="100" r="83" />
              <circle cx="100" cy="100" r="83" pathLength="100" strokeDasharray="100" strokeDashoffset={100 - duration} />
            </svg>
            <i className="story-needle" aria-hidden="true" style={{ transform: `rotate(${duration * 3.6}deg)` }} />
            <span>{duration}<small> min</small></span>
            <span>{kind}</span>
          </div>
          <div className="cog-map-options" role="group" aria-label="Example duration">
            {SESSION_DURATIONS.map(value => (
              <Toggle key={value} pressed={duration === value} onPressedChange={() => setDuration(value)}>{value} min</Toggle>
            ))}
          </div>
          <p>Preview only. No timer starts and nothing is saved.</p>
        </div>
        <div className="cog-timeline">
          <h3>Example timeline</h3>
          {MOMENTS.map(({ icon: Icon, time, name, type }) => (
            <button key={type} type="button" aria-pressed={selected === type} onClick={() => choose(type)}>
              <time dateTime={time}>{time}</time>
              <span className="story-node"><Icon aria-hidden="true" size={17} strokeWidth={1.6} /></span>
              <span>{name}<small>{type} · {type === "Recovery" ? "Movement" : `${durations[type]} minutes`}</small></span>
            </button>
          ))}
          <p aria-live="polite"><span key={selected}>{MOMENTS.find(moment => moment.type === selected).note}</span></p>
          <Link to="/docs#how-it-works" className="cog-text-link">How records work <MoveRight aria-hidden="true" size={18} /></Link>
        </div>
      </div>
    </section>
  );
}
