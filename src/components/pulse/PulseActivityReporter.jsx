import { useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { createActivityReporter, createPulseClient, pulseEnabled, pulsePreview, PULSE_CONSENT_EVENT, PULSE_CONSENT_STORAGE } from '@/lib/pulseClient';

export function websitePulseClient() {
  return createPulseClient({ enabled: pulseEnabled(import.meta.env), preview: pulsePreview(import.meta.env, window.location.search),
    getSession: async () => (await supabase.auth.getSession()).data.session });
}

export default function PulseActivityReporter() {
  useEffect(() => {
    if (!pulseEnabled(import.meta.env) || pulsePreview(import.meta.env, window.location.search)) return;
    const reporter = createActivityReporter({ client: websitePulseClient(), enabled: true,
      visible: () => document.visibilityState === 'visible' && document.hasFocus() });
    const interact = (event) => { void reporter.interaction(event); };
    const invalidate = () => reporter.invalidate();
    const storage = (event) => { if (event.key === PULSE_CONSENT_STORAGE) invalidate(); };
    const events = ['pointerdown', 'keydown', 'touchstart'];
    events.forEach((name) => window.addEventListener(name, interact, { passive: true }));
    window.addEventListener(PULSE_CONSENT_EVENT, invalidate);
    window.addEventListener('storage', storage);
    document.addEventListener('visibilitychange', invalidate);
    window.addEventListener('blur', invalidate);
    const { data } = supabase.auth.onAuthStateChange(invalidate);
    return () => {
      reporter.stop();
      events.forEach((name) => window.removeEventListener(name, interact));
      window.removeEventListener(PULSE_CONSENT_EVENT, invalidate);
      window.removeEventListener('storage', storage);
      document.removeEventListener('visibilitychange', invalidate);
      window.removeEventListener('blur', invalidate);
      data.subscription.unsubscribe();
    };
  }, []);
  return null;
}
