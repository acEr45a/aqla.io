import React, { Component, lazy, Suspense, useMemo } from 'react';
import WorkspacePage from '@/components/common/WorkspacePage';
import PulseConsent from '@/components/pulse/PulseConsent';
import { websitePulseClient } from '@/components/pulse/PulseActivityReporter';
import { pulseEnabled, pulsePreview } from '@/lib/pulseClient';
import '@/components/pulse/pulse-theme.css';

const PulseMapView = lazy(() => import('@/components/pulse/PulseMapView'));

class MapBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }

  render() {
    if (!this.state.failed) return this.props.children;
    const { enabled, preview, client } = this.props;
    return (
      <WorkspacePage eyebrow={preview ? "Community preview" : "Community"} title="The Pulse">
        <p role="alert">The country map couldn’t load. Reload the page to try again.</p>
        <button type="button" className="min-h-11 text-primary hover:underline" onClick={() => window.location.reload()}>
          Reload page
        </button>
        <div className="pulse-right">
          <PulseConsent client={client} available={enabled} preview={preview} />
        </div>
      </WorkspacePage>
    );
  }
}

export default function ThePulse() {
  const preview = pulsePreview(import.meta.env, window.location.search);
  const enabled = pulseEnabled(import.meta.env);
  const client = useMemo(websitePulseClient, []);

  return (
    <MapBoundary enabled={enabled} preview={preview} client={client}>
      <Suspense fallback={
        <WorkspacePage eyebrow={preview ? "Community preview" : "Community"} title="The Pulse">
          <p role="status">Loading the country map…</p>
        </WorkspacePage>
      }>
        <PulseMapView enabled={enabled} preview={preview} client={client} />
      </Suspense>
    </MapBoundary>
  );
}
