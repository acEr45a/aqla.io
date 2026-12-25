export const DEFAULT_STORY_SETUP = Object.freeze({ kind: "focus", durationMinutes: 50, label: "" });
export const STORY_DURATIONS = Object.freeze([25, 50, 90]);

// A draft is UI convenience, never an instruction to start or save a session.
export function validateStorySetup(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  if (![Object.prototype, null].includes(Object.getPrototypeOf(value))) return null;
  if (!["kind", "durationMinutes", "label"].every(key => Object.hasOwn(value, key))) return null;
  if (!Object.keys(value).every(key => ["kind", "durationMinutes", "label"].includes(key))) return null;
  if (!["focus", "learning"].includes(value.kind) || !STORY_DURATIONS.includes(value.durationMinutes)) return null;
  if (typeof value.label !== "string" || value.label.length > 80) return null;
  return { kind: value.kind, durationMinutes: value.durationMinutes, label: value.label.trim() };
}

export function resolveStorySetup({ setup, activeSession, preview = false, ownerId, accountId }) {
  if (preview || activeSession || typeof ownerId !== "string" || !ownerId || ownerId !== accountId) return null;
  return validateStorySetup(setup);
}

export function withoutStorySetup(state) {
  if (!state || typeof state !== "object" || Array.isArray(state)) return null;
  const { storySetup: _discarded, storySetupFor: _owner, ...rest } = state;
  return Object.keys(rest).length ? rest : null;
}

// Keep destination validation in authReturnTo.js, not this product-default helper.
export function authPageDestination(search, validatedReturnTo, fallback) {
  return new URLSearchParams(search).get("returnTo") ? validatedReturnTo : fallback;
}
