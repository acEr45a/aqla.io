import assert from 'node:assert/strict';
import { countryFeatures, countryName, containsCountryPoint, syntheticCountryPoints } from '../shared/pulse/countries.js';

// Independent ray crossing oracle, unwrapped around the query longitude. It
// intentionally does not import the implementation's polygon helpers.
function oracleRing(point, ring) {
  const unwrapped = [];
  const polar = ring.some(([, latitude]) => Math.abs(latitude) > 89.99);
  let previous = ring[0][0];
  for (const [raw, latitude] of ring) {
    let longitude = raw;
    while (!polar && longitude - previous > 180) longitude -= 360;
    while (!polar && longitude - previous < -180) longitude += 360;
    previous = longitude; unwrapped.push([longitude, latitude]);
  }
  const xValues = unwrapped.map(p => p[0]);
  const center = (Math.min(...xValues) + Math.max(...xValues)) / 2;
  const x = point.longitude + Math.round((center - point.longitude) / 360) * 360;
  let crossings = 0;
  for (let i = 1; i < unwrapped.length; i++) {
    const [ax, ay] = unwrapped[i - 1], [bx, by] = unwrapped[i];
    if ((ay > point.latitude) !== (by > point.latitude) && x < ax + (bx - ax) * (point.latitude - ay) / (by - ay)) crossings++;
  }
  return crossings % 2 === 1;
}
function oracle(code, point) {
  return countryFeatures.features.filter(feature => feature.properties.countryCode === code).some(feature => {
    const polygons = feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates;
    return polygons.some(rings => oracleRing(point, rings[0]) && !rings.slice(1).some(ring => oracleRing(point, ring)));
  });
}

assert.equal(countryFeatures.type, 'FeatureCollection');
assert.equal(countryFeatures.features.length, 258, 'Full pinned official feature inventory must remain');
const codes = [...new Set(countryFeatures.features.map(feature => feature.properties.countryCode).filter(Boolean))];
assert.equal(codes.length, 239);
assert.equal(countryName('OM'), 'Oman');
assert.equal(countryName('MC'), 'Monaco');
assert.equal(countryName('ZZ'), 'ZZ');
assert.deepEqual(syntheticCountryPoints('ZZ', 10), []);
for (const count of [0, -1, NaN, Infinity]) assert.deepEqual(syntheticCountryPoints('OM', count), []);
assert.equal(syntheticCountryPoints('OM', 3.8).length, 3);
const samples = ['OM', 'US', 'CA', 'BR', 'RU', 'FJ', 'ID', 'NZ', 'MV', 'MC', 'VA', 'SG', 'KI', 'AQ'];
for (const code of samples) {
  const points = syntheticCountryPoints(code, 100);
  assert.equal(points.length, 100, code);
  assert.deepEqual(points, syntheticCountryPoints(code, 100), `Determinism ${code}`);
  assert.deepEqual(points.slice(0, 10), syntheticCountryPoints(code, 10), `Stable prefix ${code}`);
  for (const point of points) {
    assert.ok(point.latitude >= -90 && point.latitude <= 90 && point.longitude >= -180 && point.longitude <= 180);
    assert.ok(oracle(code, point), `Independent land containment ${code} ${JSON.stringify(point)}`);
    assert.ok(containsCountryPoint(code, point));
  }
}
// Test every mapped microstate/territory, rather than silently omitting difficult geometries.
for (const code of codes) for (const point of syntheticCountryPoints(code, 3)) assert.ok(oracle(code, point), `All mapped countries ${code}`);
assert.ok(containsCountryPoint('OM', { latitude: 23.58, longitude: 58.4 }), 'Muscat positive control');
assert.ok(!containsCountryPoint('OM', { latitude: 0, longitude: 0 }), 'Ocean negative control');
assert.ok(!containsCountryPoint('OM', { latitude: 48.85, longitude: 2.35 }), 'Wrong country negative control');
assert.ok(!containsCountryPoint('OM', { latitude: NaN, longitude: 58 }));
assert.ok(!oracle('OM', { latitude: 58.4, longitude: 23.58 }), 'Swapped coordinate negative control');
assert.ok(containsCountryPoint('LS', { latitude: -29.5, longitude: 28.2 }), 'Enclave positive control');
assert.ok(!containsCountryPoint('ZA', { latitude: -29.5, longitude: 28.2 }), 'Country hole negative control');
const fiji = syntheticCountryPoints('FJ', 600);
assert.ok(fiji.some(p => p.longitude > 175) && fiji.some(p => p.longitude < -175), 'Dateline islands on both sides');
const indonesia = syntheticCountryPoints('ID', 600);
assert.ok(indonesia.some(p => p.longitude < 105) && indonesia.some(p => p.longitude > 130), 'Multipolygon spread');
const land = syntheticCountryPoints('OM', 50);
assert.equal(new Set(land.map(point => `${point.latitude},${point.longitude}`)).size, 50, 'Distinct lights');
console.log('PULSE_GEOMETRY_TESTS_PASSED');
