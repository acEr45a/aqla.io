import assert from 'node:assert/strict';
import { createBrainGeometry, geometryStats, SCENE_RESOURCE_BUDGET } from '../shared/cognitive/brainGeometry.js';
import { createPassage, passagePose } from '../shared/cognitive/passage.js';

const field = createPassage();
assert.deepEqual(createPassage(), field);
for (const [name, buffer] of Object.entries(field)) {
  assert.ok(buffer.every(Number.isFinite), name);
}
const size = field.positions.length / 3;
assert.equal(field.tangents.length, size * 3);
assert.equal(field.strands.length, size * 4);
assert.equal(field.motes.length, field.seeds.length);
assert.ok(field.indices.every(index => index < size));
assert.equal(field.indices.length % 6, 0);
for (let i = 0; i < size; i += 2) {
  assert.equal(field.strands[i * 4 + 1], -1);
  assert.equal(field.strands[i * 4 + 5], 1);
  assert.ok(Math.hypot(...field.tangents.subarray(i * 3, i * 3 + 3)) > 0);
}
const parts = createBrainGeometry();
const vertices = geometryStats(parts).vertices + size + field.motes.length / 3;
assert.ok(vertices < SCENE_RESOURCE_BUDGET.maxTotalVertices);
assert.ok(parts.length + 2 <= SCENE_RESOURCE_BUDGET.maxDrawCalls);
for (const aspect of [1.2, 4 / 3, 16 / 9, 2.4]) {
  const first = passagePose(0, aspect), last = passagePose(1, aspect);
  assert.ok(first.z > last.z && first.y > last.y && last.x > first.x);
  assert.deepEqual(passagePose(-1, aspect), first);
  assert.deepEqual(passagePose(2, aspect), last);
  assert.deepEqual(passagePose(0, aspect, true), passagePose(1, aspect, true));
  let previous = first;
  for (let i = 1; i <= 100; i++) {
    const next = passagePose(i / 100, aspect);
    assert.ok(Object.values(next).every(Number.isFinite));
    assert.ok(next.z < previous.z && previous.z - next.z < 0.06);
    assert.ok(Math.abs(next.x - previous.x) < 0.075);
    previous = next;
  }
}
console.log('Passage geometry, camera, native flow and resource budget passed', { vertices });
