import { useEffect, useRef, useState } from 'react';
import { announcePulseConsent, PULSE_CONSENT_STORAGE } from '@/lib/pulseClient';

export default function PulseConsent({ client, available = false, preview = false }) {
  const [state, setState] = useState({ enabled: null, busy: false, error: '' });
  const [revision, setRevision] = useState(0);
  const request = useRef(null);
  const generation = useRef(0);
  useEffect(() => () => { generation.current++; request.current?.abort(); }, []);
  useEffect(() => {
    if (!available || preview) return;
    const controller = new AbortController();
    request.current?.abort(); request.current = controller;
    const current = ++generation.current;
    setState((old) => ({ ...old, busy: true, error: '' }));
    client.consent(controller.signal).then((result) => {
      if (typeof result?.enabled !== 'boolean') throw new Error('Your sharing preference could not be read.');
      if (!controller.signal.aborted && current === generation.current) setState({ enabled: result.enabled, busy: false, error: '' });
    }).catch((error) => { if (!controller.signal.aborted && current === generation.current) setState((old) => ({ ...old, busy: false, error: error.message })); });
    return () => controller.abort();
  }, [client, available, preview, revision]);
  useEffect(() => {
    const refresh = () => setRevision((value) => value + 1);
    const storage = (event) => { if (event.key === PULSE_CONSENT_STORAGE) refresh(); };
    window.addEventListener('storage', storage);
    return () => { window.removeEventListener('storage', storage); };
  }, []);
  async function toggle() {
    // Stop an in-flight reporter immediately; the server remains authoritative.
    announcePulseConsent();
    request.current?.abort();
    const controller = new AbortController(); request.current = controller;
    const current = ++generation.current;
    setState((old) => ({ ...old, busy: true, error: '' }));
    try {
      const result = await client.setConsent(!state.enabled, controller.signal);
      if (current !== generation.current || controller.signal.aborted) return;
      setState({ enabled: result.enabled, busy: false, error: '' });
      announcePulseConsent();
    } catch (error) {
      if (current !== generation.current || controller.signal.aborted) return;
      setState((old) => ({ ...old, enabled: null, busy: false, error: `${error.message} The change was not confirmed. Reload your preference before trying again.` }));
    }
  }
  return <section className="pulse-consent" aria-labelledby="pulse-sharing-title">
    <h2 id="pulse-sharing-title">Country sharing</h2>
    <p>Sharing is optional and off by default. One switch covers your presence on the country map and completed games you save.</p>
    <p>The website estimates your country from your connection. A VPN can change the country shown.</p>
    <p>The map shows country totals. Shared game events show a country and time. Names, scores, precise locations and Story entries stay off the map and feed.</p>
    <p>Turning sharing off removes your presence and shared events from Pulse.</p>
    {preview ? <p className="pulse-note">Read-only preview. Sharing is disabled.</p> : !available ? <p className="pulse-note">Sharing is unavailable while The Pulse is offline.</p> : <>
      <button type="button" className="pulse-toggle min-h-11" aria-label="Share country presence and saved game completions" role="switch" aria-checked={state.enabled === true} disabled={state.busy || state.enabled === null} onClick={toggle}>
        <span className={state.enabled ? 'pulse-switch on' : 'pulse-switch'} aria-hidden="true" />
        {state.busy ? 'Checking preference…' : state.enabled === null ? 'Sharing preference unavailable' : state.enabled ? 'Country sharing on' : 'Country sharing off'}
      </button>
      {state.error ? <div role="alert"><p>{state.error}</p><button className="pulse-link min-h-11" type="button" onClick={() => setRevision((value) => value + 1)}>Reload preference</button></div> : null}
    </>}
  </section>;
}
