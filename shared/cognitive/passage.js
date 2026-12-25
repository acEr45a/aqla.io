import { clamp01 } from './brainGeometry.js';

// The camera faces -Z. A native-flow viewport contains only the illustration.
// On desktop its lower half is reserved for the headline at the tunnel mouth.
export function passagePose(progress, aspect, native = false) {
  const t = native ? 0 : clamp01(progress);
  const ratio = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  const end = Math.max(5.95, 8.8 / ratio + 0.36);
  const z = native ? Math.max(5.95, 4.8 / ratio) : 10.1 + (end - 10.1) * t;
  const span = 2 * z * Math.tan(39 * Math.PI / 360);
  const shift = t * t * (3 - 2 * t);
  return {
    z, x: native ? 0 : span * Math.min(0.213 * ratio, 0.52) * shift,
    y: native ? 0.13 : span * (0.215 - 0.187 * shift) + 0.105,
    pitch: 0.04 - 0.12 * t, yaw: -0.035 + 0.18 * t,
  };
}

// Index two sides of a strand. The shader offsets them in view space. The
// centerline, phase and tangent are shared by the filament and its pulse.
export function createPassage() {
  const positions = [], tangents = [], strands = [], indices = [];
  const motes = [], seeds = [];
  let key = 617;
  const random = () => {
    key = Math.imul(key, 1664525) + 1013904223 >>> 0;
    return key / 4294967296;
  };
  const steps = 56;
  // Start and end heights relative to the brain, height at the bend,
  // spread at the edge, then number of individual fibers.
  const bands = [
    [0.52, 3.8, -0.81, 3.6, 7],
    [0.22, 0.35, -1.24, 7.5, 12],
    [-0.42, -2.5, 1.78, 8.9, 8],
    [-0.82, -3.6, -1.12, 7.4, 13],
    [-1.05, -5.2, -1.36, 5.2, 8],
  ];
  for (const side of [-1, 1]) {
    for (const [y, end, bend, reach, count] of bands) {
      const offset = random() * 2;
      for (let i = 0; i < count; i++) {
        const seed = random(), channel = (i / count - 0.5) * 2;
        const phase = seed * 6.28, height = y + channel * 0.34;
        const depth = 6.2 + 3.25 * random();
        const base = positions.length / 3;
        const path = t => {
          const weave = Math.sin(t * 13 + phase) * (0.07 + 0.12 * t);
          const turn = Math.sin(t * 5 + offset);
          const x = 0.34 + reach * (t * 0.86 + t * t * 0.14) + weave;
          const v = height + t * (end - y + channel * 0.7) +
            Math.sin(2.6 * Math.PI * t) * bend * 0.5 + turn * channel * 0.34 + weave;
          return [side * x, v, t * t * depth + turn * 0.4 + (seed - 0.62) * 1.2];
        };
        for (let j = 0; j <= steps; j++) {
          const t = j / steps;
          const point = path(t), past = path(t - 0.001), next = path(t + 0.001);
          for (const edge of [-1, 1]) {
            positions.push(...point);
            tangents.push(next[0] - past[0], next[1] - past[1], next[2] - past[2]);
            strands.push(t, edge, seed, i === 0 ? 1 : 0);
          }
          if (j === steps) continue;
          const a = base + j * 2;
          indices.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
        }
        for (let k = 0; k < 3; k++) {
          motes.push(...path(0.12 + random() * 0.7));
          seeds.push(seed, random(), 1);
        }
      }
    }
  }
  for (let i = 0; i < 640; i++) {
    motes.push((random() - 0.5) * 15, (random() - 0.55) * 8, random() * 9 - 2.8);
    seeds.push(random(), random(), 0);
  }
  return {
    positions: new Float32Array(positions), tangents: new Float32Array(tangents),
    strands: new Float32Array(strands), indices: new Uint16Array(indices),
    motes: new Float32Array(motes), seeds: new Float32Array(seeds),
  };
}
