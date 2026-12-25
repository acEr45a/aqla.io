import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const source = file => readFileSync(new URL("../" + file, import.meta.url), "utf8");
for (const file of ["src/pages/Landing.jsx", "src/components/landing/CognitiveLandingNarrative.jsx"]) {
  assert.ok(!source(file).includes('to="/register"'));
}
assert.ok(source("src/pages/Landing.jsx").includes('to="/start"'));
assert.ok(source("src/components/landing/CognitiveLandingNarrative.jsx").includes('to="/experiment"'));
console.log("Landing entry checks passed");
