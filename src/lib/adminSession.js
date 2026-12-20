import { supabase } from "./supabase";

// Watch across route changes so even a sign-out and return to the same account
// while the gate is unmounted invalidates the prior confirmation.
const listeners = new Set();
let current = null;
let confirmed = null;
let activeToken = null;
let generation = 0;

const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
  const owner = session?.user?.id;
  const token = session?.access_token;
  if (event !== "SIGNED_OUT" && owner && token && current?.owner === owner && token === activeToken) return;
  confirmed = null;
  activeToken = null;
  current = null;
  if (event !== "SIGNED_OUT" && owner && token) {
    activeToken = token;
    current = { owner, generation: ++generation };
  }
  for (const notify of listeners) notify();
});
if (import.meta.hot) import.meta.hot.dispose(() => subscription.unsubscribe());

export function subscribeAdminSession(notify) {
  listeners.add(notify);
  return () => listeners.delete(notify);
}

export const getAdminSession = () => current;
export const isAdminVerified = scope => !!scope && current === scope && confirmed === scope;
export function markAdminVerified(scope) {
  if (!scope || current !== scope) return false;
  confirmed = scope;
  return true;
}

// Check the live session again around network requests. Never expose the token
// to React, send it to another service, or write it to persistent storage.
export async function matchesAdminSession(scope) {
  if (!scope || scope !== current) return false;
  const { data, error } = await supabase.auth.getSession();
  return !error && current === scope && data?.session?.user?.id === scope.owner &&
    data.session.access_token === activeToken;
}
