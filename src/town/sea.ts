/**
 * The harbor's water: a faceted low-poly sea whose waves roll in toward the quay, with foam where they break on the
 * quay edge, foam round each boat's hull and pale crests on the tallest swells.
 *
 * The waves are one formula, kept here twice: in TypeScript (`seaHeight`, for the boats and buoys riding them) and in
 * GLSL (written out from the same numbers by `waveGlsl`, for the water's surface), so a boat always sits on the wave
 * that is drawn under it.
 */
import * as THREE from 'three';

/** The height of calm water, in town space. */
export const SEA_LEVEL = -0.55;

/** One train of waves: which way it rolls (a unit vector in x, z), how long and tall it is, and how fast it moves. */
export interface Wave {
  dir: [number, number];
  length: number;
  height: number;
  /** Metres a second. */
  speed: number;
  phase: number;
}

const unit = (x: number, z: number): [number, number] => {
  const l = Math.hypot(x, z);
  return [x / l, z / l];
};

/**
 * The swell rolls in from the open sea toward the quay (+z); smaller trains cross it, so the facets keep changing
 * shape instead of marching in lines.
 */
export const WAVES: Wave[] = [
  { dir: unit(0.2, 1), length: 15, height: 0.16, speed: 2.4, phase: 0 },
  { dir: unit(-0.55, 1), length: 8.5, height: 0.1, speed: 1.8, phase: 1.7 },
  { dir: unit(1, 0.35), length: 4.6, height: 0.065, speed: 1.3, phase: 4.1 },
  { dir: unit(-1, -0.3), length: 2.7, height: 0.04, speed: 1.0, phase: 2.3 },
];

/** The tallest the water can stand above `SEA_LEVEL` far from the quay. */
export const MAX_RISE = WAVES.reduce((s, w) => s + w.height, 0) * 2;

/** How far out (metres from the quay) the sea grows from harbor-calm to open swell. */
const OPEN = 50;
/** Share of the open-sea wave height that reaches the quay wall. */
const CALM = 0.5;

/** How tall the waves are `away` metres out from the quay, as a share of the open sea's (CALM at the wall, 2 far out). */
export function waveScale(away: number): number {
  const s = Math.min(1, Math.max(0, away / OPEN));
  return CALM + (2 - CALM) * s * s * (3 - 2 * s);
}
const waveScaleSlope = (away: number): number => {
  const s = Math.min(1, Math.max(0, away / OPEN));
  return away <= 0 || away >= OPEN ? 0 : ((2 - CALM) * 6 * s * (1 - s)) / OPEN;
};

/** The water's height above `SEA_LEVEL` at (x, z), `t` seconds in, with the quay's edge at z = `waterline`. */
export function seaHeight(x: number, z: number, t: number, waterline: number): number {
  return waveScale(waterline - z) * rawHeight(x, z, t);
}

function rawHeight(x: number, z: number, t: number): number {
  let h = 0;
  for (const w of WAVES) {
    const k = (2 * Math.PI) / w.length;
    h += w.height * Math.sin(k * (w.dir[0] * x + w.dir[1] * z - w.speed * t) + w.phase);
  }
  return h;
}

/** How steeply the water slopes at (x, z): its rise per metre along x and along z. */
export function seaSlope(x: number, z: number, t: number, waterline: number): [number, number] {
  let dx = 0;
  let dz = 0;
  for (const w of WAVES) {
    const k = (2 * Math.PI) / w.length;
    const c = w.height * k * Math.cos(k * (w.dir[0] * x + w.dir[1] * z - w.speed * t) + w.phase);
    dx += c * w.dir[0];
    dz += c * w.dir[1];
  }
  const away = waterline - z;
  const s = waveScale(away);
  // the waves grow toward the open sea (-z), so the slope of the scale counts against z
  return [s * dx, s * dz - waveScaleSlope(away) * rawHeight(x, z, t)];
}

/**
 * How a floating thing sits on the water: the hull's four ends are put on the waves and the hull settles between
 * them, so a long boat rides out the short chop and only lifts to the long swell. `bow` and `side` are unit vectors
 * along and across the hull (in x, z); `length` and `beam` are its size in metres.
 */
export function ride(
  at: [number, number],
  bow: [number, number],
  length: number,
  beam: number,
  t: number,
  waterline: number,
): { rise: number; pitch: number; roll: number } {
  const side: [number, number] = [-bow[1], bow[0]];
  const h = (along: number, across: number) =>
    seaHeight(at[0] + bow[0] * along + side[0] * across, at[1] + bow[1] * along + side[1] * across, t, waterline);
  const fore = h(length / 2, 0);
  const aft = h(-length / 2, 0);
  const port = h(0, beam / 2);
  const star = h(0, -beam / 2);
  return {
    rise: (fore + aft + port + star) / 4,
    pitch: Math.atan2(fore - aft, length),
    roll: Math.atan2(port - star, beam),
  };
}

