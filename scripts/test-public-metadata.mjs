// From the repository root, optionally pass dist to check production files.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const output = process.argv[2];
const read = file => readFileSync(file, "utf8");
const asset = path => read(join(output || "public", path));
const html = read(join(output || ".", "index.html"));
const manifest = JSON.parse(asset("manifest.json"));
const title = html.match(/<title>(.*?)<\/title>/)[1];
const tags = Object.fromEntries([...html.matchAll(/<meta (?:property|name)="([^"]+)" content="([^"]+)"/g)]
  .map(([, name, content]) => [name, content]));

assert.match(title, /AQLA . Your cognitive story/);
assert.equal(manifest.name, title);
assert.equal(manifest.short_name, "AQLA");
assert.equal(tags["theme-color"], manifest.theme_color);
assert.equal(manifest.background_color, manifest.theme_color);
for (const key of ["og:title", "twitter:title"]) assert.equal(tags[key], title);
for (const key of ["og:description", "twitter:description", "description"]) {
  assert.equal(tags[key], manifest.description);
}
assert.ok(manifest.description.includes("experiment"));
assert.match(html, /rel="manifest" href="\/manifest.json"/);
for (const icon of manifest.icons) assert.match(asset(icon.src), /<svg\b/);

const routes = new Set([...read("src/App.jsx").matchAll(/<Route path="([^"]+)"/g)].map(m => m[1]));
assert.ok(routes.has(manifest.start_url));
const anchors = new Map([
  ["/", read("src/pages/Landing.jsx")],
  ["/mind", read("src/components/story/ExperimentHistory.jsx")],
]);
for (const file of ["llms.txt", "llms-full.txt"]) {
  const guide = asset(file);
  assert.doesNotMatch(guide, /brain operating system|unsaved timed demo|neither exercise adds/i);
  assert.match(guide, /https:\/\/aqla\.io\/experiment\)/);
  assert.match(guide, /https:\/\/aqla\.io\/mind#experiments\)/);
  assert.match(guide, /guest.*unsaved/i);
  for (const [, href] of guide.matchAll(/\]\(([^)]+)\)/g)) {
    const { origin, pathname, hash } = new URL(href);
    assert.equal(origin, "https://aqla.io");
    if (pathname === "/llms-full.txt") continue;
    assert.ok(routes.has(pathname), href);
    if (hash) assert.ok(anchors.get(pathname)?.includes('id="' + hash.slice(1) + '"'), href);
  }
}
console.log("AQLA metadata, manifest, icons, public guide routes and fragments passed", output || "source");
