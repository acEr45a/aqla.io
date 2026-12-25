import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { containsCountryPoint, countryFeatures, countryName, syntheticCountryPoints } from '../../../shared/pulse/countries.js';
import { aggregateLights, coastFeatures, EMPTY_PULSE_ITEMS, geometryRings, globePoint, PULSE_COLORS } from './pulseVisuals.js';

const mappedCodes = [...new Set(countryFeatures.features.map(feature => feature.properties.countryCode).filter(Boolean))];

export default function PulseGlobe({ countries = EMPTY_PULSE_ITEMS, events = EMPTY_PULSE_ITEMS, active = true, selected, available = true, onCountrySelect, onFailure }) {
  const containerRef = useRef(null);
  const runtimeRef = useRef(null);
  const seenEvents = useRef(new Map());
  const callbacks = useRef({ onCountrySelect, onFailure });
  callbacks.current = { onCountrySelect, onFailure };
  const [paused, setPaused] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const lights = useMemo(() => aggregateLights(countries), [countries]);
  const countryTotals = useMemo(() => {
    const counts = new Map();
    for (const light of lights) counts.set(light.countryCode, (counts.get(light.countryCode) || 0) + 1);
    return [...counts].sort(([a], [b]) => countryName(a).localeCompare(countryName(b)));
  }, [lights]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' }); }
    catch (error) { callbacks.current.onFailure?.(error); return; }
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 30);
    camera.position.z = 3.7;
    const world = new THREE.Group();
    world.rotation.set(0.1, -0.65, 0);
    scene.add(world);
    const ocean = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 48), new THREE.MeshPhongMaterial({ color: PULSE_COLORS.ocean, shininess: 9, specular: '#35453F' }));
    world.add(ocean);
    scene.add(new THREE.AmbientLight('#89A89A', 1.25));
    const sun = new THREE.DirectionalLight('#E5EBE4', 2.1);
    sun.position.set(-3, 3, 4); scene.add(sun);
    const positions = [];
    for (const feature of coastFeatures) for (const ring of geometryRings(feature)) {
      for (let i = 1; i < ring.length; i++) {
        positions.push(...globePoint(ring[i - 1][1], ring[i - 1][0], 1.002), ...globePoint(ring[i][1], ring[i][0], 1.002));
      }
    }
    const coastGeometry = new THREE.BufferGeometry();
    coastGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    world.add(new THREE.LineSegments(coastGeometry, new THREE.LineBasicMaterial({ color: PULSE_COLORS.coast, transparent: true, opacity: 0.82 })));
    const atmosphere = new THREE.Mesh(new THREE.SphereGeometry(1.025, 48, 32), new THREE.ShaderMaterial({
      transparent: true, side: THREE.BackSide, depthWrite: false,
      uniforms: { color: { value: new THREE.Color(PULSE_COLORS.atmosphere) } },
      vertexShader: 'varying vec3 n; varying vec3 v; void main(){vec4 p=modelViewMatrix*vec4(position,1.0);n=normalize(normalMatrix*normal);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}',
      fragmentShader: 'uniform vec3 color; varying vec3 n; varying vec3 v; void main(){float a=pow(1.0-abs(dot(n,v)),3.0)*0.22;gl_FragColor=vec4(color,a);}',
    }));
    world.add(atmosphere);
    renderer.setClearColor('#0B1013', 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
    renderer.domElement.style.cssText = 'width:100%;height:100%;display:block;touch-action:pan-y;cursor:grab;';
    renderer.domElement.setAttribute('aria-hidden', 'true');
    container.appendChild(renderer.domElement);
    const state = { renderer, world, scene, camera, lights: null, pulses: [], active: true, paused: false,
      intersecting: true, hidden: document.hidden, frame: 0, last: 0, pauseUntil: 0, reduced: window.matchMedia('(prefers-reduced-motion: reduce)').matches };
    runtimeRef.current = state;
    let disposed = false;
    const render = time => {
      state.frame = 0;
      if (disposed || !state.active || !state.intersecting || state.hidden) { state.last = 0; return; }
      const delta = state.last ? Math.min((time - state.last) / 1000, 0.05) : 0;
      state.last = time;
      if (!state.paused && !state.dragging && time > state.pauseUntil) world.rotation.y += delta * 0.035;
      for (const pulse of state.pulses) {
        const age = (time - pulse.started) / 4000;
        pulse.mesh.visible = age < 1;
        pulse.mesh.scale.setScalar(1 + Math.max(0, age) * 4);
        pulse.mesh.material.opacity = Math.max(0, 0.5 * (1 - age));
      }
      try { renderer.render(scene, camera); }
      catch (error) { state.active = false; callbacks.current.onFailure?.(error); return; }
      if (!state.paused) state.frame = requestAnimationFrame(render);
    };
    state.invalidate = () => { if (!disposed && !state.frame) state.frame = requestAnimationFrame(render); };
    state.sync = () => {
      if (state.active && state.intersecting && !state.hidden) state.invalidate();
      else { cancelAnimationFrame(state.frame); state.frame = 0; state.last = 0; }
    };
    const resize = () => {
      const { width, height } = container.getBoundingClientRect();
      renderer.setSize(Math.max(1, width), Math.max(1, height), false);
      camera.aspect = Math.max(1, width) / Math.max(1, height); camera.updateProjectionMatrix(); state.invalidate();
    };
    const observer = new ResizeObserver(resize); observer.observe(container); resize();
    const intersection = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver(([entry]) => { state.intersecting = entry.isIntersecting; state.sync(); }, { threshold: 0.01 }) : null;
    intersection?.observe(container);
    const visibility = () => { state.hidden = document.hidden; state.sync(); };
    document.addEventListener('visibilitychange', visibility);
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const motion = () => { state.reduced = motionQuery.matches; if (state.reduced) setPaused(true); state.sync(); };
    motionQuery.addEventListener('change', motion);
    let drag = null;
    const pointerDown = event => {
      if (event.button !== 0) return;
      drag = { x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY, moved: false };
      state.dragging = true;
      state.pauseUntil = performance.now() + 6000;
      renderer.domElement.setPointerCapture(event.pointerId);
      renderer.domElement.style.cursor = 'grabbing';
    };
    const pointerMove = event => {
      if (!drag) return;
      if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) > 5) drag.moved = true;
      world.rotation.y += (event.clientX - drag.x) * 0.006;
      world.rotation.x = THREE.MathUtils.clamp(world.rotation.x + (event.clientY - drag.y) * 0.004, -1.1, 1.1);
      drag.x = event.clientX; drag.y = event.clientY; state.pauseUntil = performance.now() + 6000; state.invalidate();
    };
    const pointerUp = event => {
      if (!drag) return;
      if (!drag.moved && event.type !== 'pointercancel') {
        const rect = renderer.domElement.getBoundingClientRect();
        const pointer = new THREE.Vector2((event.clientX - rect.left) / rect.width * 2 - 1, -(event.clientY - rect.top) / rect.height * 2 + 1);
        const ray = new THREE.Raycaster(); ray.setFromCamera(pointer, camera);
        const hit = ray.intersectObject(ocean)[0];
        if (hit) {
          const local = world.worldToLocal(hit.point.clone()).normalize();
          const point = { latitude: Math.asin(local.y) * 180 / Math.PI, longitude: Math.atan2(local.x, local.z) * 180 / Math.PI };
          const code = mappedCodes.find(countryCode => containsCountryPoint(countryCode, point));
          if (code) callbacks.current.onCountrySelect?.(code);
        }
      }
      drag = null; state.dragging = false; state.pauseUntil = performance.now() + 6000; renderer.domElement.style.cursor = 'grab';
      if (renderer.domElement.hasPointerCapture(event.pointerId)) renderer.domElement.releasePointerCapture(event.pointerId);
    };
    const contextLost = event => { event.preventDefault(); state.active = false; state.sync(); callbacks.current.onFailure?.(new Error('WebGL context lost')); };
    renderer.domElement.addEventListener('pointerdown', pointerDown);
    renderer.domElement.addEventListener('pointermove', pointerMove);
    renderer.domElement.addEventListener('pointerup', pointerUp);
    renderer.domElement.addEventListener('pointercancel', pointerUp);
    renderer.domElement.addEventListener('webglcontextlost', contextLost);
    state.sync();
    return () => {
      disposed = true; cancelAnimationFrame(state.frame); observer.disconnect(); intersection?.disconnect();
      document.removeEventListener('visibilitychange', visibility); motionQuery.removeEventListener('change', motion);
      renderer.domElement.removeEventListener('pointerdown', pointerDown); renderer.domElement.removeEventListener('pointermove', pointerMove);
      renderer.domElement.removeEventListener('pointerup', pointerUp); renderer.domElement.removeEventListener('pointercancel', pointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', contextLost);
      scene.traverse(object => { object.geometry?.dispose(); if (object.material) for (const material of Array.isArray(object.material) ? object.material : [object.material]) material.dispose(); });
      renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove(); runtimeRef.current = null;
    };
  }, []);

  useEffect(() => {
    const state = runtimeRef.current;
    if (!state || !selected) return;
    // Frame the chosen geography without placing a member marker.
    const point = syntheticCountryPoints(selected, 1)[0];
    if (!point) return;
    state.world.rotation.set(THREE.MathUtils.degToRad(point.latitude), -THREE.MathUtils.degToRad(point.longitude), 0);
    const positions = [];
    for (const feature of coastFeatures) {
      if (feature.properties.countryCode !== selected) continue;
      for (const ring of geometryRings(feature)) {
        for (let i = 1; i < ring.length; i++) {
          positions.push(...globePoint(ring[i - 1][1], ring[i - 1][0], 1.005), ...globePoint(ring[i][1], ring[i][0], 1.005));
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    const outline = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: '#F3F7F2' }));
    state.world.add(outline);
    setPaused(true);
    state.invalidate();
    return () => {
      state.world.remove(outline);
      geometry.dispose();
      outline.material.dispose();
      state.invalidate();
    };
  }, [selected]);

  useEffect(() => { const state = runtimeRef.current; if (state) { state.active = active; state.paused = paused; state.sync(); } }, [active, paused]);
  useEffect(() => {
    const state = runtimeRef.current;
    if (!state) return;
    if (state.lights) { state.world.remove(state.lights); state.lights.geometry.dispose(); state.lights.material.dispose(); state.lights = null; }
    if (lights.length) {
      const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0036, 5, 4), new THREE.MeshBasicMaterial({ color: PULSE_COLORS.light }), lights.length);
      const matrix = new THREE.Matrix4();
      lights.forEach((point, index) => { matrix.makeTranslation(...globePoint(point.latitude, point.longitude, 1.006)); mesh.setMatrixAt(index, matrix); });
      mesh.instanceMatrix.needsUpdate = true; mesh.frustumCulled = false;
      state.lights = mesh; state.world.add(mesh);
    }
    state.invalidate();
  }, [lights]);
  useEffect(() => {
    const state = runtimeRef.current;
    if (!state) return;
    const disposePulse = pulse => { state.world.remove(pulse.mesh); pulse.mesh.geometry.dispose(); pulse.mesh.material.dispose(); };
    const now = performance.now(), wallTime = Date.now();
    state.pulses = state.pulses.filter(pulse => { if (available && now - pulse.started < 4000) return true; disposePulse(pulse); return false; });
    for (const [key, timestamp] of seenEvents.current) if (wallTime - timestamp > 120000) seenEvents.current.delete(key);
    const occurrences = new Map();
    if (!state.reduced) for (const event of events.slice(-20)) {
      const signature = `${event.kind}|${event.countryCode}|${event.occurredAt}`;
      const occurrence = (occurrences.get(signature) || 0) + 1;
      occurrences.set(signature, occurrence);
      const key = `${signature}|${occurrence}`;
      if (seenEvents.current.has(key)) continue;
      const timestamp = Date.parse(event.occurredAt);
      const age = wallTime - timestamp;
      if (!Number.isFinite(age) || age < -60000 || age > 60000) continue;
      seenEvents.current.set(key, timestamp);
      // Public, minute-rounded signatures plus multiplicity; never member IDs.
      while (seenEvents.current.size > 80) seenEvents.current.delete(seenEvents.current.keys().next().value);
      const point = syntheticCountryPoints(event.countryCode, 1)[0];
      if (!point) continue;
      const mesh = new THREE.Mesh(new THREE.RingGeometry(0.009, 0.011, 24), new THREE.MeshBasicMaterial({ color: PULSE_COLORS.light, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }));
      mesh.position.set(...globePoint(point.latitude, point.longitude, 1.012));
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), mesh.position.clone().normalize());
      state.world.add(mesh); state.pulses.push({ mesh, started: performance.now() });
    }
    while (state.pulses.length > 20) disposePulse(state.pulses.shift());
    state.invalidate();
  }, [events, available]);

  return <figure style={{ margin: 0, width: '100%' }}>
    <div ref={containerRef} className="pulse-globe-stage" role="img"
      aria-label={available ? `World globe with ${lights.length} aggregate active lights.` : 'World globe. Drag to rotate or choose a country from the list.'} />
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
      <figcaption style={{ color: 'var(--aqla-muted)', fontSize: 12, lineHeight: 1.6, maxWidth: 420 }}>
        {available && 'One light per active account. Positions are approximate, distributed within a country. '}Drag to rotate. Select a country to pause and center it.
      </figcaption>
      <button type="button" onClick={() => setPaused(value => !value)} aria-pressed={paused}
        className="focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#C9F24E]"
        style={{ padding: '10px 14px', minHeight: 44, border: '1px solid var(--aqla-sage)', borderRadius: 8, background: 'transparent', color: 'var(--aqla-stone)', cursor: 'pointer', fontFamily: 'inherit', fontSize: 13 }}>
        {paused ? 'Resume rotation' : 'Pause rotation'}
      </button>
    </div>
    {countryTotals.length > 0 ? <div role="group" aria-label="Explore active countries" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 16 }}>
      {countryTotals.map(([code, count]) => <button type="button" key={code} onClick={() => onCountrySelect?.(code)}
        className="focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#C9F24E]"
        style={{ padding: '10px 12px', minHeight: 44, border: '1px solid var(--aqla-border)', borderRadius: 8, color: 'var(--aqla-stone)', background: 'var(--aqla-slate)', cursor: 'pointer', fontFamily: 'inherit', fontSize: 13 }}>
        {countryName(code)} <span style={{ color: PULSE_COLORS.light, marginLeft: 6 }}>{count.toLocaleString()}</span>
      </button>)}
    </div> : null}
  </figure>;
}
