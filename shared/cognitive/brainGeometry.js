/** Deterministic illustrative anatomy. Display regions are not medical localizations. */
export const REGION_KEYS = Object.freeze(['focus', 'memory', 'mental_energy', 'stress_regulation', 'sleep_recovery', 'cognitive_resilience', 'lifestyle_protection', 'learning_capacity']);
export const REGION_ANCHORS = Object.freeze({
  focus: [-0.78, 0.52, 1.04], memory: [1.05, -0.34, 0.33],
  mental_energy: [0.69, 0.93, 0.28], stress_regulation: [-0.79, -0.42, 0.8],
  sleep_recovery: [0.45, -1.04, -1.08], cognitive_resilience: [-0.85, 0.4, -0.93],
  lifestyle_protection: [0.12, -1.55, -0.28], learning_capacity: [0.96, 0.47, -0.58],
});
export const GEOMETRY_LIMITS = Object.freeze({maxVertices: 75000, maxTriangles: 145000, maxFibers: 72, maxFiberPoints: 73});
export const SCENE_RESOURCE_BUDGET = Object.freeze({maxDrawCalls: 16, maxTotalVertices: 85000, maxDpr: 1.5});
export const clamp01 = value => Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;

function surface(name, sample, rows, columns) {
  const positions = new Float32Array((rows + 1) * (columns + 1) * 3);
  const indices = new Uint32Array(rows * columns * 6);
  let p = 0;
  for (let row = 0; row <= rows; row++) {
    for (let column = 0; column <= columns; column++) {
      const point = sample(Math.PI * row / rows, 2 * Math.PI * column / columns);
      positions.set(point, p); p += 3;
    }
  }
  let j = 0;
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const a = row * (columns + 1) + column, b = a + columns + 1;
      indices.set([a, b, a + 1, b, b + 1, a + 1], j); j += 6;
    }
  }
  return {name, positions, indices};
}

function cortexPoint(side, theta, phi) {
  const nx = Math.sin(theta) * Math.cos(phi), ny = Math.cos(theta), nz = Math.sin(theta) * Math.sin(phi);
  // Smooth gyroid contours form long meandering sulci with rounded banks.
  // The wavelength and broad cross-section are sampled by at least several vertices;
  // there is no high-frequency surface noise or alignment with mesh latitude.
  const wx = nx * 12.4 + .9 * Math.sin(2.4 * ny + 1.3 * nz) + side * .8;
  const wy = ny * 12.4 + .8 * Math.sin(2 * nx - 2 * nz);
  const wz = nz * 12.4 + 1.1 * Math.sin(1.7 * ny + 2.3 * nx);
  const field = Math.sin(wx) * Math.cos(wy) + Math.sin(wy) * Math.cos(wz) + Math.sin(wz) * Math.cos(wx);
  const fold = .058 - .119 / (1 + field * field / .55);
  const lateral = Math.max(0, nx);
  // A lower temporal bulge and the lateral sulcus break the ovoid side profile.
  const temporal = 0.10 * Math.exp(-Math.pow((ny + .42) / .3, 2)) * lateral;
  const lateralSulcus = 0.045 * Math.exp(-Math.pow((ny + .18 + .15 * nz) / .065, 2)) * lateral;
  const x = side * (0.018 + 0.045 * (nx + 1) + 1.06 * lateral + (fold + temporal - lateralSulcus) * lateral);
  const frontalWidth = 1 + 0.07 * nz;
  const y = 0.12 + ny * (1.1 + fold) - 0.13 * Math.max(0, -ny) * Math.max(0, -nz);
  const z = nz * (1.45 + fold) + 0.10 * Math.max(0, -ny);
  return [x * frontalWidth, y, z];
}

export function createBrainGeometry() {
  const parts = [-1, 1].map(side => surface(side < 0 ? 'left-hemisphere' : 'right-hemisphere', (t, p) => cortexPoint(side, t, p), 160, 192));
  for (const side of [-1, 1]) {
    parts.push(surface(side < 0 ? 'left-cerebellum' : 'right-cerebellum', (t, p) => {
      const ridge = 1 + 0.045 * Math.sin(t * 60 + 1.4 * Math.sin(p * 3));
      return [side * 0.34 + 0.48 * Math.sin(t) * Math.cos(p) * ridge, -0.98 + 0.43 * Math.cos(t) * ridge, -0.83 + 0.54 * Math.sin(t) * Math.sin(p) * ridge];
    }, 48, 64));
  }
  parts.push(surface('brainstem', (t, p) => {
    const fraction = t / Math.PI, cap = Math.min(1, Math.sin(t) * 9);
    const radius = (.18 - .09 * fraction) * cap;
    return [.035 * Math.sin(t) + radius * Math.cos(p), -.88 - fraction * .83, -.58 + fraction * .34 + .13 * Math.sin(t) + radius * Math.sin(p)];
  }, 24, 24));
  return parts;
}

/** Longitudinal bundles surround the landing camera; no decorative particle sphere. */
export function createAxonFibers() {
  return Array.from({length: 64}, (_, i) => {
    const points = new Float32Array(73 * 3);
    const angle = i * 2.3999632297, radius = 1.45 + (i % 9) * 0.21;
    for (let j = 0; j <= 72; j++) {
      const f = j / 72, taper = 0.36 + f * 0.9;
      points.set([
        Math.cos(angle + f * 0.28) * radius * taper + Math.sin(f * 7 + i) * 0.12,
        Math.sin(angle + f * 0.28) * radius * taper + Math.cos(f * 6 + i) * 0.12,
        0.7 + f * 14,
      ], j * 3);
    }
    return points;
  });
}

/** A single indexed surface: seven loose axon fascicles, with an open central passage.
 * Both ends continue beyond the view, so no spear tips point toward the cortex.
 */
