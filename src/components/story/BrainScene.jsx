import React, { lazy, Suspense } from "react";
const CognitiveBrain = lazy(() => import("@/components/cognitive/CognitiveBrain"));
function DiagnosticRenderFailure() {
  throw new Error("Development diagnostic: simulated brain render failure.");
}
function StaticBrain() {
  return <div className="cog-static-brain" role="img" aria-label="Illustrative brain. Choose a region with the controls below."><svg viewBox="0 0 520 420" fill="none"><path d="M248 52C195 17 147 49 125 80C66 78 38 132 57 173C21 223 59 274 99 280C114 327 171 340 216 315C249 337 281 319 290 284C317 281 328 268 332 248C386 248 425 211 414 174C446 133 416 85 372 79C344 38 285 20 248 52Z" stroke="currentColor" strokeWidth="4"/><path d="M248 52C225 107 263 143 241 183S267 260 244 314M125 80C103 116 155 127 144 166S83 197 99 280M372 79C345 110 394 153 357 167S313 212 332 248M69 144C120 126 114 199 164 190S205 151 196 98M78 237C120 213 147 259 190 234S206 287 216 315M282 90C329 75 316 129 297 150S329 185 310 216M278 278C313 270 355 266 371 293C394 332 345 353 314 329L300 373L276 365L291 319M313 284L365 300M307 296L369 312M310 310L359 324" stroke="currentColor" strokeWidth="3" strokeLinecap="round"/></svg><span>Static view · controls remain available</span></div>;
}
class BrainBoundary extends React.Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onFailure?.(); }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}
export default function BrainScene(props) {
  // This deliberately trips the real outer React error boundary. It simulates
  // a renderer/module failure; it does not emulate a GPU context-loss event.
  const forceFailure = import.meta.env.DEV && new URLSearchParams(window.location.search).get("webgl") === "off";
  const poster = props.mode === "landing" ?
    <img src="/images/brain/passage-still.webp" alt="" className="cog-poster" width="1920" height="640" /> : null;
  const fallback = poster || <StaticBrain/>;
  return (
    <BrainBoundary fallback={fallback} onFailure={props.onStatic}>
      <Suspense fallback={fallback}>
        {forceFailure ? <DiagnosticRenderFailure/> : <CognitiveBrain {...props} poster={poster}/>}
      </Suspense>
    </BrainBoundary>
  );
}
