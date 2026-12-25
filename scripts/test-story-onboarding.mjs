import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DEFAULT_STORY_SETUP, STORY_DURATIONS, validateStorySetup, resolveStorySetup, withoutStorySetup, authPageDestination } from "../shared/onboarding/handoff.js";
import { safeReturnTo } from "../src/lib/authReturnTo.js";

assert.deepEqual(DEFAULT_STORY_SETUP, { kind: "focus", durationMinutes: 50, label: "" });
assert.deepEqual(STORY_DURATIONS, [25, 50, 90]);
for (const kind of ["focus", "learning"]) for (const durationMinutes of STORY_DURATIONS) {
  const setup = { kind, durationMinutes, label: "  Read a chapter  " };
  assert.deepEqual(validateStorySetup(setup), { kind, durationMinutes, label: "Read a chapter" });
  assert.deepEqual(resolveStorySetup({ setup, activeSession: null, ownerId: "account-a", accountId: "account-a" }), validateStorySetup(setup));
  assert.equal(resolveStorySetup({ setup, ownerId: "account-a", accountId: "account-b" }), null);
  assert.equal(resolveStorySetup({ setup, accountId: "account-a" }), null);
  for (const status of ["running", "paused", "ready_to_finish"]) {
    const activeSession = Object.freeze({ id: "existing", kind: "focus", status });
    assert.equal(resolveStorySetup({ setup, activeSession, ownerId: "account-a", accountId: "account-a" }), null);
    assert.equal(activeSession.status, status);
  }
  assert.equal(resolveStorySetup({ setup, preview: true, ownerId: "account-a", accountId: "account-a" }), null);
}
assert.equal(validateStorySetup({ ...DEFAULT_STORY_SETUP, label: "x".repeat(80) }).label.length, 80);
for (const setup of [null, undefined, [], true, "focus", {}, { kind: "focus", durationMinutes: 50 }, { ...DEFAULT_STORY_SETUP, label: "x".repeat(81) }, { ...DEFAULT_STORY_SETUP, label: 3 }, { ...DEFAULT_STORY_SETUP, durationMinutes: "50" }, { ...DEFAULT_STORY_SETUP, durationMinutes: 0 }, { ...DEFAULT_STORY_SETUP, kind: "brain_training" }, { ...DEFAULT_STORY_SETUP, token: "not accepted" }, Object.create(DEFAULT_STORY_SETUP)]) {
  assert.equal(validateStorySetup(setup), null);
}
const state = Object.freeze({ storySetup: { ...DEFAULT_STORY_SETUP }, storySetupFor: "account-a", unrelated: "keep" });
assert.deepEqual(withoutStorySetup(state), { unrelated: "keep" });
assert.deepEqual(withoutStorySetup(withoutStorySetup(state)), { unrelated: "keep" });
assert.equal(withoutStorySetup({ storySetup: {} }), null);
assert.equal(withoutStorySetup(null), null);
assert.equal(withoutStorySetup([]), null);

// Exercise the existing validator unchanged; these are pure route tests,
// not claims of an authenticated OTP or provider roundtrip.
globalThis.window = { location: { origin: "http://127.0.0.1:5173", search: "" } };
function destination(search, fallback) {
  window.location.search = search;
  return authPageDestination(search, safeReturnTo(), fallback);
}
assert.equal(destination("", "/start"), "/start");
assert.equal(destination("", "/mind"), "/mind");
assert.equal(destination("?returnTo=", "/mind"), "/mind");
for (const path of ["/start", "/mind", "/assessment", "/tests", "/dashboard", "/"]) {
  assert.equal(destination("?returnTo=" + encodeURIComponent(path), "/mind"), path);
}
for (const malformed of ["https://evil.example/", "//evil.example/", "/login", "/register?next=/mind", "http://["]) {
  assert.equal(destination("?returnTo=" + encodeURIComponent(malformed), "/start"), "/dashboard");
}
assert.equal(destination("?returnTo=" + encodeURIComponent("/mind?access_token=secret&view=story"), "/start"), "/mind?view=story");
delete globalThis.window;

const source = file => readFileSync(new URL("../" + file, import.meta.url), "utf8");
const start = source("src/pages/Start.jsx"), mind = source("src/pages/YourMind.jsx"), handoff = source("src/components/onboarding/useStorySetupHandoff.js");
assert.ok(!/ReactionTest|AttentionTest|MemoryTest|aqla_guest_tests|localStorage|sessionStorage/.test(start));
assert.ok(start.includes('"/mind", { state: { storySetup: validated, storySetupFor: user.id } }'));
assert.ok(start.includes('<FirstChapter key={user?.id}/>'));
assert.ok(start.includes('to="/register?returnTo=%2Fstart"'));
assert.ok(start.includes('to="/login?returnTo=%2Fstart"'));
assert.ok(start.includes('to="/mind">Explore first'));
assert.ok(start.includes('maxLength={80}'));
assert.ok(start.includes('without saving it') && start.includes('check whether recording is available'));
assert.ok(!/mutate\(|startSession|localStorage|sessionStorage|BroadcastChannel|postMessage/.test(handoff));
assert.ok(handoff.includes('replace: true'));
assert.ok(handoff.includes('withoutStorySetup(location.state)'));
assert.ok(handoff.includes('if (!pending.current || loading) return'));
assert.ok(handoff.includes('owner.current !== user?.id'));
assert.ok(handoff.includes('pendingOwner.current !== user.id'));
assert.ok(handoff.indexOf('if (snapshot?.activeSession)') < handoff.indexOf('setKind(setup.kind)'));
assert.ok(handoff.includes('snapshot?.status !== "ready"'));
assert.ok(handoff.includes('pending.current = null'));
assert.ok(mind.includes('No session or recovery records in this view'));
assert.ok(mind.includes('Session and recovery history unavailable.'));
assert.ok(mind.includes('to="/tests">View practice tasks'));
assert.match(mind, /disabled=\{locked\}\s+onClick=\{\s*\(\)\s*=>\s*mutate\("startSession"/);
console.log("STORY_ONBOARDING_TESTS_PASSED — pure validation, unchanged redirect-validator regressions and source contracts; not live authentication/backend tests.");
