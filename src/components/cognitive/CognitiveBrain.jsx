import React, {Component, useCallback, useEffect, useId, useMemo, useRef, useState} from 'react';
import {Canvas, events as pointerEvents, useFrame, useThree} from '@react-three/fiber';
import * as THREE from 'three';
import {cameraPose, clamp01, createBrainGeometry, createCorticalConnections, REGION_ANCHORS, REGION_KEYS} from '../../../shared/cognitive/brainGeometry.js';
import Passage from './Passage';
import './cognitive-brain.css';

const EMPTY_ACTIVITY = Object.freeze({});
const DEFAULT_PROGRESS = Object.freeze({current: 1});
// Fiber configures a root asynchronously. A fast route change can clear the
// parent ref before it connects events, then it retries on the detached canvas.
function sceneEvents(store) {
  const events = pointerEvents(store);
  return {
    ...events,
    connect(target) {
      if (target?.isConnected) events.connect(target);
    },
  };
}

function configureScene({gl, setFrameloop}) {
  if (!gl.domElement.isConnected) {
    setFrameloop('never');
    return;
  }
  gl.setClearColor('#0b1013', 0);
  gl.toneMapping = THREE.ACESFilmicToneMapping;
  gl.toneMappingExposure = 1.15;
}

const LABELS = {focus: 'Focus', memory: 'Memory', mental_energy: 'Mental energy', stress_regulation: 'Stress regulation', sleep_recovery: 'Recovery', cognitive_resilience: 'Cognitive resilience', lifestyle_protection: 'Lifestyle protection', learning_capacity: 'Learning'};
function makeGeometry(part) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(part.positions, 3));
  geometry.setIndex(new THREE.BufferAttribute(part.indices, 1));
  geometry.computeVertexNormals();
  return geometry;
}

function makeConnectionGeometry() {
  const paths = createCorticalConnections(), positions = [], ranges = [];
  for (const path of paths) {
    const start = positions.length / 3;
    for (let i = 0; i < path.points.length - 3; i += 3) positions.push(...path.points.slice(i, i + 3), ...path.points.slice(i + 3, i + 6));
    ranges.push({from: path.from, to: path.to, start, count: positions.length / 3 - start});
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(positions.length), 3));
  return {geometry, ranges};
}

