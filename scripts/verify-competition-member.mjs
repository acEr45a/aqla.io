// Run from the repo root. No .env files, API proxy, cloud credentials or live mail.
import { createServer } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";

const suites = [
  "dashboard-navigation", "auth-captcha", "experiment-history", "story-browser",
  "member-switch", "member-records", "results-history", "practice-labs",
  "member-guides", "pulse-navigation", "theme", "staff-access",
  "release-blockers", "admin-delivery", "inbox-attachments", "test-mode",
];
const requested = process.argv.slice(2);
if (requested.some(name => !suites.includes(name))) {
  throw new Error("Choose from " + suites.join(", "));
}
if (process.env.STORY_DATABASE_URL) throw new Error("Only the embedded database is supported.");

const server = await createServer({
  configFile: false,
  envFile: false,
  plugins: [react()],
  resolve: { alias: { "@": resolve("src") } },
  define: {
    "import.meta.env.VITE_TURNSTILE_SITE_KEY": JSON.stringify("offline-widget-fixture"),
    "import.meta.env.VITE_PULSE_ENABLED": JSON.stringify("false"),
  },
  server: { host: "127.0.0.1", port: 5197, strictPort: true, hmr: false },
  logLevel: "error",
});
const failures = [];
try {
  await server.listen();
  process.env.AQLA_MEMBER_TEST_PORT = "5197";
  for (const name of requested.length ? requested : suites) {
    console.log("Checking", name);
    try {
      await import("./verify-" + name + ".mjs");
    } catch (error) {
      failures.push(name);
      console.error(name, error);
    }
  }
} finally {
  await server.close();
}
if (failures.length) throw new Error("Failed checks: " + failures.join(", "));
console.log("Passed all selected browser suites:", requested.length || suites.length);