/**
 * The sea's surface as a flat grid in town space (y = 0), from x0 to x1 and from just under the quay edge out to
 * `depth` metres. The rows are close near the quay, where the camera looks down on the water, and spread out toward
 * the horizon; every point is nudged a little so the facets come out uneven, like Guha's low-poly art.
 */
export function seaGeometry(x0: number, x1: number, waterline: number, depth: number): THREE.BufferGeometry {
  const rows: number[] = [];
  for (let away = -0.6; away < depth; away += 0.75 + away * 0.07) rows.push(away);
  rows.push(depth);
  const step = 1.5;
  const cols = Math.ceil((x1 - x0) / step);
  const pos: number[] = [];
  const nudge = (i: number, j: number, salt: number) => {
    const s = Math.sin(i * 127.1 + j * 311.7 + salt) * 43758.5453;
    return s - Math.floor(s) - 0.5;
  };
  for (let r = 0; r < rows.length; r++) {
    const gap = r === 0 || r === rows.length - 1 ? 0 : Math.min(rows[r] - rows[r - 1], rows[r + 1] - rows[r]);
    for (let c = 0; c <= cols; c++) {
      const edge = c === 0 || c === cols;
      const x = x0 + c * step + (edge ? 0 : nudge(r, c, 1) * step * 0.3);
      const z = waterline - rows[r] - nudge(r, c, 2) * gap * 0.3;
      pos.push(x, 0, z);
    }
  }
  const index: number[] = [];
  const w = cols + 1;
  for (let r = 0; r < rows.length - 1; r++)
    for (let c = 0; c < cols; c++) {
      const a = r * w + c;
      // alternate the diagonal so the triangles don't all lean one way
      if ((r + c) % 2) index.push(a, a + 1, a + w, a + 1, a + w + 1, a + w);
      else index.push(a, a + w + 1, a + w, a, a + 1, a + w + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  return g;
}

/** How much steeper than the real slope the facets are shaded, how strongly, and which way the shading light leans. */
const TILT = 7;
const SHADE = 0.55;
const LIGHT: [number, number] = [-0.45, 0.6];

/** The most boats whose hulls the water draws foam round. */
export const MAX_BOATS = 12;

/** Where a boat sits on the water, for its ring of foam: centre (x, z), which way the bow points and the hull's size. */
export interface Footprint {
  at: [number, number];
  /** Unit vector along the hull toward the bow. */
  bow: [number, number];
  length: number;
  beam: number;
}

/** Where on the water a built boat sits, read from its root's place in the scene (call after the scene is laid out). */
export function footprint(root: THREE.Object3D, length: number, beam: number): Footprint {
  root.updateWorldMatrix(true, false);
  const c = new THREE.Vector3().setFromMatrixPosition(root.matrixWorld);
  const bow = new THREE.Vector3(1, 0, 0).transformDirection(root.matrixWorld);
  const k = new THREE.Vector3().setFromMatrixScale(root.matrixWorld).x;
  return { at: [c.x, c.z], bow: unit(bow.x, bow.z), length: length * k, beam: beam * k };
}

const f = (n: number) => (Number.isInteger(n) ? n.toFixed(1) : String(n));

/** The waves as GLSL: `seaHeight(vec2 p, float t)`, the same sum as `seaHeight` above. */
export function waveGlsl(): string {
  const terms = WAVES.map((w) => {
    const k = (2 * Math.PI) / w.length;
    return `  h += ${f(w.height)} * sin(${f(k)} * (dot(vec2(${f(w.dir[0])}, ${f(w.dir[1])}), p) - ${f(w.speed)} * t) + ${f(w.phase)});`;
  });
  return [
    'uniform float uTime;',
    'uniform float uWaterline;',
    'float seaScale(float away) {',
    `  float s = clamp(away / ${f(OPEN)}, 0.0, 1.0);`,
    `  return ${f(CALM)} + ${f(2 - CALM)} * s * s * (3.0 - 2.0 * s);`,
    '}',
    'float seaHeight(vec2 p, float t) {',
    '  float h = 0.0;',
    ...terms,
    '  return seaScale(uWaterline - p.y) * h;',
    '}',
  ].join('\n');
}

const VERTEX_HEAD = `${waveGlsl()}
varying vec3 vSea;
`;
const VERTEX_BODY = `vec3 transformed = vec3(position);
float seaH = seaHeight(position.xz, uTime);
transformed.y = ${f(SEA_LEVEL)} + seaH;
vSea = vec3(position.x, position.z, seaH);`;

const FRAGMENT_HEAD = `uniform float uTime;
uniform float uWaterline;
uniform float uDaylight;
uniform vec3 uFoam;
uniform vec4 uBoatAt[${MAX_BOATS}];
uniform vec2 uBoatSize[${MAX_BOATS}];
uniform int uBoats;
varying vec3 vSea;
`;

/*
 * Foam, in three kinds, each cut hard (no soft edges) to keep the flat, painted look:
 *  - the crest of each tall swell turns pale;
 *  - where the water meets the quay it breaks into a ragged band that swells and shrinks as each wave comes in,
 *    with a second line rolling in from further out and fading on the way;
 *  - a broken ring round each boat's hull, which laps in and out with the water.
 */
const FRAGMENT_BODY = `#include <color_fragment>
{
  float away = uWaterline - vSea.y;
  float scale = ${f(CALM)} + ${f(2 - CALM)} * smoothstep(0.0, ${f(OPEN)}, away);
  float lift = vSea.z / (${f(MAX_RISE / 2)} * scale);
  // each facet is shaded by how it leans (the slope drawn steeper than it is, so the low swell still reads as waves):
  // faces turned to the light are pale, the backs of the waves dark, the troughs a little deeper in colour
  vec3 P = vec3(vSea.x, vSea.z * ${f(TILT)}, vSea.y);
  vec3 n = normalize(cross(dFdx(P), dFdy(P)));
  n *= sign(n.y);
  float lean = dot(n.xz, vec2(${f(LIGHT[0])}, ${f(LIGHT[1])}));
  diffuseColor.rgb *= (1.0 + ${f(SHADE)} * lean) * (0.92 + 0.14 * lift);
  float x = vSea.x;
  // white caps: only the tops of the tallest crests, broken up so they come and go
  float caps = step(0.7, lift) * step(0.35, sin(x * 0.83 + vSea.y * 1.31 + uTime * 0.7) * sin(x * 0.29 - vSea.y * 0.61));
  // the wash against the quay: a lacy band that rises as each wave comes in, then a thin line with a gap beyond it
  float wash = 0.45 + 0.2 * sin(x * 0.42 + uTime * 0.9) + 0.14 * sin(x * 1.37 - uTime * 1.6) + 1.6 * vSea.z;
  float shore = step(away, wash);
  float lace = step(abs(away - wash - 0.45 - 0.12 * sin(x * 2.1 + uTime)), 0.07) * step(-0.2, sin(x * 1.7 - uTime * 0.8));
  float ring = 0.0;
  for (int i = 0; i < ${MAX_BOATS}; i++) {
    if (i >= uBoats) break;
    vec2 d = vec2(x, vSea.y) - uBoatAt[i].xy;
    vec2 q = vec2(dot(d, uBoatAt[i].zw), dot(d, vec2(-uBoatAt[i].w, uBoatAt[i].z))) / uBoatSize[i];
    float r = length(q);
    float a = atan(q.y, q.x);
    float wide = 0.14 + 0.07 * sin(a * 5.0 + uTime * 1.7) + 0.05 * sin(a * 11.0 - uTime * 2.3);
    ring = max(ring, step(r, 1.0 + wide) * step(0.0, sin(a * 7.0 + uTime) + 0.6));
  }
  float foam = max(max(shore, lace * 0.8), max(ring * 0.85, caps * 0.6));
  diffuseColor.rgb = mix(diffuseColor.rgb, uFoam, foam * mix(0.5, 0.9, uDaylight));
}`;

/** The sea's moving parts, set each frame by the town scene. */
export interface SeaUniforms {
  uTime: { value: number };
  uWaterline: { value: number };
  uDaylight: { value: number };
  uFoam: { value: THREE.Color };
  uBoatAt: { value: THREE.Vector4[] };
  uBoatSize: { value: THREE.Vector2[] };
  uBoats: { value: number };
}

/** The water's material: faceted Phong (so the sun and the lamps glint off each facet) moved by the waves above. */
export function seaMaterial(colour: number, waterline: number): { mat: THREE.MeshPhongMaterial; uniforms: SeaUniforms } {
  const mat = new THREE.MeshPhongMaterial({ color: colour, shininess: 70, specular: 0x8fb4cc, flatShading: true });
  const uniforms: SeaUniforms = {
    uTime: { value: 0 },
    uWaterline: { value: waterline },
    uDaylight: { value: 1 },
    uFoam: { value: new THREE.Color(0xe8f2f4) },
    uBoatAt: { value: Array.from({ length: MAX_BOATS }, () => new THREE.Vector4()) },
    uBoatSize: { value: Array.from({ length: MAX_BOATS }, () => new THREE.Vector2(1, 1)) },
    uBoats: { value: 0 },
  };
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${VERTEX_HEAD}`).replace('#include <begin_vertex>', VERTEX_BODY);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${FRAGMENT_HEAD}`).replace('#include <color_fragment>', FRAGMENT_BODY);
  };
  return { mat, uniforms };
}

/** Tells the water where the boats are, for the foam round their hulls (the first MAX_BOATS of them). */
export function setBoats(uniforms: SeaUniforms, boats: Footprint[]): void {
  const n = Math.min(MAX_BOATS, boats.length);
  for (let i = 0; i < n; i++) {
    const b = boats[i];
    uniforms.uBoatAt.value[i].set(b.at[0], b.at[1], b.bow[0], b.bow[1]);
    uniforms.uBoatSize.value[i].set(b.length / 2, b.beam / 2);
  }
  uniforms.uBoats.value = n;
}