class SceneBoundary extends Component {
  state = {failed: false};
  static getDerivedStateFromError() { return {failed: true}; }
  componentDidCatch() { this.props.onFailure?.(); }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

/** Always available while loading or without WebGL; HTML controls are owned by the page. */
function StaticBrain({selectedRegion, activityByRegion, onSelectRegion, failed = false}) {
  const gradientId = useId();
  return <div className="cognitive-brain__static">
    <svg viewBox="0 0 560 440" role="img" aria-label="Illustrative brain with folded hemispheres, cerebellum and brainstem">
      <defs>
        <radialGradient id={gradientId}><stop offset="0" stopColor="#72877d"/><stop offset=".6" stopColor="#344743"/><stop offset="1" stopColor="#142624"/></radialGradient>
      </defs>
      <g fill={`url(#${gradientId})`} stroke="#8b9e94" strokeWidth="1.5">
        <path d="M271 54C210 17 119 58 86 129C54 195 81 271 151 290C187 310 229 299 269 280C277 219 263 157 271 54Z"/>
        <path d="M286 54C344 24 437 58 471 131C502 198 476 269 409 291C372 311 328 302 288 280C280 218 293 154 286 54Z"/>
        <path d="M199 292C178 316 196 355 237 359C266 364 278 335 265 305Z"/>
        <path d="M294 304C282 332 300 360 332 358C370 354 388 322 362 294Z"/>
        <path d="M264 307C260 340 265 374 278 404L298 403C288 365 298 338 299 309Z"/>
      </g>
      <g fill="none" stroke="#a2b4a7" strokeOpacity=".55" strokeWidth="5" strokeLinecap="round">
        <path d="M255 73C218 47 209 106 180 100S125 112 126 146S77 183 113 211S124 267 164 268S207 291 244 264M247 104C217 107 237 144 208 155S156 141 151 181S187 216 170 240M251 184C215 168 223 209 204 222S221 258 247 244M169 77C147 100 166 126 188 129M96 157C118 158 126 186 109 197"/>
        <path d="M302 72C340 50 348 105 377 101S430 111 431 146S478 183 443 211S430 267 391 268S349 290 311 264M309 105C339 109 319 142 348 156S400 141 405 181S369 216 386 241M308 184C345 169 334 208 354 223S337 258 310 244M389 78C410 100 391 126 370 130M461 158C439 158 431 185 447 197"/>
      </g>
      <g fill="none" stroke="#8b9e94" strokeWidth="2" opacity=".7">
        {[0, 1, 2, 3, 4, 5, 6].map(i => <path key={i} d={`M198 ${310 + i * 6}Q230 ${300 + i * 6} 264 ${315 + i * 5}M295 ${315 + i * 5}Q330 ${300 + i * 6} 369 ${310 + i * 6}`}/>)}
      </g>
      {REGION_KEYS.map(key => {
        const anchor = REGION_ANCHORS[key], selected = key === selectedRegion, active = clamp01(activityByRegion[key]);
        return <g key={key} className="cognitive-brain__static-region" onClick={() => onSelectRegion?.(key)}>
          <title>{LABELS[key]}</title>
          <circle cx={280 + anchor[0] * 135} cy={208 - anchor[1] * 100} r={selected ? 10 : 5 + active * 2} fill={selected || active > 0 ? '#c9f24e' : '#9cb6a7'} opacity={selected ? 1 : 0.65}/>
          <circle cx={280 + anchor[0] * 135} cy={208 - anchor[1] * 100} r="18" fill="transparent"/>
        </g>;
      })}
    </svg>
    {failed ? <span className="cognitive-brain__fallback-note">Static view · use the region controls to explore.</span> : null}
  </div>;
}

function Anatomy({ selectedRegion, activityByRegion, onSelectRegion, paused, reducedMotion, view, resetToken, dragRef, ready, active, reportResources}) {
  const {camera, size, invalidate, gl, scene} = useThree();
  const brain = useRef(null), markers = useRef([]);
  const ambientTime = useRef(0);
  const resourceSample = useRef({phase: '', frames: 0});
  const frameSample = useRef({warmup: 30, values: [], reported: false});
  const resources = useMemo(() => ({parts: createBrainGeometry().map(part => ({name: part.name, geometry: makeGeometry(part)})), connections: makeConnectionGeometry()}), []);
  useEffect(() => () => { resources.parts.forEach(part => part.geometry.dispose()); resources.connections.geometry.dispose(); }, [resources]);
  useEffect(() => {
    const colors = resources.connections.geometry.getAttribute('color');
    for (const path of resources.connections.ranges) {
      const highlighted = path.from === selectedRegion || path.to === selectedRegion;
      const intensity = Math.max(clamp01(activityByRegion[path.from]), clamp01(activityByRegion[path.to]));
      const color = new THREE.Color(highlighted || intensity > 0 ? '#aec961' : '#66877b');
      color.multiplyScalar(highlighted ? 1 : intensity > 0 ? .6 + intensity * .4 : .65);
      for (let i = path.start; i < path.start + path.count; i++) colors.setXYZ(i, color.r, color.g, color.b);
    }
    colors.needsUpdate = true;
    invalidate();
  }, [selectedRegion, activityByRegion, resources, invalidate]);
  useEffect(() => { dragRef.current = {x: 0, y: 0}; invalidate(); }, [resetToken, view, dragRef, invalidate]);
  useEffect(() => { invalidate(); }, [selectedRegion, activityByRegion, paused, reducedMotion, view, active, size.width, size.height, invalidate]);
  useEffect(() => { ready(invalidate); }, [ready, invalidate]);

  const selectSurface = useCallback(event => {
    if (dragRef.current.moved) return;
    event.stopPropagation();
    const point = brain.current.worldToLocal(event.point.clone());
    let key = REGION_KEYS[0], nearest = Infinity;
    for (const candidate of REGION_KEYS) {
      const a = REGION_ANCHORS[candidate], distance = point.distanceToSquared(new THREE.Vector3(...a));
      if (distance < nearest) { nearest = distance; key = candidate; }
    }
    onSelectRegion?.(key);
  }, [onSelectRegion, dragRef]);

  useFrame((_, delta) => {
    if (!active) return;
    const step = Math.min(delta, .05);
    if (!paused && !reducedMotion) ambientTime.current += step;
    const pose = cameraPose(1, 'workspace', view, size.width / Math.max(size.height, 1));
    camera.position.set(...pose.position); camera.lookAt(...pose.target);
    if (brain.current) {
      brain.current.rotation.set(pose.rotation[0] + dragRef.current.x, pose.rotation[1] + dragRef.current.y, 0);
    }
    markers.current.forEach((marker, i) => {
      if (!marker) return;
      const key = REGION_KEYS[i], activity = clamp01(activityByRegion[key]), selected = key === selectedRegion;
      marker.material.emissiveIntensity = selected ? 1.35 : activity * .65;
      const pulse = activity > 0 && !reducedMotion ? Math.sin(ambientTime.current * 1.5 + i) * .008 : 0;
      marker.scale.setScalar(selected ? .075 : .027 + activity * .015 + pulse);
    });
    if (import.meta.env.DEV) {
      if (!paused && !reducedMotion && !frameSample.current.reported) {
        const sample = frameSample.current;
        if (sample.warmup > 0) sample.warmup--;
        else sample.values.push(delta * 1000);
        if (sample.values.length === 180) {
          sample.reported = true;
          const sorted = sample.values.slice().sort((a, b) => a - b);
          reportResources({frameP50: sorted[89], frameP95: sorted[170]});
        }
      }
      const phase = 'static';
      if (resourceSample.current.phase !== phase) resourceSample.current = {phase, frames: 0};
      if (resourceSample.current.frames < 2) {
        resourceSample.current.frames++;
        if (resourceSample.current.frames === 2) {
          const geometries = new Set(); let vertices = 0;
          scene.traverse(object => { if (object.geometry && !geometries.has(object.geometry)) { geometries.add(object.geometry); vertices += object.geometry.getAttribute('position')?.count || 0; } });
          reportResources({vertices, calls: gl.info.render.calls, dpr: gl.getPixelRatio(), phase});
        } else invalidate();
      }
    }
  });

  /* eslint-disable react/no-unknown-property -- This subtree uses Fiber's Three.js light and mesh props. */
  return <>
    <ambientLight intensity={0.4}/>
    <hemisphereLight args={['#e9ece2', '#11191a', 1.5]}/>
    <directionalLight position={[-3, 5, 4]} intensity={4.4} color="#f2f1e7"/>
    <directionalLight position={[4, 1, -3]} intensity={3.4} color="#b3c9bf"/>
    <directionalLight position={[-4, -2, -1]} intensity={0.7} color="#9eaaa2"/>
    <group ref={brain}>
      <lineSegments geometry={resources.connections.geometry}>
        <lineBasicMaterial vertexColors transparent opacity={.73} depthWrite={false}/>
      </lineSegments>
      {resources.parts.map(part => <mesh key={part.name} name={part.name} geometry={part.geometry} onClick={selectSurface}>
        <meshStandardMaterial color={part.name.includes('hemisphere') ? '#626c68' : '#65726b'} roughness={.78} metalness={.03} side={THREE.DoubleSide}/>
      </mesh>)}
      {REGION_KEYS.map((key, index) => {
        const selected = key === selectedRegion, activity = clamp01(activityByRegion[key]);
        return <mesh key={key} ref={element => { markers.current[index] = element; }} position={REGION_ANCHORS[key]} scale={.035} onClick={event => {event.stopPropagation(); if (!dragRef.current.moved) onSelectRegion?.(key);}}>
          <sphereGeometry args={[1, 12, 8]}/>
          <meshStandardMaterial color={selected || activity > 0 ? '#c9f24e' : '#a2bbab'} emissive={selected || activity > 0 ? '#b4e341' : '#223a30'} emissiveIntensity={activity * .65} roughness={.4}/>
        </mesh>;
      })}
    </group>
  </>;
  /* eslint-enable react/no-unknown-property */
}

/** One shared canvas. The parent owns scroll timelines and accessible HTML selection. */
export default function CognitiveBrain({mode = 'landing', native = false, chapter = false, progressRef = DEFAULT_PROGRESS, selectedRegion = null, activityByRegion = EMPTY_ACTIVITY, onSelectRegion, paused = false, reducedMotion = false, resetToken = 0, className = '', view = 'threequarter', poster, onStatic}) {
  const container = useRef(null), dragRef = useRef({x: 0, y: 0}), pointer = useRef(null), invalidateRef = useRef(null);
  const [intersecting, setIntersecting] = useState(true), [visible, setVisible] = useState(() => typeof document === 'undefined' || !document.hidden);
  const [failed, setFailed] = useState(false), [loaded, setLoaded] = useState(false);
  const active = !failed && intersecting && visible;
  const onFailure = useCallback(() => setFailed(true), []);
  useEffect(() => { if (failed) onStatic?.(); }, [failed, onStatic]);
  // Probe the actual canvas before Fiber's asynchronous configuration.
  // React error boundaries cannot catch a failed async WebGL initialization.
  const checkContext = useCallback(canvas => {
    if (!canvas) return;
    try {
      if (!canvas.getContext('webgl2', { antialias: true, alpha: true, powerPreference: 'low-power' })) onFailure();
    } catch { onFailure(); }
  }, [onFailure]);
  const ready = useCallback(invalidate => { invalidateRef.current = invalidate; setLoaded(true); }, []);
  const reportResources = useCallback(({vertices, calls, dpr, phase, frameP50, frameP95}) => {
    if (!import.meta.env.DEV || !container.current) return;
    if (Number.isFinite(vertices)) Object.assign(container.current.dataset, {sceneVertices: String(vertices), sceneDrawCalls: String(calls), sceneDpr: String(dpr), scenePhase: phase});
    if (Number.isFinite(frameP50)) Object.assign(container.current.dataset, {sceneFrameP50: frameP50.toFixed(2), sceneFrameP95: frameP95.toFixed(2), sceneFrameSamples: '180'});
  }, []);
  useEffect(() => {
    const element = container.current;
    const observer = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver(([entry]) => setIntersecting(entry.isIntersecting), {rootMargin: '80px'}) : null;
    if (element) observer?.observe(element);
    const visibility = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', visibility);
    // Canvas also measures its host; invalidate a suspended frame after an explicit resize.
    const resize = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => invalidateRef.current?.()) : null;
    if (element) resize?.observe(element);
    return () => { observer?.disconnect(); resize?.disconnect(); document.removeEventListener('visibilitychange', visibility); };
  }, []);
  useEffect(() => {
    const canvas = container.current?.querySelector('canvas');
    if (!canvas) return;
    const contextLost = event => { event.preventDefault(); setFailed(true); };
    canvas.addEventListener('webglcontextlost', contextLost);
    return () => canvas.removeEventListener('webglcontextlost', contextLost);
  }, [loaded]);
  const fallback = poster || <StaticBrain selectedRegion={selectedRegion} activityByRegion={activityByRegion} onSelectRegion={onSelectRegion} failed={failed}/>;
  return <div ref={container} className={`cognitive-brain cognitive-brain--${mode} ${className}`} data-renderer-state={failed ? 'static' : loaded ? 'webgl' : 'loading'} data-render-loop={import.meta.env.DEV ? active && !paused && !reducedMotion ? 'always' : 'demand' : undefined} data-render-active={import.meta.env.DEV ? String(active) : undefined}
    onPointerDown={event => { if (mode !== 'workspace' || event.button !== 0) return; pointer.current = {x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY}; dragRef.current.moved = false; }}
    onPointerMove={event => {
      if (!pointer.current || mode !== 'workspace') return;
      const dx = event.clientX - pointer.current.x, dy = event.clientY - pointer.current.y;
      if (Math.abs(event.clientX - pointer.current.startX) + Math.abs(event.clientY - pointer.current.startY) > 4) dragRef.current.moved = true;
      dragRef.current.x = THREE.MathUtils.clamp(dragRef.current.x + dy * .006, -.55, .55);
      dragRef.current.y += dx * .007;
      pointer.current = {...pointer.current, x: event.clientX, y: event.clientY}; invalidateRef.current?.();
    }}
    onPointerUp={() => {pointer.current = null;}} onPointerLeave={() => {pointer.current = null;}} onPointerCancel={() => {pointer.current = null;}}>
    {failed ? fallback : <SceneBoundary fallback={fallback} onFailure={onFailure}>
      {!loaded ? fallback : null}
      <Canvas ref={checkContext} dpr={[1, 1.5]} frameloop={active && !paused && !reducedMotion ? 'always' : 'demand'} camera={{position: [0, 0.1, 6], fov: 39, near: .05, far: 40}}
        gl={{antialias: true, alpha: true, powerPreference: 'low-power'}} fallback={fallback}
        events={sceneEvents} onCreated={configureScene}>
        {mode === 'landing'
          ? <Passage {...{native, chapter, progressRef, selectedRegion, onSelectRegion, paused, reducedMotion, resetToken, ready, active, reportResources}}/>
          : <Anatomy {...{selectedRegion, activityByRegion, onSelectRegion, paused, reducedMotion, view, resetToken, dragRef, ready, active, reportResources}}/>}
      </Canvas>
    </SceneBoundary>}
  </div>;
}
