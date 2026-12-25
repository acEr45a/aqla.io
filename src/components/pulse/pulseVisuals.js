import { countryFeatures, syntheticCountryPoints } from '../../../shared/pulse/countries.js';

export const PULSE_COLORS = { ocean: '#19262B', coast: '#89A89A', light: '#C9F24E', atmosphere: '#89A89A' };
export const EMPTY_PULSE_ITEMS = Object.freeze([]);
export const globePoint = (latitude, longitude, radius = 1) => {
  const phi = latitude * Math.PI / 180, theta = longitude * Math.PI / 180;
  return [radius * Math.cos(phi) * Math.sin(theta), radius * Math.sin(phi), radius * Math.cos(phi) * Math.cos(theta)];
};
export function aggregateLights(countries) {
  const counts = new Map();
  for (const item of countries) {
    if (typeof item?.countryCode !== 'string' || !Number.isSafeInteger(item.count) || item.count <= 0) continue;
    const code = item.countryCode.toUpperCase();
    counts.set(code, (counts.get(code) || 0) + item.count);
  }
  return [...counts].flatMap(([countryCode, count]) => syntheticCountryPoints(countryCode, count).map(point => ({ ...point, countryCode })));
}
export function geometryRings(feature) {
  return feature.geometry.type === 'Polygon' ? feature.geometry.coordinates : feature.geometry.coordinates.flat();
}
export const coastFeatures = countryFeatures.features;
export function flatPath(feature) {
  // Split the seam instead of drawing a line across the entire Pacific.
  return geometryRings(feature).map(ring => {
    let path = '', previous = null;
    for (const [longitude, latitude] of ring) {
      const x = longitude + 180, y = 90 - latitude;
      path += `${previous === null || Math.abs(longitude - previous) > 180 ? 'M' : 'L'}${x.toFixed(3)},${y.toFixed(3)}`;
      previous = longitude;
    }
    return path;
  }).join('');
}
