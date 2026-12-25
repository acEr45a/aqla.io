import assert from 'node:assert/strict';
import {createBrainGeometry, createAxonFibers, createCorticalConnections, geometryStats, GEOMETRY_LIMITS, SCENE_RESOURCE_BUDGET, REGION_KEYS, REGION_ANCHORS, cameraPose, clamp01} from '../shared/cognitive/brainGeometry.js';

const first = createBrainGeometry(), second = createBrainGeometry();
assert.deepEqual(first, second, 'anatomy must be deterministic');
assert.deepEqual(first.map(p => p.name), ['left-hemisphere', 'right-hemisphere', 'left-cerebellum', 'right-cerebellum', 'brainstem']);
for (const part of first) {
  assert.ok([...part.positions].every(Number.isFinite));
  assert.ok([...part.indices].every(i => i >= 0 && i < part.positions.length / 3));
}
assert.ok([...first[0].positions].filter((_, i) => i % 3 === 0).every(x => x < -0.017));
assert.ok([...first[1].positions].filter((_, i) => i % 3 === 0).every(x => x > 0.017));
const stats = geometryStats(first);
assert.ok(stats.vertices < GEOMETRY_LIMITS.maxVertices);
assert.ok(stats.triangles < GEOMETRY_LIMITS.maxTriangles);
assert.ok(stats.bounds.min[1] < -1.65 && stats.bounds.min[1] > -1.8, 'shorter downward stem');
assert.ok(stats.bounds.max[1] > 1.1, 'full cortex');
assert.ok(stats.bounds.max[0] - stats.bounds.min[0] > 2.2, 'bilateral width');
assert.ok(stats.bounds.min.every(v => v > -2.1) && stats.bounds.max.every(v => v < 2.1));
assert.equal(REGION_KEYS.length, 8);
assert.deepEqual(Object.keys(REGION_ANCHORS), REGION_KEYS);
for (const key of REGION_KEYS) assert.ok(REGION_ANCHORS[key].every(Number.isFinite));
const fibers = createAxonFibers();
assert.deepEqual(fibers, createAxonFibers());
assert.ok(fibers.length <= GEOMETRY_LIMITS.maxFibers);
assert.ok(fibers.every(f => f.length <= GEOMETRY_LIMITS.maxFiberPoints * 3 && [...f].every(Number.isFinite)));
const fiberVertices = fibers.reduce((sum, f) => sum + (f.length / 3 - 1) * 2, 0);
const markerVertices = REGION_KEYS.length * 13 * 9;
const paths = createCorticalConnections();
assert.deepEqual(paths, createCorticalConnections());
assert.ok(paths.every(path => REGION_KEYS.includes(path.from) && REGION_KEYS.includes(path.to)));
assert.ok(paths.every(path => [...path.points].every(Number.isFinite)));
assert.deepEqual([...new Set(paths.flatMap(path => [path.from, path.to]))].sort(), [...REGION_KEYS].sort());
const pathVertices = paths.reduce((sum, path) => sum + (path.points.length / 3 - 1) * 2, 0);
assert.ok(stats.vertices + fiberVertices + markerVertices + pathVertices < SCENE_RESOURCE_BUDGET.maxTotalVertices);
assert.ok(first.length + 2 + REGION_KEYS.length <= SCENE_RESOURCE_BUDGET.maxDrawCalls);
assert.ok(SCENE_RESOURCE_BUDGET.maxDpr <= 1.5);
// Surface radius varies locally enough to produce sulci, rather than a smooth ellipsoid.
const row = 61, width = 193, profile = first[1].positions;
const distances = Array.from({length: 80}, (_, i) => {
  const offset = (row * width + i) * 3;
  return Math.hypot(profile[offset], profile[offset + 1], profile[offset + 2]);
});
const turns = distances.slice(1, -1).filter((r, i) => (r - distances[i]) * (distances[i + 2] - r) < 0).length;
assert.ok(turns > 3, 'irregular cortical folds');
assert.notDeepEqual(cameraPose(0).position, cameraPose(1).position, 'actual camera flight');
for (const view of ['front', 'side', 'threequarter']) assert.ok(cameraPose(1, 'workspace', view).rotation.every(Number.isFinite));
assert.equal(clamp01(NaN), 0); assert.equal(clamp01(-1), 0); assert.equal(clamp01(2), 1);
console.log('Cognitive geometry tests passed', stats);
