import world from './world-lowres.json' with { type: 'json' };

/** Natural Earth coordinates are always [longitude, latitude]. */
export const countryFeatures = world;
const byCode = new Map();
for (const feature of world.features) {
  const code = feature.properties.countryCode;
  if (code) {
    const existing = byCode.get(code);
    if (existing) existing.push(feature);
    else byCode.set(code, [feature]);
  }
}

export function countryName(code) {
  return byCode.get(String(code).toUpperCase())?.[0]?.properties.name || String(code || 'Unknown country');
}

export function normalizeLongitude(longitude) {
  return ((longitude + 180) % 360 + 360) % 360 - 180;
}

function unwrapRing(ring) {
  // Polar caps are already cut at ±180 in GeoJSON. Unwrapping their
  // pole-closing edge would turn a closed cap into a spiral.
  if (ring.some(point => Math.abs(point[1]) >= 89.99) &&
      Math.max(...ring.map(point => point[0])) - Math.min(...ring.map(point => point[0])) >= 359.99) return ring.map(point => [...point]);
  let previous = ring[0][0];
  return ring.map(([longitude, latitude]) => {
    while (longitude - previous > 180) longitude -= 360;
    while (longitude - previous < -180) longitude += 360;
    previous = longitude;
    return [longitude, latitude];
  });
}

function inRing(longitude, latitude, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if ((yi > latitude) !== (yj > latitude) && longitude < (xj - xi) * (latitude - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

const prepared = new Map();
function polygonsFor(code) {
  if (prepared.has(code)) return prepared.get(code);
  const polygons = (byCode.get(code) || []).flatMap(feature =>
    feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates
  ).map(rings => {
    const unwrapped = rings.map(unwrapRing);
    const outer = unwrapped[0];
    const xs = outer.map(point => point[0]);
    const ys = outer.map(point => point[1]);
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const minY = Math.min(...ys), maxY = Math.max(...ys);
    // Shift hole rings into the same longitude interval as their exterior.
    const center = (minX + maxX) / 2;
    for (const hole of unwrapped.slice(1)) {
      const shift = Math.round((center - hole[0][0]) / 360) * 360;
      for (const point of hole) point[0] += shift;
    }
    return { rings: unwrapped, minX, maxX, minY, maxY, center,
      weight: Math.max(1e-12, (maxX - minX) * (Math.sin(maxY * Math.PI / 180) - Math.sin(minY * Math.PI / 180))) };
  });
  prepared.set(code, polygons);
  return polygons;
}

function inPolygon(longitude, latitude, polygon) {
  longitude += Math.round((polygon.center - longitude) / 360) * 360;
  return latitude >= polygon.minY && latitude <= polygon.maxY && inRing(longitude, latitude, polygon.rings[0]) &&
    !polygon.rings.slice(1).some(ring => inRing(longitude, latitude, ring));
}

export function containsCountryPoint(code, point) {
  if (!Number.isFinite(point?.latitude) || !Number.isFinite(point?.longitude)) return false;
  return polygonsFor(String(code).toUpperCase()).some(polygon => inPolygon(point.longitude, point.latitude, polygon));
}

// A scan-line interior witness guarantees progress even for long, thin islands.
function interiorWitness(polygon, random) {
  const ys = [...new Set(polygon.rings[0].map(point => point[1]))].sort((a, b) => a - b);
  const offset = Math.floor(random() * Math.max(1, ys.length - 1));
  for (let k = 0; k < ys.length - 1; k++) {
    const i = (offset + k) % (ys.length - 1);
    const latitude = (ys[i] + ys[i + 1]) / 2;
    const intersections = [];
    for (const ring of polygon.rings) {
      for (let a = 0, b = ring.length - 1; a < ring.length; b = a++) {
        const [x1, y1] = ring[a], [x2, y2] = ring[b];
        if ((y1 > latitude) !== (y2 > latitude)) intersections.push(x1 + (latitude - y1) * (x2 - x1) / (y2 - y1));
      }
    }
    intersections.sort((a, b) => a - b);
    for (let j = 0; j + 1 < intersections.length; j++) {
      const longitude = (intersections[j] + intersections[j + 1]) / 2;
      if (inPolygon(longitude, latitude, polygon)) return { latitude, longitude: normalizeLongitude(longitude) };
    }
  }
  return null;
}

/** Synthetic display positions, never member locations. Stable for a country/count. */
export function syntheticCountryPoints(code, count) {
  code = String(code).toUpperCase();
  if (!Number.isFinite(count) || count <= 0) return [];
  count = Math.floor(count);
  const polygons = polygonsFor(code);
  if (!polygons.length) return [];
  let seed = 2166136261;
  for (const character of code) seed = Math.imul(seed ^ character.charCodeAt(0), 16777619);
  const random = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) / 4294967296; };
  const weight = polygons.reduce((sum, polygon) => sum + polygon.weight, 0);
  const points = [];
  for (let i = 0; i < count; i++) {
    let target = random() * weight;
    let polygon = polygons[polygons.length - 1];
    for (const candidate of polygons) { target -= candidate.weight; if (target <= 0) { polygon = candidate; break; } }
    let point = null;
    for (let attempt = 0; attempt < 512; attempt++) {
      const longitude = polygon.minX + random() * (polygon.maxX - polygon.minX);
      const sinMin = Math.sin(polygon.minY * Math.PI / 180);
      const sinMax = Math.sin(polygon.maxY * Math.PI / 180);
      const latitude = Math.asin(sinMin + random() * (sinMax - sinMin)) * 180 / Math.PI;
      if (inPolygon(longitude, latitude, polygon)) { point = { latitude, longitude: normalizeLongitude(longitude) }; break; }
    }
    if (!point) point = interiorWitness(polygon, random);
    if (!point) throw new Error(`No interior geometry for ${code}`);
    points.push(point);
  }
  return points;
}
