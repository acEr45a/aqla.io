// All colors in the materials are authored for the final sRGB canvas.
// The lights are illustrative, with no connection to a user's records.
const sheenField = /* glsl */`
uniform vec3 sheen;
float pointerLight() {
  vec2 delta = gl_FragCoord.xy * sheen.z - sheen.xy;
  delta.x += .32 * delta.y;
  delta.y *= .78;
  return sheen.z > 0. ? exp(-58. * dot(delta, delta)) : 0.;
}
`;

export const cortexVertex = /* glsl */`
varying vec3 vPosition, vNormal, vEye;
void main() {
  vec4 viewPoint = modelViewMatrix * vec4(position, 1.);
  vEye = -viewPoint.xyz;
  vNormal = normalMatrix * normal;
  vPosition = position;
  gl_Position = projectionMatrix * viewPoint;
}
`;

export const cortexFragment = /* glsl */`
${sheenField}
uniform float time, passage;
uniform vec3 anchor;
varying vec3 vPosition, vNormal, vEye;
void main() {
  vec3 eye = normalize(vEye);
  vec3 N = normalize(vNormal) * (gl_FrontFacing ? 1. : -1.);
  vec3 p = vPosition;
  float front = clamp(dot(N, eye), 0., 1.);
  vec3 key = normalize(vec3(-.55, .84, .26));
  float diffuse = max(0., dot(N, key));
  float light = smoothstep(-1.4, 1.28, p.y);
  float edge = pow(1. - front, 2.7);
  float glint = pow(max(0.,dot(reflect(-key,N),eye)), 18.);
  float back = max(0.,dot(N,normalize(vec3(.7,.25,-.27))));
  vec3 color = vec3(.028,.064,.074) + vec3(.176,.227,.208) * (.36 + diffuse) * (.5 + light);
  color += vec3(.15,.23,.245) * back + vec3(.38,.44,.414) * glint * light;
  color += vec3(.67,.82,.75) * edge * (.38 + .41 * light);
  // Subsurface light between the folds and at the center seam.
  float seam = exp(-13. * abs(p.x)) * smoothstep(-1.15, -.36, p.y);
  color += vec3(.87,.94,.54) * seam * (.23 - .18 * passage);
  float radius = length(p - anchor);
  float activity = exp(-2.2 * radius * radius);
  vec3 lime = vec3(.73,.94,.23);
  color += lime * activity * (.28 + .41 * edge) * passage;
  vec3 q = p * 9.;
  float field = sin(q.x + sin(q.y)) + cos(q.y + sin(q.z)) + sin(q.z + cos(q.x));
  float branches = 1. - smoothstep(.0, max(.033, fwidth(field) * 1.1), abs(field));
  float impulse = pow(.5 + .5 * sin(3.*p.x + 2.*p.z - time * 1.32), 6.);
  float ring = pow(.5 + .5*cos(radius * 15. - time * 2.2), 8.);
  float crossField = sin(q.y*1.9 - q.z*.52) + cos(q.x*1.82 + q.z*.75);
  float junction = exp(-22.*(field*field + crossField*crossField));
  float filament = branches * (.09 + .13 * impulse + activity * passage * (.55 + .75*ring));
  color += mix(vec3(.70,.81,.58), lime, passage) * (filament + junction * (.28 + 1.7*activity*passage));
  color += vec3(.88,.96,.53)*junction*pow(junction,2.) * (.24+.74*activity*passage);
  color += vec3(.31,.284,.12) * pow(max(0., -N.y), 4.) * (1. - .7 * passage);
  // Sculpt a grazing reflection on the ridges. Limit the lift to each
  // channel's remaining headroom, particularly around the selected region.
  float ridge = max(0., dot(N, normalize(eye + vec3(-.48,.62,.35))));
  float sheenStrength = pointerLight() * (.12 + .55 * pow(ridge, 9.) + .24 * edge);
  vec3 sheenTint = mix(vec3(.74,1.,.91), vec3(.94,1.,.49), activity * passage);
  color += max(vec3(0.), vec3(.97) - color) * sheenTint * sheenStrength;
  gl_FragColor = vec4(color,1.);
}
`;

export const axonVertex = /* glsl */`
attribute vec4 strand;
attribute vec3 tangent;
uniform float time, passage, pixelSize;
varying vec4 vLine;
varying float vFade;
void main() {
  float t = strand.x, rand = strand.z;
  vec3 p = position;
  p.y += .088*sin(6.28*rand + time*.41 + 6.*t);
  vec4 mv = modelViewMatrix * vec4(p, 1.);
  vec3 d = mat3(modelViewMatrix) * tangent;
  vec2 normal = normalize(vec2(-d.y,d.x) + vec2(.000001));
  float width = (.014 + .028 * rand * rand + .075 * strand.w) * (.44 + 2.85*t*t);
  mv.xy += normal * strand.y * max(width, -mv.z * pixelSize);
  gl_Position = projectionMatrix * mv;
  vLine = strand;
  vFade = smoothstep(.55,3.,-mv.z) * (1. - smoothstep(.26,.95,passage));
}
`;

export const axonFragment = /* glsl */`
${sheenField}
uniform float time;
varying vec4 vLine;
varying float vFade;
void main() {
  float t = vLine.x, rand = vLine.z;
  float u = abs(vLine.y);
  float phase = fract(t * 1.48 + time * (.095 + .065 * rand) + 4.82 * rand);
  float trail = exp(-abs(phase - .37) * 24.);
  float pulse = exp(-abs(phase - .37) * 125.);
  float core = 1. - smoothstep(0.,.21,u);
  float haze = pow(1. - min(1., u),3.);
  float strength = .19 + rand * .5;
  vec3 color = mix(vec3(.44,.71,.69),vec3(.88,.9,.64),rand);
  color += vec3(.67,.93,.12) * (trail + pulse * 2.5);
  float intensity = (core*.77 + haze*.34) * strength + haze * trail;
  color += vec3(.49,.68,.42) * pointerLight() * (1. - pulse) * (.44 + .56 * core);
  gl_FragColor = vec4(color, vFade * intensity);
}
`;

export const moteVertex = /* glsl */`
attribute vec3 seed;
uniform float time, passage, resolution;
varying float vStrength, vNode;
void main() {
  vec3 p = position;
  float wave = time*(.36 + seed.x) + seed.y*32.;
  p.y += mix(.15 * sin(wave), .062*sin(6.28*seed.x + time*.41 + 6.*length(p)*.092), seed.z);
  p.x += .082 * cos(wave) * (1.-seed.z);
  vec4 mv = modelViewMatrix * vec4(p, 1.);
  gl_Position = projectionMatrix * mv;
  vNode = seed.z;
  vStrength = (.6 + .38 * sin(wave)) * (.35 + seed.y*.65) * smoothstep(.15,2.,-mv.z);
  vStrength *= (1. - smoothstep(.4,.98,passage) * (.73 + .27*seed.z));
  float radius = mix(.013 + .085*pow(seed.y,6.), .06 + .24*pow(seed.y,3.),seed.z);
  gl_PointSize = clamp(resolution * radius / max(1.,-mv.z), 1., 88.);
}
`;

export const moteFragment = /* glsl */`
varying float vStrength, vNode;
void main() {
  float d = length(gl_PointCoord - .5) * 2.;
  float haze = pow(max(0.,1. - d), 3.);
  float core = (1. - smoothstep(.0,.18,d));
  vec3 color = mix(vec3(.74,.88,.82),vec3(.77,1.,.28),vNode);
  gl_FragColor = vec4(color + vec3(.38,.31,.58)*core, vStrength * (haze*.8 + core));
}
`;
