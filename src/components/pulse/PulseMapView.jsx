import React, { Component, lazy, Suspense, useEffect, useRef, useState } from 'react';
import PulseFlatMap from './PulseFlatMap';
import PulseConsent from './PulseConsent';
import { createSnapshotPoller } from '@/lib/pulseClient';
import { countryFeatures, countryName } from '../../../shared/pulse/countries.js';

const mappedCodes = [...new Set(countryFeatures.features.map(feature => feature.properties.countryCode).filter(Boolean))]
  .sort((a, b) => countryName(a).localeCompare(countryName(b)));
const PulseGlobe = lazy(() => import('@/components/pulse/PulseGlobe'));
const flatPreference = '(max-width: 767px), (prefers-reduced-motion: reduce)';
const FIXTURE = { enabled: true, generatedAt: null, countries: [{ countryCode: 'OM', count: 8 }, { countryCode: 'GB', count: 12 }, { countryCode: 'US', count: 19 }], events: [{ kind: 'neural_drill_completed', countryCode: 'OM' }], sources: { website: 'available', extension: 'adapter', mcp: 'not_implemented' } };
class GlobeBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onFailure(); }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

export default function PulseMapView({ enabled, preview, client }) {
  const [snapshot, setSnapshot] = useState(() => preview ? { ...FIXTURE, events: FIXTURE.events.map((event) => ({ ...event,
    occurredAt: new Date(Math.floor(Date.now() / 60000) * 60000).toISOString() })) } : null);
  const [error, setError] = useState('');
  const [visible, setVisible] = useState(document.visibilityState === 'visible');
  const [inView, setInView] = useState(false);
  const [flat, setFlat] = useState(() => window.matchMedia(flatPreference).matches);
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState('');
  const hero = useRef(null);
  const poller = useRef(null);
  useEffect(() => {
    const changed = () => setVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', changed);
    const preference = window.matchMedia(flatPreference);
    const layout = () => setFlat(preference.matches);
    preference.addEventListener('change', layout);
    const observer = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.05 }) : null;
    if (observer && hero.current) observer.observe(hero.current); else setInView(true);
    return () => { document.removeEventListener('visibilitychange', changed); preference.removeEventListener('change', layout); observer?.disconnect(); };
  }, []);
  useEffect(() => {
    if (!enabled || preview) return;
    poller.current = createSnapshotPoller({ load: (signal) => client.snapshot(signal),
      onData: (data) => {
        if (typeof data?.enabled !== 'boolean' || !Array.isArray(data.countries) || !Array.isArray(data.events)) { setError('The Pulse returned an invalid snapshot.'); return; }
        setSnapshot(data); setError('');
      }, onError: (cause) => setError(cause.message) });
    return () => { poller.current?.stop(); poller.current = null; };
  }, [client, enabled, preview]);
  useEffect(() => { poller.current?.setActive(visible && inView); }, [visible, inView, enabled, preview]);

  const offline = !preview && !enabled;
  const available = preview || (enabled && snapshot?.enabled === true && !error);
  const countries = available ? snapshot.countries : [];
  const events = available ? snapshot.events : [];
  const total = countries.reduce((sum, country) => sum + country.count, 0);
  const mapProps = { countries, selected, available, onCountrySelect: setSelected };
  const fallback = <PulseFlatMap {...mapProps} />;
  return <div className="pulse-page">
    {preview ? <div className="pulse-preview" role="note">Read-only preview · Country totals and game events use sample data.</div> : null}
    <header><h1>The Pulse</h1><p className="pulse-intro">{offline ? 'Explore the world map. Country sharing is offline and no member activity is displayed.' : preview ? 'Explore an example of country sharing.' : 'See country totals and recent game completions from members who opted in.'}</p></header>
    <div className="pulse-layout">
      <section className="pulse-hero" ref={hero} aria-label="Explore countries">
        <div className="pulse-status" role="status">
          {offline ? <strong>The Pulse is offline</strong> : error ? <><strong>Live connection unavailable.</strong> {error} <button type="button" className="pulse-link min-h-11" onClick={() => poller.current?.retry()}>Try again</button></> : !snapshot ? 'Connecting to The Pulse…' : !snapshot.enabled ? 'The Pulse is currently paused.' : <><strong>{total.toLocaleString()} {preview ? 'sample members' : 'members sharing activity in the last 5 minutes'}</strong><br />{preview ? 'Illustrative preview' : `Updated ${new Date(snapshot.generatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`}</>}
        </div>
        <div className="pulse-map-controls">
          <label>Choose a country
            <select value={selected} onChange={event => setSelected(event.target.value)}>
              <option value="">All countries</option>
              {mappedCodes.map(code => <option key={code} value={code}>{countryName(code)}</option>)}
            </select>
          </label>
          {!failed && <button type="button" onClick={() => setFlat(value => !value)}>
            {flat ? 'Show globe' : 'Show flat map'}
          </button>}
        </div>
        {failed && <p role="status" className="pulse-caption">3D unavailable. Explore the flat map instead.</p>}
        <div className="pulse-map">
          {flat || failed ? fallback :
            <GlobeBoundary onFailure={() => setFailed(true)} fallback={fallback}>
              <Suspense fallback={fallback}>
                <PulseGlobe {...mapProps} events={events} active={visible && inView} onFailure={() => setFailed(true)} />
              </Suspense>
            </GlobeBoundary>}
        </div>
        {available && !countries.length ? <p className="pulse-empty">No one shared country activity in the last five minutes.</p> : null}
        {selected && !available && <p className="pulse-caption" role="status">{countryName(selected)} · Activity unavailable</p>}
        {available && selected ? <p className="pulse-caption" role="status">{countryName(selected)} · {countries.find((row) => row.countryCode === selected)?.count ?? 0} {preview ? 'sample members' : 'active'}</p> : null}
      </section>
      <aside className="pulse-right">
        {offline ? <section><h2>Explore the map</h2>
          <p>Select a country from the list or tap it on the map. Your selection stays on this page and does not enable sharing.</p>
        </section> : <section aria-labelledby="pulse-activity-title"><h2 id="pulse-activity-title">Game completions</h2>
          <p>{preview ? 'Example events and times.' : 'Saved games shared in the past hour. Times are shown in your local time zone.'}</p>
          {!available ? <p className="pulse-empty">{error ? 'Activity could not be loaded.' : preview ? 'Sample preview.' : 'Activity will appear when The Pulse is available.'}</p> : !events.length ? <p className="pulse-empty">{preview ? 'No sample completion events in this preview.' : 'No game completions shared in the last hour.'}</p> : <ul className="pulse-events">{events.map((event, index) => <li key={`${event.countryCode}-${event.occurredAt}-${index}`}>{preview ? 'Sample game completed in ' : 'Game completed in '}{countryName(event.countryCode)}<time dateTime={event.occurredAt}>{new Date(event.occurredAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time></li>)}</ul>}
        </section>}
        <PulseConsent client={client} available={enabled} preview={preview} />
        <section className="pulse-sources" aria-label="Data source"><p>{offline ? 'Map · Natural Earth' : preview ? 'Source · Sample data' : available ? 'Source · AQLA website' : 'Website data unavailable'}</p></section>
      </aside>
    </div>
  </div>;
}