export function createAxonTunnelGeometry() {
  const bundles = 7, strands = 6, rings = 41, sides = 6;
  const positions = new Float32Array(bundles * strands * rings * sides * 3);
  const colors = new Float32Array(positions.length);
  const indices = new Uint16Array(bundles * strands * (rings - 1) * sides * 6);
  const angles = [-.24, .53, 1.69, 2.45, 3.52, 4.4, 5.4];
  const pointAt = (bundle, strand, f) => {
    const angle = angles[bundle] + .78 * Math.sin(f * 2.8 + bundle * .27) + (strand % 3 - 1) * .064;
    const radius = 2.15 + 10 * (1 - f) ** 3 + 3 * f ** 6 + .19 * Math.sin(f * 6.2 + bundle) + Math.floor(strand / 3) * .18;
    return [Math.cos(angle) * radius + 1.05 * Math.sin(f * 3.6), Math.sin(angle) * radius * .87 + .42 * Math.sin(f * 4.2), -40 + f * 56];
  };
  let vertex = 0, index = 0;
  for (let bundle = 0; bundle < bundles; bundle++) for (let strand = 0; strand < strands; strand++) {
    const start = vertex;
    for (let ring = 0; ring < rings; ring++) {
      const f = ring / (rings - 1), point = pointAt(bundle, strand, f);
      const before = pointAt(bundle, strand, Math.max(0, f - .001)), after = pointAt(bundle, strand, Math.min(1, f + .001));
      const tangent = after.map((value, axis) => value - before[axis]);
      const length = Math.hypot(...tangent);
      const [tx, ty, tz] = tangent.map(value => value / length);
      const normalLength = Math.hypot(tz, tx), nx = tz / normalLength, nz = -tx / normalLength;
      const binormal = [ty * nz, tz * nx - tx * nz, -ty * nx];
      const thickness = (.082 + (strand % 3) * .018) * (.9 + .1 * Math.sin(f * Math.PI * 4 + strand));
      const shade = .6 + .23 * Math.sin(f * Math.PI) + (strand % 2) * .12;
      for (let side = 0; side < sides; side++) {
        const angle = side * Math.PI * 2 / sides, a = Math.cos(angle) * thickness, b = Math.sin(angle) * thickness;
        positions.set([point[0] + nx * a + binormal[0] * b, point[1] + binormal[1] * b, point[2] + nz * a + binormal[2] * b], vertex * 3);
        colors.set([shade * .81, shade * .88, shade * .85], vertex * 3);
        vertex++;
      }
    }
    for (let ring = 0; ring < rings - 1; ring++) for (let side = 0; side < sides; side++) {
      const a = start + ring * sides + side, b = start + ring * sides + (side + 1) % sides;
      indices.set([a, b, a + sides, b, b + sides, a + sides], index); index += 6;
    }
  }
  return {name: 'axon-passage', positions, colors, indices};
}

/** Display associations only; these curves do not represent measured neural traffic. */
export function createCorticalConnections() {
  const pairs = [['focus', 'mental_energy'], ['focus', 'stress_regulation'], ['focus', 'memory'], ['mental_energy', 'learning_capacity'], ['memory', 'learning_capacity'], ['learning_capacity', 'cognitive_resilience'], ['cognitive_resilience', 'sleep_recovery'], ['sleep_recovery', 'lifestyle_protection']];
  return pairs.map(([from, to]) => {
    const a = REGION_ANCHORS[from], b = REGION_ANCHORS[to];
    const mid = a.map((v, i) => (v + b[i]) / 2);
    const length = Math.hypot(...mid) || 1;
    const lift = Math.hypot(...a.map((v, i) => v - b[i])) * .3;
    const control = mid.map(v => v + v / length * lift);
    const points = new Float32Array(33 * 3);
    for (let i = 0; i <= 32; i++) {
      const t = i / 32;
      points.set(a.map((v, axis) => (1 - t) ** 2 * v + 2 * (1 - t) * t * control[axis] + t * t * b[axis]), i * 3);
    }
    return {from, to, points};
  });
}

export function geometryStats(parts = createBrainGeometry()) {
  const bounds = {min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity]};
  let vertices = 0, triangles = 0;
  for (const part of parts) {
    vertices += part.positions.length / 3; triangles += part.indices.length / 3;
    for (let i = 0; i < part.positions.length; i++) {
      const axis = i % 3;
      bounds.min[axis] = Math.min(bounds.min[axis], part.positions[i]);
      bounds.max[axis] = Math.max(bounds.max[axis], part.positions[i]);
    }
  }
  return {vertices, triangles, bounds};
}

export function cameraPose(progress, mode = 'landing', view = 'threequarter', aspect = 1.6) {
  const p = clamp01(progress), scale = aspect < 0.8 ? 1.28 : 1;
  if (mode === 'workspace') return {position: [0, 0.06, 5.05 * scale], target: [0, -0.12, 0], rotation: view === 'front' ? [0, 0, 0] : view === 'side' ? [0, -Math.PI / 2, 0] : [0.08, -0.84, 0]};
  // Travel along the open aperture, then gently turn toward the revealed anatomy.
  const travel = clamp01(p / .88), eased = travel ** 3 * (travel * (travel * 6 - 15) + 10);
  const settle = clamp01((p - .46) / .46), framed = settle ** 3 * (settle * (settle * 6 - 15) + 10);
  return {position: [.42 * Math.sin(eased * Math.PI) - .12 * framed, .18 + .2 * Math.sin(eased * Math.PI), (11.4 - 5.5 * eased) * scale], target: [.45 * (1 - framed), -.05 - .1 * framed, 0], rotation: [0.04 * framed, -0.62 * framed, 0]};
}
