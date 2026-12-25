import React, { useMemo, useRef, useState } from 'react';
import { containsCountryPoint, countryName } from '../../../shared/pulse/countries.js';
import { aggregateLights, coastFeatures, EMPTY_PULSE_ITEMS, flatPath, PULSE_COLORS } from './pulseVisuals.js';

const outlines = coastFeatures.map(feature => ({ code: feature.properties.countryCode, name: feature.properties.name, path: flatPath(feature) }));
const mappedCodes = [...new Set(outlines.map(outline => outline.code).filter(Boolean))];

export default function PulseFlatMap({ countries = EMPTY_PULSE_ITEMS, selected, available = true, onCountrySelect }) {
  const [hoveredCountry, setHoveredCountry] = useState(null);
  const lastHover = useRef(0);
  const lights = useMemo(() => aggregateLights(countries), [countries]);
  // One SVG path keeps dense snapshots out of React's per-light DOM tree.
  const lightPath = useMemo(() => lights.map(point => {
    const x = (point.longitude + 180).toFixed(3), y = (90 - point.latitude).toFixed(3);
    return `M${x},${y}m-.65,0a.65,.65 0 1,0 1.3,0a.65,.65 0 1,0 -1.3,0`;
  }).join(''), [lights]);
  const totals = useMemo(() => {
    const counts = new Map();
    for (const light of lights) counts.set(light.countryCode, (counts.get(light.countryCode) || 0) + 1);
    return [...counts].sort(([a], [b]) => countryName(a).localeCompare(countryName(b)));
  }, [lights]);
  const codeAtPointer = event => {
    const rect = event.currentTarget.getBoundingClientRect();
    const point = { longitude: (event.clientX - rect.left) / rect.width * 360 - 180,
      latitude: 90 - (event.clientY - rect.top) / rect.height * 180 };
    return mappedCodes.find(code => containsCountryPoint(code, point)) || null;
  };
  const hoverCountry = event => {
    if (performance.now() - lastHover.current < 80) return;
    lastHover.current = performance.now();
    setHoveredCountry(codeAtPointer(event));
  };
  const hoverCount = totals.find(([code]) => code === hoveredCountry)?.[1] || 0;
  const hint = hoveredCountry ? countryName(hoveredCountry) + (available ? ` · ${hoverCount.toLocaleString()} active ${hoverCount === 1 ? 'account' : 'accounts'}` : '') : 'Tap a country to explore.';
  return <figure className="pulse-flat-map" style={{ margin: 0, width: '100%' }}>
    <svg viewBox="0 0 360 180" role="img" aria-label={available ? `World map with ${lights.length} aggregate active lights.` : 'World map. Choose a country from the list.'}
      onClick={event => { const code = codeAtPointer(event); if (code) onCountrySelect?.(code); }}
      onPointerMove={hoverCountry} onPointerLeave={() => setHoveredCountry(null)}
      style={{ display: 'block', width: '100%', height: 'auto', background: PULSE_COLORS.ocean, borderRadius: 16, cursor: hoveredCountry ? 'pointer' : 'default' }}>
      <title>{hint}</title>
      <rect width="360" height="180" fill={PULSE_COLORS.ocean} />
      <g stroke={PULSE_COLORS.coast} strokeWidth="0.35" fill="none" strokeLinejoin="round">
        {outlines.map((outline, index) => <path key={index} d={outline.path}
          fill={selected && selected === outline.code ? PULSE_COLORS.coast : 'none'} fillRule="evenodd" />)}
      </g>
      <path fill={PULSE_COLORS.light} d={lightPath} />
    </svg>
    <figcaption style={{ color: 'var(--aqla-muted)', fontSize: 12, lineHeight: 1.6, marginTop: 12 }}>
      {available && 'Each light represents one active account. Positions are approximate, distributed within a country.'}
      <span style={{ display: 'block', color: 'var(--aqla-stone)' }}>{hint}</span>
    </figcaption>
    {totals.length > 0 ? <div role="group" aria-label="Explore active countries" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
      {totals.map(([code, count]) => <button key={code} type="button" onClick={() => onCountrySelect?.(code)}
        className="focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#C9F24E]"
        style={{ border: '1px solid var(--aqla-border)', borderRadius: 8, background: 'var(--aqla-slate)', color: 'var(--aqla-stone)', padding: '10px 12px', minHeight: 44, cursor: 'pointer', fontFamily: 'inherit', fontSize: 13 }}>
        {countryName(code)} <span style={{ color: PULSE_COLORS.light, marginLeft: 6 }}>{count.toLocaleString()}</span>
      </button>)}
    </div> : available && <p style={{ color: 'var(--aqla-muted)', fontSize: 13, marginTop: 12 }}>No active country lights in this snapshot.</p>}
  </figure>;
}
