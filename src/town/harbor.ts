import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Prop, PropKind, Vec2 } from './townTypes';
import { footprint, ride, SEA_LEVEL } from './sea';

/**
 * The harbor's props, built in low-poly 3D from Guha's prop art (assets/props/harbor): each piece is shaped after the
 * one three-quarter view he drew and painted in its colours. The washing, the nets and the tea board wear pictures cut
 * from the art (scripts/make-prop-art.py), since they are flat things anyway.
 *
 * Some props move by themselves: the boats ride the swell (the trawler's net swings under its gantry), the crane slews
 * its boom and its hook sways, gulls circle the quay or stand on the bollards and now and then stretch their wings and
 * call, and the washing flaps on its line. The town lights the lamp lanterns, the lighthouse and the cabin windows at
 * night. Everything that never moves is merged into one mesh per material, so a prop costs a handful of draw calls.
 */

const pictureFiles = import.meta.glob<string>('./props/*.webp', { eager: true, query: '?url', import: 'default' });
/** The URL of a picture cut from the prop art. */
export const propPicture = (name: string): string => pictureFiles[`./props/${name}.webp`];

/** A material waiting for a picture from the prop art, which the town loads. */
export interface Picture {
  mat: THREE.MeshLambertMaterial | THREE.MeshPhysicalMaterial;
  url: string;
}

/**
 * The surfaces cut from Guha's prop art (scripts/make-prop-skins.py): wood grain, rusty iron, chipped paint, stone and
 * rope. Each is a "detail" picture whose colour channels average SKIN_MEAN, laid over a part's own colour, so the part
 * keeps its colour from the art on average and wears the art's grain, rust and wear on top.
 */
export const SKINS = {
  // name: how many metres one picture covers along the part (u) and across it (v)
  wood: [1.1, 0.11],
  stave: [0.55, 0.2],
  plank: [1.6, 0.14],
  iron: [0.6, 0.14],
  rust: [1.4, 0.13],
  yellow: [1.5, 1.3],
  steel: [1.1, 1.6],
  hull: [6, 1.4],
  cabin: [0.6, 1.3],
  paint: [2.3, 0.3],
  stone: [1.4, 1.05],
  rock: [1.6, 0.85],
  rope: [0.4, 0.07],
} as const satisfies Record<string, readonly [number, number]>;
export type Skin = keyof typeof SKINS;
/** The average of each colour channel of a skin picture, in linear light (as in make-prop-skins.py). */
export const SKIN_MEAN = 0.6;
export const skinPicture = (name: Skin): string => propPicture(`skin-${name}`);

/** A built prop, and what the town needs to light it and set it moving. */
export interface Made {
  root: THREE.Group;
  /** Windows that glow brightly at night (the lighthouse keeper's cottage, the lantern room). */
  windows: THREE.MeshLambertMaterial[];
  /** Cabin windows that glow a little at night (wheelhouses, the crane cab). */
  cabins: THREE.MeshLambertMaterial[];
  /** A street lamp's lantern glass, and how high it hangs. */
  lantern?: { mat: THREE.MeshLambertMaterial; y: number };
  /** The lighthouse's lamp: where the turning beam starts. */
  beamAt?: V3;
  pictures: Picture[];
  /** A boat's hull size, for the foam the water draws round it. */
  hull?: { length: number; beam: number };
  /** Materials waiting for a skin (a surface that repeats along the part, see SKINS). */
  skins: Picture[];
  /** Moves it to the moment `t` seconds into the scene. */
  update?: (t: number) => void;
}

type V3 = [number, number, number];

// ---------- colours, picked from the art ----------

const C = {
  iron: 0x3a3530,
  ironDark: 0x2a2622,
  rope: 0xb09a74,
  wood: 0x7c6450,
  woodDark: 0x5a4838,
  woodLight: 0x9a8268,
  concrete: 0xa39d90,
  rust: 0x7e4a2c,
  steel: 0x6a6862,
  yellow: 0xd09a30,
  glass: 0x2c3640,
  white: 0xdcd5c6,
  red: 0x8a3a2a,
  teal: 0x3f7b76,
  navy: 0x2f3a44,
  fish: 0xa8b8c4,
  fishBack: 0x5d7184,
  ice: 0xe2eaee,
  stone: 0xb3a690,
  rock: 0x625e57,
  rockLight: 0x7c766c,
  grass: 0xa89a4a,
  roofRed: 0xa0442e,
  copper: 0xb07a3e,
  gull: 0xece8e2,
  gullGrey: 0x9aa0a6,
  gullTip: 0x2a2a2e,
  beak: 0xe2b23a,
  gullLeg: 0xd9884f,
} as const;

/** The skin each colour from the art wears unless a part asks for another (or for none, with `skin: null`). */
const SKIN_OF: Record<number, Skin> = {
  [C.wood]: 'wood',
  [C.woodDark]: 'wood',
  [C.woodLight]: 'wood',
  0x3e3229: 'wood',
  0x9a7448: 'wood',
  0x7a5a38: 'wood',
  0xa88a62: 'wood',
  0x8a7458: 'wood',
  0x9a7a52: 'wood',
  0x4a3a2c: 'wood',
  0x6c6258: 'wood',
  0xc8a878: 'wood',
  [C.iron]: 'iron',
  [C.ironDark]: 'iron',
  0x4a4642: 'iron',
  0x3a3836: 'iron',
  0x5a554f: 'iron',
  0x3a3a3c: 'iron',
  0x5d5b56: 'steel',
  [C.steel]: 'steel',
  0x8a8078: 'steel',
  [C.rust]: 'rust',
  [C.yellow]: 'yellow',
  0xd7a236: 'yellow',
  [C.concrete]: 'stone',
  [C.stone]: 'stone',
  [C.rock]: 'rock',
  [C.rockLight]: 'rock',
  [C.rope]: 'rope',
  [C.white]: 'cabin',
  0xdcd4c4: 'cabin',
  0xe2ddd2: 'cabin',
  0xc8c0b0: 'cabin',
  0x4a8a84: 'hull',
  0x6c7c84: 'plank',
  0x7c6c5a: 'plank',
  0x5f7f8c: 'paint',
  0x5a77a8: 'paint',
  0x4f6fa8: 'paint',
  0xe4e0d8: 'cabin',
  0x6e655a: 'plank',
  0x5e5a54: 'plank',
  0x9a8e7c: 'stone',
};

/** Varnished paint: a wet sheen on the hulls and the quay (Physical, so the light catches it). */
export const GLOSS = { roughness: 0.5, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.2 } as const;

/** Materials for one prop, shared by its pieces so they merge. */
class Kit {
  private readonly cache = new Map<string, THREE.MeshLambertMaterial | THREE.MeshPhysicalMaterial>();
  constructor(private readonly made: Made) {}
  mat(color: number, opts: { side?: THREE.Side; colors?: boolean; skin?: Skin | null; gloss?: boolean } = {}): THREE.MeshLambertMaterial | THREE.MeshPhysicalMaterial {
    const skin = opts.skin === undefined ? SKIN_OF[color] : opts.skin;
    const key = `${color}/${opts.side ?? 0}/${!!opts.colors}/${skin}/${!!opts.gloss}`;
    let m = this.cache.get(key);
    if (!m) {
      const base = { color, flatShading: true, side: opts.side ?? THREE.FrontSide, vertexColors: !!opts.colors };
      // gloss: varnished paint, a sheen of light on the wet hull (see GLOSS)
      m = opts.gloss ? new THREE.MeshPhysicalMaterial({ ...base, ...GLOSS }) : new THREE.MeshLambertMaterial(base);
      if (skin) {
        // the skin averages SKIN_MEAN, so the colour is raised to match and the part looks as bright as before
        m.color.multiplyScalar(1 / SKIN_MEAN);
        m.userData.tile = SKINS[skin];
        this.made.skins.push({ mat: m, url: skinPicture(skin) });
      }
      this.cache.set(key, m);
    }
    return m;
  }
  /** A pane that glows at night: the town sets how much. */
  lit(color: number, glow: number): THREE.MeshLambertMaterial {
    return new THREE.MeshLambertMaterial({ color, emissive: glow, emissiveIntensity: 0, flatShading: true });
  }
}

// ---------- building blocks ----------

function place<T extends THREE.Object3D>(o: T, at: V3, rot: V3 = [0, 0, 0]): T {
  o.position.set(...at);
  o.rotation.set(...rot);
  return o;
}

const box = (w: number, h: number, d: number, m: THREE.Material, at: V3, rot?: V3) => place(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m), at, rot);
const cyl = (rt: number, rb: number, h: number, seg: number, m: THREE.Material, at: V3, rot?: V3) =>
  place(new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m), at, rot);
const ball = (r: number, m: THREE.Material, at: V3, scale: V3 = [1, 1, 1], seg = 7) => {
  const mesh = place(new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(4, seg - 2)), m), at);
  mesh.scale.set(...scale);
  return mesh;
};
const ring = (r: number, tube: number, m: THREE.Material, at: V3, rot: V3 = [Math.PI / 2, 0, 0], arc = Math.PI * 2) =>
  place(new THREE.Mesh(new THREE.TorusGeometry(r, tube, 4, 12, arc), m), at, rot);

const UP = new THREE.Vector3(0, 1, 0);
/** A post, rod, rope or cable from one point to another: square when `seg` is 4, round with more sides. */
function rod(a: V3, b: V3, thick: number, m: THREE.Material, seg = 4): THREE.Mesh {
  const from = new THREE.Vector3(...a);
  const dir = new THREE.Vector3(...b).sub(from);
  const len = dir.length();
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(thick / 2, thick / 2, len, seg), m);
  mesh.position.copy(from).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(UP, dir.normalize());
  return mesh;
}

/** A rope hung between two points, sagging `sag` metres in the middle. */
function slack(a: V3, b: V3, sag: number, thick: number, m: THREE.Material): THREE.Mesh {
  const mid: V3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - sag, (a[2] + b[2]) / 2];
  const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(...a), new THREE.Vector3(...mid), new THREE.Vector3(...b));
  return new THREE.Mesh(new THREE.TubeGeometry(curve, 10, thick / 2, 4), m);
}

/**
 * The frame round a window and the bars between its panes, standing just proud of the wall. The window is `w` wide
 * and `h` high, centred at `at`, on a wall facing along x (`facing` 'x') or z.
 */
function frames(g: THREE.Object3D, m: THREE.Material, at: V3, w: number, h: number, facing: 'x' | 'z', cols: number, rows: number, bar = 0.05) {
  const add = (dw: number, dh: number, along: number, up: number) =>
    g.add(facing === 'z' ? box(dw, dh, 0.04, m, [at[0] + along, at[1] + up, at[2]]) : box(0.04, dh, dw, m, [at[0], at[1] + up, at[2] + along]));
  for (let i = 0; i <= cols; i++) add(bar, h + bar, -w / 2 + (w * i) / cols, 0);
  for (let j = 0; j <= rows; j++) add(w + bar, bar, 0, -h / 2 + (h * j) / rows);
}

/** Round heads of rivets or bolts in a ring of radius `r` at height `y`, round the point `at`. */
function rivets(g: THREE.Object3D, m: THREE.Material, at: V3, r: number, n: number, size = 0.05) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    g.add(box(size, size, size, m, [at[0] + Math.cos(a) * r, at[1], at[2] + Math.sin(a) * r], [0, -a, 0]));
  }
}

/** A coil of rope lying flat: `turns` rings, each a little smaller and higher. */
function coil(g: THREE.Object3D, m: THREE.Material, at: V3, r: number, turns = 3, thick = 0.035) {
  for (let i = 0; i < turns; i++) g.add(ring(r - i * thick * 0.9, thick, m, [at[0], at[1] + thick + i * thick * 1.4, at[2]]));
}

/** A flat piece that shows a picture cut from the art. */
function picture(made: Made, name: string, w: number, h: number, segX = 1, segY = 1): THREE.Mesh {
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, alphaTest: 0.5, side: THREE.DoubleSide });
  made.pictures.push({ mat, url: propPicture(name) });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h, segX, segY), mat);
}

/** Marks a piece that moves, so its parts are merged on their own and it keeps its own transform. */
function moving<T extends THREE.Object3D>(o: T): T {
  o.userData.moves = true;
  return o;
}

/**
 * Lays a skin over a piece (unindexed, in the prop's own space), `tile` metres to a picture along and across it.
 * Each face takes the picture flat from its side (from the front, the side or above, whichever it faces most), with
 * the picture's length along the piece's longer way on that face: so a board's grain runs along the board, a post's
 * up the post and a hull's paint along the hull.
 */
export function skinUvs(g: THREE.BufferGeometry, tile: readonly [number, number]): void {
  g.computeBoundingBox();
  const size = g.boundingBox!.getSize(new THREE.Vector3()).toArray();
  const p = g.attributes.position.array as ArrayLike<number>;
  const uv = new Float32Array((p.length / 3) * 2);
  const [a, b, c, n] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < p.length; i += 9) {
    a.fromArray(p, i);
    b.fromArray(p, i + 3);
    c.fromArray(p, i + 6);
    n.subVectors(c, b).cross(a.clone().sub(b));
    const k = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)];
    const facing = k.indexOf(Math.max(...k));
    const [s, t] = [0, 1, 2].filter((x) => x !== facing);
    const [along, across] = size[s] >= size[t] ? [s, t] : [t, s];
    for (let v = 0; v < 3; v++) {
      uv[((i / 3 + v) * 2)] = p[i + v * 3 + along] / tile[0];
      uv[((i / 3 + v) * 2) + 1] = p[i + v * 3 + across] / tile[1];
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

/**
 * Merges every piece under `root` that shares a material into one mesh, except moving pieces, which are merged
 * inside themselves (unless `inside` is false) and kept. Returns `root`.
 */
export function bake(root: THREE.Object3D, inside = true): THREE.Object3D {
  root.updateMatrixWorld(true);
  const inverse = root.matrixWorld.clone().invert();
  const meshes: THREE.Mesh[] = [];
  const movers: THREE.Object3D[] = [];
  const walk = (o: THREE.Object3D) => {
    for (const c of [...o.children]) {
      if (c.userData.moves) movers.push(c);
      else {
        if ((c as THREE.Mesh).isMesh) meshes.push(c as THREE.Mesh);
        walk(c);
      }
    }
  };
  walk(root);
  const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
  for (const m of meshes) {
    const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, m.matrixWorld));
    const mat = m.material as THREE.Material;
    if (mat.userData.tile) skinUvs(g, mat.userData.tile);
    else if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    byMat.set(mat, [...(byMat.get(mat) ?? []), g]);
    m.geometry.dispose();
  }
  for (const mv of movers) root.attach(mv);
  for (const c of [...root.children]) if (!c.userData.moves) root.remove(c);
  for (const [mat, geos] of byMat) {
    const merged = mergeGeometries(geos)!;
    for (const g of geos) g.dispose();
    root.add(new THREE.Mesh(merged, mat));
  }
  if (inside) for (const mv of movers) bake(mv);
  return root;
}

// ---------- hulls ----------

export interface HullShape {
  length: number;
  beam: number;
  /** How deep the keel goes below the waterline amidships. */
  keel: number;
  /** How high the side stands above the waterline amidships, and how much higher at the bow. */
  freeboard: number;
  bowRise: number;
  /** The stern's width as a share of the beam (a square transom is near 1). */
  transom: number;
  /** Paint from the keel up, and the heights above the waterline where one colour gives way to the next. */
  paint: number[];
  edges: number[];
}

const STATIONS = 9;

/** Half the hull's width at a share `u` of its length from the stern (0) to the bow (1). */
export function halfBeam(h: HullShape, u: number): number {
  const b = h.beam / 2;
  if (u <= 0.5) return b * (h.transom + (1 - h.transom) * Math.sin((u / 0.5) * (Math.PI / 2)));
  return b * Math.pow(Math.cos(((u - 0.5) / 0.5) * (Math.PI / 2)), 0.7);
}
/** Half the hull's width at height `y` (from the waterline), at share `u` of its length. */
export function widthAt(h: HullShape, u: number, y: number): number {
  const lo = keelAt(h, u);
  const t = Math.min(1, Math.max(0, (y - lo) / (sheerAt(h, u) - lo)));
  return halfBeam(h, u) * Math.pow(Math.sin(t * (Math.PI / 2)), 0.45);
}
const keelAt = (h: HullShape, u: number) => -h.keel * (u < 0.7 ? 1 : 1 - ((u - 0.7) / 0.3) * 0.75);
export const sheerAt = (h: HullShape, u: number) => h.freeboard + h.bowRise * u * u + 0.08 * h.freeboard * (1 - u);

/**
 * A boat's hull, the waterline at y = 0 and the bow toward +x, painted in bands. The rows of the mesh lie on the
 * band edges, so each band's edge runs straight along the hull.
 */
export function hullGeometry(h: HullShape): THREE.BufferGeometry {
  const levels = [...new Set([-h.keel, -h.keel * 0.55, ...h.edges, h.freeboard * 0.5, h.freeboard, h.freeboard + h.bowRise])].sort((a, b) => a - b);
  const pts: [V3, V3][][] = []; // [station][row][starboard, port]
  for (let i = 0; i < STATIONS; i++) {
    const u = i / (STATIONS - 1);
    const x = (u - 0.5) * h.length;
    const lo = keelAt(h, u);
    const hi = sheerAt(h, u);
    pts.push(
      levels.map((l): [V3, V3] => {
        const y = Math.min(hi, Math.max(lo, l));
        const w = widthAt(h, u, y);
        return [
          [x, y, w],
          [x, y, -w],
        ];
      }),
    );
  }
  const pos: number[] = [];
  const col: number[] = [];
  const colour = new THREE.Color();
  const tri = (a: V3, b: V3, c: V3) => {
    const mid = (a[1] + b[1] + c[1]) / 3;
    colour.setHex(h.paint[h.edges.filter((e) => mid > e).length]);
    for (const p of [a, b, c]) {
      pos.push(...p);
      col.push(colour.r, colour.g, colour.b);
    }
  };
  for (let i = 0; i < STATIONS - 1; i++)
    for (let r = 0; r < levels.length - 1; r++) {
      const [a, b, c, d] = [pts[i][r], pts[i + 1][r], pts[i + 1][r + 1], pts[i][r + 1]];
      tri(a[0], b[0], c[0]);
      tri(a[0], c[0], d[0]);
      tri(a[1], c[1], b[1]);
      tri(a[1], d[1], c[1]);
    }
  // the transom, a flat stern
  const stern = pts[0];
  for (let r = 0; r < levels.length - 1; r++) {
    tri(stern[r][0], stern[r + 1][1], stern[r + 1][0]);
    tri(stern[r][0], stern[r][1], stern[r + 1][1]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/** A deck laid just under the sheer, from the stern to `to` (a share of the length), or the whole way. */
function deckGeometry(h: HullShape, drop: number, to = 1): THREE.BufferGeometry {
  const pos: number[] = [];
  const n = STATIONS - 1;
  for (let i = 0; i < n; i++) {
    const u0 = (i / n) * to;
    const u1 = ((i + 1) / n) * to;
    const p = (u: number, s: number): V3 => [(u - 0.5) * h.length, sheerAt(h, u) - drop, s * widthAt(h, u, sheerAt(h, u) - drop) * 0.97];
    pos.push(...p(u0, 1), ...p(u1, 1), ...p(u1, -1), ...p(u0, 1), ...p(u1, -1), ...p(u0, -1));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** Posts and a top rail round the deck edge, from share `from` to `to` of the length. */
function rails(group: THREE.Object3D, h: HullShape, height: number, m: THREE.Material, from = 0, to = 1) {
  const n = 8;
  for (const s of [1, -1]) {
    let last: V3 | null = null;
    for (let i = 0; i <= n; i++) {
      const u = from + ((to - from) * i) / n;
      const foot: V3 = [(u - 0.5) * h.length, sheerAt(h, u), s * halfBeam(h, u) * 0.95];
      const top: V3 = [foot[0], foot[1] + height, foot[2]];
      group.add(rod(foot, top, 0.05, m));
      if (last) group.add(rod(last, top, 0.05, m));
      last = top;
    }
  }
}

/** The quay's edge in the town the boats float in (the town scene sets it before building any props). */
export const harbor = { waterline: -11 };

/**
 * Sets a boat riding the waves: `body` rocks inside `root`, which stays where the town put it. The boat reads the
 * waves at its own place on the water (see sea.ts), so it lifts and tips with the swell drawn under it.
 */
function riding(made: Made, body: THREE.Object3D, length: number, beam: number) {
  made.root.add(body);
  made.hull = { length, beam };
  made.update = (t) => {
    const p = footprint(made.root, length, beam);
    const s = ride(p.at, p.bow, p.length, p.beam, t, harbor.waterline);
    // a scaled-up ship's body moves in its own (scaled) units
    const k = p.length / length;
    body.position.y = SEA_LEVEL + s.rise / k;
    body.rotation.x = -s.roll;
    body.rotation.z = s.pitch;
  };
  made.update(0);
}

// ---------- the props ----------

function lamp(made: Made, kit: Kit) {
  const g = made.root;
  const iron = kit.mat(C.iron);
  g.add(cyl(0.3, 0.34, 0.22, 8, iron, [0, 0.11, 0]), cyl(0.2, 0.26, 0.3, 8, iron, [0, 0.37, 0]));
  g.add(cyl(0.065, 0.1, 3.1, 8, iron, [0, 2.07, 0]));
  for (const y of [0.6, 3.5]) g.add(cyl(0.12, 0.12, 0.08, 8, iron, [0, y, 0]));
  const rope = kit.mat(C.rope);
  for (const y of [1.25, 1.33]) g.add(ring(0.1, 0.028, rope, [0, y, 0]));
  g.add(cyl(0.15, 0.06, 0.22, 8, iron, [0, 3.66, 0]));
  // the lantern: a four-sided glass box, wider at the top, in an iron frame under a pointed cap
  const glass = kit.lit(0x332a18, 0xffb45a);
  g.add(cyl(0.21, 0.15, 0.44, 4, glass, [0, 4.0, 0], [0, Math.PI / 4, 0]));
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
    g.add(rod([Math.cos(a) * 0.15, 3.78, Math.sin(a) * 0.15], [Math.cos(a) * 0.215, 4.22, Math.sin(a) * 0.215], 0.035, iron));
  }
  g.add(cyl(0.02, 0.29, 0.24, 4, iron, [0, 4.34, 0], [0, Math.PI / 4, 0]), ball(0.05, iron, [0, 4.5, 0]));
  made.lantern = { mat: glass, y: 4.0 };
}

function bollard(made: Made, kit: Kit) {
  const g = made.root;
  const iron = kit.mat(C.iron);
  const dark = kit.mat(C.ironDark);
  g.add(box(1.5, 0.16, 0.62, iron, [0, 0.08, 0]));
  for (const [x, z] of [[-0.66, -0.24], [0.66, -0.24], [-0.66, 0.24], [0.66, 0.24], [0, 0.24], [0, -0.24]]) g.add(cyl(0.04, 0.04, 0.05, 6, dark, [x, 0.18, z]));
  for (const x of [-0.42, 0.42]) {
    g.add(cyl(0.17, 0.2, 0.5, 8, iron, [x, 0.41, 0]), cyl(0.25, 0.22, 0.1, 8, dark, [x, 0.71, 0]), cyl(0.17, 0.25, 0.06, 8, dark, [x, 0.79, 0]));
  }
  // a mooring line wound round both posts in a figure of eight
  const rope = kit.mat(C.rope);
  g.add(ring(0.23, 0.045, rope, [-0.42, 0.38, 0], [Math.PI / 2 - 0.12, 0, 0]), ring(0.23, 0.045, rope, [0.42, 0.3, 0], [Math.PI / 2 + 0.1, 0, 0]));
  g.add(rod([-0.3, 0.42, 0.18], [0.3, 0.3, -0.18], 0.09, rope, 5), rod([-0.3, 0.34, -0.18], [0.3, 0.38, 0.18], 0.09, rope, 5));
  g.add(slack([0.62, 0.3, 0.1], [0.95, -0.2, -1.4], 0.25, 0.09, rope));
}

/** A small seeded random number source, so every player sees the same town. */
export function seeded(seed: number): () => number {
  let s = Math.floor(Math.abs(seed) * 9973) % 2147483646 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** Fish lying on a bed of ice, inside a box `w` by `d` at height `y`. */
function fishOnIce(g: THREE.Object3D, kit: Kit, w: number, d: number, y: number, n: number, rnd: () => number, colours: number[] = [C.fish]) {
  g.add(box(w, 0.05, d, kit.mat(C.ice), [0, y, 0]));
  for (let i = 0; i < n; i++) {
    const x = (rnd() - 0.5) * (w - 0.25);
    const z = (rnd() - 0.5) * (d - 0.12);
    const turn = (rnd() - 0.5) * 0.8;
    const m = kit.mat(colours[i % colours.length]);
    const fish = new THREE.Group();
    fish.add(ball(0.11, m, [0, 0, 0], [1, 0.36, 0.42]), ball(0.08, kit.mat(C.fishBack), [0, 0.025, 0], [1.2, 0.2, 0.3]));
    fish.add(place(new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.08, 4), m), [-0.13, 0, 0], [0, 0, Math.PI / 2]));
    g.add(place(fish, [x, y + 0.05, z], [0, turn, 0.08]));
  }
}

function crates(made: Made, kit: Kit, seed: number) {
  const rnd = seeded(seed + 1);
  const wood = kit.mat(C.wood);
  const woodLight = kit.mat(C.woodLight);
  const dark = kit.mat(0x3e3229);
  const n = 2 + Math.floor(rnd() * 2);
  const [w, h, d] = [0.82, 0.42, 0.58];
  for (let k = 0; k < n; k++) {
    const c = new THREE.Group();
    c.add(box(w - 0.04, h - 0.04, d - 0.04, dark, [0, h / 2, 0]));
    // slats on each side with dark gaps between, corner posts, and a hand hole at each end
    for (const y of [0.07, 0.21, 0.35]) {
      for (const s of [1, -1]) c.add(box(w, 0.11, 0.025, k % 2 ? woodLight : wood, [0, y, (s * d) / 2]));
      for (const s of [1, -1]) c.add(box(0.025, 0.11, d, wood, [(s * w) / 2, y, 0]));
    }
    for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) c.add(box(0.06, h, 0.06, woodLight, [(x * w) / 2, h / 2, (z * d) / 2]));
    // a nail head at each end of the long slats, as in the art
    const nail = kit.mat(0x4a4a4c, { skin: null });
    for (const y of [0.07, 0.21, 0.35]) for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) c.add(box(0.035, 0.035, 0.02, nail, [x * (w / 2 - 0.07), y, z * (d / 2 + 0.017)]));
    if (k === n - 1) fishOnIce(c, kit, w - 0.1, d - 0.1, h - 0.12, 5, rnd);
    else c.add(box(w, 0.03, d, wood, [0, h, 0]));
    made.root.add(place(c, [(rnd() - 0.5) * 0.08, k * h, (rnd() - 0.5) * 0.06], [0, (rnd() - 0.5) * 0.14, 0]));
  }
}

/** A barrel's side, bellied in the middle, from foot to lid. */
function barrel(kit: Kit, at: V3, tilt = 0): THREE.Group {
  const g = new THREE.Group();
  const profile = [
    [0.27, 0],
    [0.32, 0.22],
    [0.34, 0.45],
    [0.32, 0.68],
    [0.27, 0.9],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  g.add(new THREE.Mesh(new THREE.LatheGeometry(profile, 10), kit.mat(C.wood, { skin: 'stave' })));
  g.add(cyl(0.26, 0.26, 0.02, 10, kit.mat(C.woodDark), [0, 0.885, 0]), cyl(0.26, 0.26, 0.02, 10, kit.mat(C.woodDark), [0, 0.015, 0]));
  const hoop = kit.mat(C.ironDark);
  for (const [y, r] of [
    [0.1, 0.3],
    [0.3, 0.335],
    [0.6, 0.335],
    [0.8, 0.3],
  ])
    g.add(ring(r, 0.018, hoop, [0, y, 0]));
  return place(g, at, [0, tilt, 0]);
}

function barrels(made: Made, kit: Kit) {
  made.root.add(barrel(kit, [-0.38, 0, -0.2], 0.3), barrel(kit, [0.36, 0, -0.28], 1.1), barrel(kit, [0, 0, 0.36], 2.2));
}

function stall(made: Made, kit: Kit, seed: number) {
  const g = made.root;
  const wood = kit.mat(C.wood);
  const [w, d] = [2.6, 1.5];
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.add(box(0.1, z < 0 ? 2.75 : 2.45, 0.1, wood, [(x * w) / 2, (z < 0 ? 2.75 : 2.45) / 2, (z * d) / 2]));
  g.add(box(w + 0.1, 0.1, 0.1, wood, [0, 2.7, -d / 2]), box(w + 0.1, 0.1, 0.1, wood, [0, 2.4, d / 2]));
  for (const s of [-1, 1]) g.add(rod([(s * w) / 2, 2.0, -d / 2], [(s * w) / 2, 2.4, -d / 2 + 0.45], 0.07, wood));
  // the blue canvas roof, sloping to the front, with a scalloped cream edge
  const blue = kit.mat(0x3f63a8, { side: THREE.DoubleSide });
  const fall = Math.atan2(0.36, d + 0.5);
  g.add(box(w + 0.4, 0.05, d + 0.6, blue, [0, 2.62, 0.05], [fall, 0, 0]));
  const cream = kit.mat(0xe6dcc4, { side: THREE.DoubleSide });
  g.add(box(w + 0.4, 0.14, 0.03, blue, [0, 2.38, d / 2 + 0.36]));
  for (let i = 0; i < 9; i++) {
    const x = -w / 2 - 0.1 + ((w + 0.2) * (i + 0.5)) / 9;
    g.add(place(new THREE.Mesh(new THREE.CircleGeometry(0.15, 6, Math.PI, Math.PI), cream), [x, 2.31, d / 2 + 0.375]));
  }
  // the counter: white with blue boards down the front, three trays of fish on ice
  const white = kit.mat(0xe4e0d8);
  const plank = kit.mat(0x4f6fa8);
  g.add(box(w - 0.1, 0.9, 0.9, white, [0, 0.45, 0.2]));
  for (let i = 0; i < 8; i++) g.add(box(0.12, 0.72, 0.02, plank, [-w / 2 + 0.25 + i * 0.3, 0.42, 0.66]));
  g.add(box(w - 0.04, 0.08, 0.96, plank, [0, 0.93, 0.2]));
  const rnd = seeded(seed + 7);
  for (const x of [-0.82, 0, 0.82]) {
    const tray = new THREE.Group();
    tray.add(box(0.74, 0.12, 0.62, kit.mat(0xeef2f2), [0, 0.06, 0]));
    fishOnIce(tray, kit, 0.66, 0.54, 0.1, 5, rnd, x > 0 ? [0xd8826e, C.fish] : [C.fish]);
    g.add(place(tray, [x, 0.97, 0.26], [-0.12, 0, 0]));
  }
  // behind: a shelf with a chopping board and the scales; blue crates stacked by the side
  g.add(box(w - 0.3, 0.06, 0.4, wood, [0, 1.25, -0.55]), box(0.5, 0.05, 0.32, kit.mat(0xc8a878), [-0.4, 1.31, -0.55]));
  g.add(box(0.3, 0.2, 0.26, kit.mat(0xd8dcdc), [0.5, 1.38, -0.55]));
  const crate = kit.mat(0x5a77a8);
  g.add(box(0.5, 0.36, 0.42, crate, [-w / 2 - 0.35, 0.18, 0.3]), box(0.5, 0.36, 0.42, crate, [-w / 2 - 0.33, 0.54, 0.32], [0, 0.1, 0]));
}

function cart(made: Made, kit: Kit) {
  const g = made.root;
  const wood = kit.mat(C.wood);
  const woodLight = kit.mat(C.woodLight);
  const paint = kit.mat(0x5f7f8c);
  const iron = kit.mat(C.ironDark);
  const [l, w] = [1.5, 0.95];
  // the bed: a floor and plank sides, the lower board faded blue
  g.add(box(l, 0.06, w, wood, [0, 0.62, 0]));
  for (const s of [1, -1]) {
    g.add(box(l, 0.16, 0.05, paint, [0, 0.73, (s * w) / 2]), box(l, 0.16, 0.05, woodLight, [0, 0.91, (s * w) / 2]));
    g.add(box(0.05, 0.34, w, s > 0 ? paint : woodLight, [(s * l) / 2, 0.82, 0]));
  }
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.add(box(0.07, 0.42, 0.07, wood, [(x * l) / 2, 0.8, (z * w) / 2]));
  // two big spoked wheels
  for (const s of [1, -1]) {
    const wheel = new THREE.Group();
    wheel.add(ring(0.44, 0.045, kit.mat(0x4a3a2c), [0, 0, 0], [0, 0, 0]), ring(0.47, 0.015, iron, [0, 0, 0], [0, 0, 0]));
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      wheel.add(rod([0, 0, 0], [Math.cos(a) * 0.43, Math.sin(a) * 0.43, 0], 0.035, wood));
    }
    wheel.add(cyl(0.07, 0.07, 0.14, 8, iron, [0, 0, 0], [Math.PI / 2, 0, 0]));
    g.add(place(wheel, [-0.15, 0.47, s * (w / 2 + 0.08)]));
  }
  g.add(rod([-0.15, 0.47, -w / 2 - 0.15], [-0.15, 0.47, w / 2 + 0.15], 0.05, iron));
  // the handles reach forward; the front rests on two legs
  for (const s of [1, -1]) {
    g.add(rod([l / 2 - 0.1, 0.66, s * 0.36], [l / 2 + 1.05, 0.78, s * 0.3], 0.07, wood));
    g.add(rod([l / 2 - 0.05, 0.6, s * 0.36], [l / 2 + 0.05, 0, s * 0.36], 0.07, wood));
  }
  // a striped canopy on four posts
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.add(box(0.05, 0.9, 0.05, wood, [x * (l / 2 - 0.05), 1.42, z * (w / 2 - 0.02)]));
  const stripes = [kit.mat(0x4f6f98, { side: THREE.DoubleSide }), kit.mat(0xe2d6c0, { side: THREE.DoubleSide })];
  for (let i = 0; i < 7; i++) {
    const z = -w / 2 - 0.12 + ((w + 0.24) * (i + 0.5)) / 7;
    const lift = Math.cos((z / (w / 2 + 0.12)) * (Math.PI / 2)) * 0.12;
    g.add(box(l + 0.24, 0.03, (w + 0.24) / 7 + 0.01, stripes[i % 2], [0, 1.88 + lift, z], [-Math.sin((z / (w / 2)) * 0.6) * 0.25, 0, 0]));
  }
}

function bench(made: Made, kit: Kit) {
  const g = made.root;
  const iron = kit.mat(C.ironDark);
  const woods = [kit.mat(0x6c7c84), kit.mat(0x7c6c5a)];
  const len = 1.8;
  for (const s of [1, -1]) {
    const x = (s * len) / 2 - s * 0.12;
    g.add(rod([x, 0, 0.26], [x, 0.44, 0.18], 0.06, iron), rod([x, 0, -0.24], [x, 0.44, -0.2], 0.06, iron));
    g.add(rod([x, 0.44, 0.22], [x, 0.44, -0.24], 0.06, iron), rod([x, 0.44, -0.24], [x, 0.92, -0.38], 0.06, iron));
    g.add(rod([x, 0.66, 0.24], [x, 0.66, -0.28], 0.05, iron));
    // the curled armrest end
    g.add(ring(0.09, 0.025, iron, [x, 0.57, 0.24], [0, Math.PI / 2, 0], Math.PI * 1.5), ring(0.06, 0.022, iron, [x, 0.1, 0.27], [0, Math.PI / 2, 0], Math.PI * 1.2));
  }
  for (let i = 0; i < 4; i++) g.add(box(len, 0.045, 0.1, woods[i % 2], [0, 0.47, 0.18 - i * 0.13]));
  for (let i = 0; i < 3; i++) g.add(box(len + 0.06, 0.1, 0.04, woods[(i + 1) % 2], [0, 0.62 + i * 0.13, -0.27 - i * 0.035], [-0.26, 0, 0]));
}

/** The nets hang on a wall rack: the picture of them, with the rack's beam and pegs built over it. */
function nets(made: Made, kit: Kit) {
  const g = made.root;
  const [w, h] = [2.44, 2.24];
  const panel = picture(made, 'nets', w, h);
  g.add(place(panel, [0, 0.5 + h / 2, 0.1]));
  const wood = kit.mat(0x6c6258);
  // the art's beam runs along the top of the picture: build it in 3D so the rack stands off the wall
  g.add(box(w * 0.98, 0.17, 0.14, wood, [0, 0.5 + h * 0.885, 0.13]));
  for (const x of [-0.94, 0.95]) {
    g.add(box(0.1, 0.5, 0.12, wood, [x, 0.5 + h * 0.72, 0.06]), rod([x, 0.5 + h * 0.66, 0.06], [x * 0.88, 0.5 + h * 0.86, 0.18], 0.06, wood));
  }
}

/** One piece of washing on the line: its picture, size and where it hangs along the line. */
const LAUNDRY: { w: number; h: number; x: number }[] = [
  { w: 0.72, h: 0.95, x: -1.38 },
  { w: 0.68, h: 1.11, x: -0.67 },
  { w: 0.6, h: 0.73, x: 0.03 },
  { w: 0.39, h: 0.89, x: 0.56 },
  { w: 0.62, h: 1.07, x: 1.1 },
];
const LINE = { half: 2.2, top: 2.3, sag: 0.18 };
/** How high the washing line hangs at `x` along it. */
export const lineHeight = (x: number) => LINE.top - LINE.sag * (1 - (x / LINE.half) ** 2);

/** How far a point of a piece of washing blows out of its line, `down` its height below the pegs (0 to 1). */
export function flutter(t: number, x: number, down: number, phase: number): number {
  const gust = 0.6 + 0.4 * Math.sin(t * 0.37 + phase);
  return (Math.sin(t * 3.1 + x * 5 + phase) * 0.07 + Math.sin(t * 5.3 + x * 9 + phase * 2) * 0.025) * gust * Math.max(0, down) ** 1.3;
}

function laundry(made: Made, kit: Kit) {
  const g = made.root;
  const post = kit.mat(0x76644f);
  const rock = kit.mat(0x8a8a84);
  for (const s of [-1, 1]) {
    const x = s * LINE.half;
    g.add(box(0.16, 2.5, 0.16, post, [x, 1.25, 0]), rod([x + s * 0.6, 0, 0.1], [x, 1.2, 0], 0.12, post));
    g.add(place(new THREE.Mesh(new THREE.DodecahedronGeometry(0.22), rock), [x + 0.12, 0.1, 0.12]), place(new THREE.Mesh(new THREE.DodecahedronGeometry(0.18), rock), [x - 0.15, 0.08, -0.1]));
    g.add(ring(0.11, 0.03, kit.mat(C.rope), [x, LINE.top + 0.02, 0]));
  }
  g.add(slack([-LINE.half, LINE.top, 0], [LINE.half, LINE.top, 0], LINE.sag, 0.035, kit.mat(C.rope)));
  const cloths: { mesh: THREE.Mesh; rest: Float32Array; h: number; phase: number }[] = [];
  LAUNDRY.forEach((p, i) => {
    const mesh = moving(picture(made, `laundry-${i + 1}`, p.w, p.h, 4, 6));
    mesh.geometry.translate(0, -p.h / 2, 0);
    place(mesh, [p.x, lineHeight(p.x) + 0.08, 0]);
    g.add(mesh);
    cloths.push({ mesh, rest: Float32Array.from(mesh.geometry.attributes.position.array), h: p.h, phase: i * 1.3 });
  });
  bake(g);
  made.update = (t) => {
    for (const c of cloths) {
      const pos = c.mesh.geometry.attributes.position as THREE.BufferAttribute;
      for (let k = 0; k < pos.count; k++) {
        const x = c.rest[k * 3];
        const down = -c.rest[k * 3 + 1] / c.h;
        pos.setZ(k, flutter(t, x + c.mesh.position.x, down, c.phase));
      }
      pos.needsUpdate = true;
    }
  };
  made.update(0);
}

function teaSign(made: Made, kit: Kit) {
  const g = made.root;
  const wood = kit.mat(0x6c503c);
  const lean = 0.2;
  const [w, h] = [0.86, 1.04];
  for (const s of [1, -1]) {
    // each face leans in toward the top bar; the painted board is the art's own, squared up
    const face = new THREE.Group();
    face.add(box(w + 0.06, h + 0.06, 0.04, kit.mat(0x5e6e74), [0, 0, -0.03]));
    const board = picture(made, 'tea-sign', w, h);
    face.add(place(board, [0, 0, 0]));
    g.add(place(face, [0, 0.36 + h / 2, s * 0.16], [s * -lean, s < 0 ? Math.PI : 0, 0]));
    for (const x of [-0.5, 0.5]) g.add(rod([x, 1.5, 0], [x, 0, s * 0.42], 0.09, wood));
  }
  g.add(cyl(0.07, 0.07, 1.2, 7, wood, [0, 1.52, 0], [0, 0, Math.PI / 2]));
  for (const x of [-0.27, 0.27]) g.add(ring(0.08, 0.03, kit.mat(0xc8b48c), [x, 1.46, 0.05], [0, Math.PI / 2, 0]));
  for (const x of [-0.5, 0.5]) g.add(rod([x, 0.5, -0.3], [x, 0.5, 0.3], 0.06, wood));
}

// ---------- gulls ----------

/** A gull: body and head in white, grey back and wings with black tips, a yellow beak and orange legs. */
export class Gull {
  readonly root = new THREE.Group();
  readonly wingL: THREE.Group;
  readonly wingR: THREE.Group;
  readonly head: THREE.Group;

  constructor(kit: Kit, legs: boolean) {
    const white = kit.mat(C.gull);
    const grey = kit.mat(C.gullGrey, { side: THREE.DoubleSide });
    const tip = kit.mat(C.gullTip, { side: THREE.DoubleSide });
    const body = new THREE.Group();
    body.add(ball(0.13, white, [0, 0, 0], [1, 0.9, 2.1]), ball(0.1, kit.mat(C.gullGrey), [0, 0.05, -0.05], [1.05, 0.6, 1.9]));
    body.add(place(new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.22, 4), grey), [0, 0.02, -0.36], [-Math.PI / 2 - 0.15, 0, 0]));
    this.head = moving(new THREE.Group());
    this.head.add(ball(0.085, white, [0, 0, 0]), place(new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.13, 4), kit.mat(C.beak)), [0, -0.015, 0.12], [Math.PI / 2, 0, 0]));
    this.head.add(ball(0.015, kit.mat(0x111111), [0.05, 0.03, 0.04]), ball(0.015, kit.mat(0x111111), [-0.05, 0.03, 0.04]));
    place(this.head, [0, 0.12, 0.27]);
    if (legs) for (const x of [-0.05, 0.05]) body.add(rod([x, -0.1, 0.02], [x, -0.26, 0.04], 0.025, kit.mat(C.gullLeg)));
    const wing = (s: number) => {
      const w = moving(new THREE.Group());
      w.add(box(0.3, 0.02, 0.18, grey, [s * 0.15, 0, 0]), box(0.26, 0.018, 0.13, grey, [s * 0.43, 0, 0]), box(0.13, 0.016, 0.09, tip, [s * 0.62, 0, 0]));
      return place(w, [s * 0.09, 0.1, 0.06]);
    };
    this.wingL = wing(1);
    this.wingR = wing(-1);
    this.root.add(body, this.head, this.wingL, this.wingR);
  }

  /**
   * Spreads the wings (`spread` 0 folded back along the body, 1 straight out), raises them by `raise` radians above
   * level, and turns the head by `look`.
   */
  pose(spread: number, raise: number, look: number) {
    const fold = 1 - spread;
    this.wingL.rotation.set(0, fold * 1.5, raise * spread - fold * 0.12);
    this.wingR.rotation.set(0, -fold * 1.5, -raise * spread + fold * 0.12);
    this.head.rotation.set(0, look, 0);
  }
}

/** Where a circling gull is `t` seconds in: a slow loop round the flock's middle, rising and falling. */
export function circling(t: number, i: number, radius: number): { x: number; y: number; z: number; heading: number; bank: number; raise: number } {
  const speed = 0.32 + i * 0.05;
  const a = t * speed + i * 2.1;
  const r = radius * (0.75 + 0.25 * Math.sin(t * 0.2 + i));
  // glide most of the time, beat the wings now and then
  const beating = Math.sin(t * 0.7 + i * 1.7) > 0.3;
  return {
    x: Math.cos(a) * r,
    z: Math.sin(a) * r,
    y: 9 + i * 1.4 + Math.sin(t * 0.5 + i) * 1.2,
    heading: -a,
    bank: 0.35,
    raise: beating ? Math.sin(t * 9 + i) * 0.6 : 0.08,
  };
}

/** A standing gull mostly looks about; every few seconds it stretches its wings up and calls. */
export function perching(t: number, phase: number): { spread: number; raise: number; look: number } {
  const loop = (t + phase * 3.7) % 9;
  if (loop > 7.2) {
    // wings open and lift, beat twice, fold again
    const k = (loop - 7.2) / 1.8;
    return { spread: Math.sin(k * Math.PI), raise: 0.9 + Math.sin(k * Math.PI * 4) * 0.35, look: 0 };
  }
  return { spread: 0, raise: 0, look: Math.sin(t * 0.6 + phase) * 0.7 * (Math.sin(t * 1.7 + phase) > 0 ? 1 : 0.3) };
}

function gulls(made: Made, kit: Kit, seed: number) {
  const flock = [0, 1, 2].map(() => new Gull(kit, false));
  const radius = 7 + (seed % 3);
  for (const gull of flock) {
    bake(gull.root);
    made.root.add(moving(gull.root));
  }
  made.update = (t) =>
    flock.forEach((gull, i) => {
      const p = circling(t, i + seed, radius);
      gull.root.position.set(p.x, p.y, p.z);
      gull.root.rotation.set(0, p.heading, p.bank, 'YXZ');
      gull.pose(1, p.raise, 0);
    });
  made.update(0);
}

function gull(made: Made, kit: Kit, seed: number) {
  const bird = new Gull(kit, true);
  bird.root.position.y = 0.21;
  bird.root.scale.setScalar(0.8);
  bake(bird.root);
  made.root.add(moving(bird.root));
  made.update = (t) => {
    const p = perching(t, seed);
    bird.pose(p.spread, p.raise, p.look);
  };
  made.update(0);
}

// ---------- the boats ----------

function skiff(made: Made, kit: Kit, seed: number) {
  const shape: HullShape = { length: 4.2, beam: 1.45, keel: 0.25, freeboard: 0.4, bowRise: 0.22, transom: 0.55, paint: [0x8a3a2c, 0xd8d2c4, 0x4f7898], edges: [0.04, 0.12] };
  const body = new THREE.Group();
  body.add(new THREE.Mesh(hullGeometry(shape), kit.mat(0xffffff, { colors: true, skin: 'paint', gloss: true })));
  // the inside: the same hull, a little smaller, seen from within in bare wood
  const inner = new THREE.Mesh(hullGeometry({ ...shape, paint: [0x9a8466], edges: [] }), kit.mat(0xffffff, { colors: true, side: THREE.BackSide, skin: 'plank' }));
  inner.scale.set(0.97, 0.98, 0.9);
  inner.position.y = 0.02;
  body.add(inner, new THREE.Mesh(deckGeometry(shape, 0.5, 1), kit.mat(0x8a7458)));
  const wood = kit.mat(0xa88a62);
  for (const x of [-1.2, -0.2, 0.8]) body.add(box(0.22, 0.04, 2 * widthAt(shape, x / shape.length + 0.5, 0.22) * 0.92, wood, [x, 0.22, 0]));
  // the gunwale along the top edge
  const rail = kit.mat(0xd8d2c4);
  for (const s of [1, -1])
    for (let i = 0; i < 8; i++) {
      const u0 = i / 8;
      const u1 = (i + 1) / 8;
      body.add(rod([(u0 - 0.5) * shape.length, sheerAt(shape, u0), s * halfBeam(shape, u0)], [(u1 - 0.5) * shape.length, sheerAt(shape, u1), s * halfBeam(shape, u1)], 0.06, rail));
    }
  // two oars laid across the seats, and a coil of rope at the bow
  body.add(rod([-1.7, 0.3, -0.2], [1.0, 0.28, 0.35], 0.06, wood), box(0.5, 0.02, 0.14, wood, [-1.55, 0.3, -0.17], [0, 0.2, 0]));
  body.add(rod([-1.5, 0.32, 0.3], [1.2, 0.3, -0.2], 0.06, wood), box(0.5, 0.02, 0.14, wood, [1.05, 0.3, -0.22], [0, 0.2, 0]));
  body.add(ring(0.16, 0.04, kit.mat(C.rope), [1.55, 0.36, 0]), ring(0.12, 0.04, kit.mat(C.rope), [1.55, 0.42, 0]));
  bake(body);
  riding(made, body, shape.length, shape.beam);
}

function trawler(made: Made, kit: Kit, seed: number) {
  const shape: HullShape = { length: 10, beam: 3.4, keel: 1.1, freeboard: 1.15, bowRise: 0.7, transom: 0.8, paint: [C.red, C.white, C.teal], edges: [0.1, 0.28] };
  const body = new THREE.Group();
  body.add(new THREE.Mesh(hullGeometry(shape), kit.mat(0xffffff, { colors: true, skin: 'hull', gloss: true })));
  const deckY = (u: number) => sheerAt(shape, u) - 0.25;
  body.add(new THREE.Mesh(deckGeometry(shape, 0.25), kit.mat(0x6e655a)));
  const metal = kit.mat(0x5a554f);
  rails(body, shape, 0.6, metal);
  // the wheelhouse stands forward of the middle, white with a teal roof and dark windows that glow at night
  const cabin = kit.lit(C.glass, 0xffd9a0);
  made.cabins.push(cabin);
  const hx = 1.0;
  const base = deckY(0.6);
  body.add(box(2.4, 1.8, 2.3, kit.mat(0xdcd4c4), [hx, base + 0.9, 0]));
  body.add(box(2.7, 0.18, 2.6, kit.mat(0x4a8a84), [hx, base + 1.9, 0]));
  body.add(box(0.05, 0.6, 1.9, cabin, [hx + 1.21, base + 1.3, 0]), box(1.1, 0.6, 0.05, cabin, [hx + 0.45, base + 1.3, 1.16]), box(1.8, 0.6, 0.05, cabin, [hx + 0.1, base + 1.3, -1.16]));
  body.add(box(0.6, 1.3, 0.05, kit.mat(0xc8c0b0), [hx - 0.5, base + 0.7, 1.17]));
  // the window frames (four panes a side, three ahead), the door's window and handle, the lamp beside it
  const sash = kit.mat(0xb8b0a0, { skin: 'cabin' });
  frames(body, sash, [hx + 1.24, base + 1.3, 0], 1.9, 0.6, 'x', 3, 1, 0.06);
  frames(body, sash, [hx + 0.1, base + 1.3, -1.19], 1.8, 0.6, 'z', 4, 1, 0.06);
  frames(body, sash, [hx + 0.45, base + 1.3, 1.19], 1.1, 0.6, 'z', 2, 1, 0.06);
  body.add(box(0.26, 0.3, 0.03, cabin, [hx - 0.5, base + 1.05, 1.2]), box(0.08, 0.04, 0.05, kit.mat(C.ironDark), [hx - 0.3, base + 0.65, 1.21]));
  const lamp = kit.lit(0xe8c890, 0xffc070);
  made.cabins.push(lamp);
  body.add(box(0.14, 0.2, 0.12, lamp, [hx - 0.05, base + 1.15, 1.22]), box(0.18, 0.04, 0.16, kit.mat(C.iron), [hx - 0.05, base + 1.27, 1.22]));
  // rust run down from the cabin's corners and the roof's edge
  const runs = kit.mat(C.rust, { skin: 'rust' });
  for (const [x, z] of [[hx - 1.21, 1.16], [hx + 1.21, 1.16], [hx + 1.21, -1.16], [hx - 1.21, -1.16]]) body.add(box(0.05, 0.6, 0.05, runs, [x, base + 1.4, z]));
  // a coil of rope and two mooring posts on the foredeck, a fish box aft
  coil(body, kit.mat(C.rope), [3.3, deckY(0.85), 0.6], 0.32, 4);
  for (const z of [-0.9, 0.9]) body.add(cyl(0.1, 0.12, 0.3, 8, kit.mat(C.iron), [3.9, deckY(0.88) + 0.15, z]), cyl(0.15, 0.15, 0.05, 8, kit.mat(C.iron), [3.9, deckY(0.88) + 0.32, z]));
  // on the roof: the radar, a dome, the exhaust and a lattice mast with its lamps
  const roof = base + 2.0;
  body.add(box(0.8, 0.2, 0.3, kit.mat(0xe8e8e2), [hx + 0.6, roof + 0.45, 0]), cyl(0.06, 0.06, 0.35, 5, metal, [hx + 0.6, roof + 0.18, 0]));
  body.add(ball(0.22, kit.mat(0xe8e8e2), [hx + 0.8, roof + 0.1, -0.7], [1, 0.8, 1]));
  body.add(rod([hx - 0.6, roof, -0.8], [hx - 0.6, roof + 0.9, -0.8], 0.2, kit.mat(C.rust), 6));
  for (const [x, z] of [[-0.3, -0.4], [0.3, -0.4], [-0.3, 0.4], [0.3, 0.4]]) body.add(rod([hx + x, roof, z], [hx + x * 0.3, roof + 2.4, z * 0.3], 0.07, metal));
  body.add(rod([hx, roof + 2.4, 0], [hx, roof + 3.3, 0], 0.05, metal), box(0.06, 0.06, 1.2, metal, [hx, roof + 2.9, 0]), box(0.06, 0.06, 0.8, metal, [hx, roof + 1.6, 0]));
  body.add(rod([hx + 0.4, roof, 0.9], [hx + 0.4, roof + 1.5, 0.9], 0.03, metal), rod([hx - 0.1, roof, -0.9], [hx - 0.1, roof + 1.8, -0.9], 0.03, metal));
  // aft: the winch drum wound with rope, and the A-frame gantry the net hangs from
  const sx = -3.2;
  const deck = deckY(0.18);
  body.add(cyl(0.38, 0.38, 0.9, 10, kit.mat(C.rope), [-1.3, deck + 0.5, 0], [Math.PI / 2, 0, 0]));
  for (const z of [-0.5, 0.5]) body.add(cyl(0.5, 0.5, 0.08, 10, kit.mat(C.rust), [-1.3, deck + 0.5, z], [Math.PI / 2, 0, 0]));
  body.add(box(0.6, 0.4, 0.9, kit.mat(0x9a7a52), [-2.4, deck + 0.2, 0.6]));
  const gantry = kit.mat(0x8a8078);
  for (const z of [-1.2, 1.2]) body.add(rod([sx + 0.6, deck, z], [sx - 0.4, deck + 3.6, z * 0.9], 0.18, gantry));
  body.add(rod([sx - 0.4, deck + 3.6, -1.15], [sx - 0.4, deck + 3.6, 1.15], 0.18, gantry), rod([hx - 0.3, roof + 2.2, 0], [sx - 0.4, deck + 3.6, 0], 0.06, metal));
  for (const z of [-0.6, 0.6]) body.add(rod([sx - 0.4, deck + 3.6, z], [sx + 2.4, deck + 0.3, z * 1.6], 0.025, metal));
  // the net hangs under the gantry and swings with the roll of the boat
  const net = moving(new THREE.Group());
  const pic = picture(made, 'trawler-net', 1.3, 2.9);
  pic.geometry.translate(0, -1.45, 0);
  const pic2 = picture(made, 'trawler-net', 1.3, 2.9);
  pic2.geometry.translate(0, -1.45, 0);
  net.add(place(pic, [0, 0, 0.3]), place(pic2, [0.1, 0, -0.35], [0, 0.3, 0]));
  place(net, [sx - 0.4, deck + 3.55, 0]);
  body.add(net);
  bake(body);
  riding(made, body, shape.length, shape.beam);
  const ride = made.update!;
  made.update = (t) => {
    ride(t);
    net.rotation.x = Math.sin(t * 0.8 + seed * 1.3 * 1.3) * -0.09 + Math.sin(t * 1.9) * 0.03;
    net.rotation.z = Math.sin(t * 0.6 + seed) * 0.05;
  };
  made.update(0);
}

function cargo(made: Made, kit: Kit, seed: number) {
  const shape: HullShape = { length: 13, beam: 4, keel: 1.3, freeboard: 1.4, bowRise: 0.9, transom: 0.85, paint: [C.red, C.white, C.navy], edges: [0.15, 0.35] };
  const body = new THREE.Group();
  body.add(new THREE.Mesh(hullGeometry(shape), kit.mat(0xffffff, { colors: true, skin: 'hull', gloss: true })));
  const deckY = (u: number) => sheerAt(shape, u) - 0.2;
  body.add(new THREE.Mesh(deckGeometry(shape, 0.2), kit.mat(0x5e5a54)));
  const metal = kit.mat(0x3a3a3c);
  rails(body, shape, 0.7, metal, 0.3);
  // old tyres hung along the side as fenders
  const tyre = kit.mat(0x222222);
  for (const x of [-4, -1.5, 1, 3.5])
    for (const s of [1, -1]) body.add(ring(0.32, 0.12, tyre, [x, 0.6, s * (halfBeam(shape, x / shape.length + 0.5) + 0.05)], [0, 0, 0]));
  // the superstructure aft: white, two decks, red trim, the bridge windows glowing at night
  const cabin = kit.lit(C.glass, 0xffd9a0);
  made.cabins.push(cabin);
  const white = kit.mat(0xe2ddd2);
  const trim = kit.mat(0xa8402e);
  const ax = -4.3;
  const d0 = deckY(0.17);
  body.add(box(3.2, 1.7, 3.2, white, [ax, d0 + 0.85, 0]), box(3.4, 0.14, 3.4, trim, [ax, d0 + 1.75, 0]));
  body.add(box(2.4, 1.3, 2.8, white, [ax + 0.2, d0 + 2.45, 0]), box(2.6, 0.14, 3.0, trim, [ax + 0.2, d0 + 3.15, 0]));
  for (const s of [1, -1]) {
    for (const x of [-1, -0.2, 0.6]) body.add(box(0.5, 0.45, 0.05, cabin, [ax + x, d0 + 1.0, s * 1.61]));
    body.add(box(2.0, 0.45, 0.05, cabin, [ax + 0.2, d0 + 2.6, s * 1.41]));
  }
  body.add(box(0.05, 0.5, 2.3, cabin, [ax + 1.41, d0 + 2.6, 0]), box(0.05, 1.2, 0.7, kit.mat(0x3f6a52), [ax + 1.61, d0 + 0.65, 0.8]));
  // frames round the bridge windows (five panes ahead, four a side) and the portholes, the door's window
  const sash = kit.mat(0xc8c2b4, { skin: 'cabin' });
  frames(body, sash, [ax + 1.44, d0 + 2.6, 0], 2.3, 0.5, 'x', 5, 1, 0.06);
  for (const s of [1, -1]) {
    frames(body, sash, [ax + 0.2, d0 + 2.6, s * 1.44], 2.0, 0.45, 'z', 4, 1, 0.06);
    for (const x of [-1, -0.2, 0.6]) frames(body, sash, [ax + x, d0 + 1.0, s * 1.64], 0.5, 0.45, 'z', 1, 1, 0.06);
  }
  body.add(box(0.03, 0.3, 0.3, cabin, [ax + 1.64, d0 + 0.95, 0.8]));
  // the fenders hang on ropes from the rail
  const rope = kit.mat(C.rope);
  for (const x of [-4, -1.5, 1, 3.5])
    for (const s of [1, -1]) {
      const z = s * (halfBeam(shape, x / shape.length + 0.5) + 0.05);
      body.add(rod([x, 0.9, z], [x, sheerAt(shape, x / shape.length + 0.5) + 0.05, z * 0.97], 0.04, rope));
    }
  // an anchor on each side of the bow, in its hawse frame
  const anchorIron = kit.mat(C.iron);
  for (const s of [1, -1]) {
    const ax2 = 5.0;
    const z = s * (halfBeam(shape, ax2 / shape.length + 0.5) + 0.06);
    const a = new THREE.Group();
    a.add(box(0.06, 0.7, 0.05, anchorIron, [0, 0, 0]), box(0.36, 0.06, 0.05, anchorIron, [0, 0.28, 0]), ring(0.07, 0.025, anchorIron, [0, 0.4, 0], [0, 0, 0]));
    a.add(ring(0.28, 0.035, anchorIron, [0, -0.08, 0], [0, 0, Math.PI], Math.PI));
    for (const k of [-1, 1]) a.add(place(new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.16, 4), anchorIron), [k * 0.28, -0.04, 0], [0, 0, -k * 0.5]));
    a.add(box(0.34, 0.06, 0.04, anchorIron, [0, 0.52, 0]), box(0.05, 0.2, 0.04, anchorIron, [-0.15, 0.44, 0]), box(0.05, 0.2, 0.04, anchorIron, [0.15, 0.44, 0]));
    body.add(place(a, [ax2, 1.2, z], [0, s > 0 ? -0.25 : Math.PI + 0.25, 0]));
  }
  body.add(ring(0.25, 0.07, kit.mat(0xd9603a), [ax + 1.62, d0 + 1.25, -0.6], [0, Math.PI / 2, 0]));
  // funnel, mast and lamps
  body.add(cyl(0.3, 0.34, 1.2, 8, kit.mat(0x222428), [ax - 0.8, d0 + 3.8, 0]), cyl(0.31, 0.31, 0.22, 8, trim, [ax - 0.8, d0 + 3.7, 0]));
  body.add(rod([ax + 0.6, d0 + 3.2, 0], [ax + 0.6, d0 + 5.4, 0], 0.08, metal), box(0.06, 0.06, 1.4, metal, [ax + 0.6, d0 + 4.8, 0]));
  body.add(box(0.5, 0.3, 0.3, kit.mat(0xe8e8e2), [ax + 0.7, d0 + 3.4, 0.9]));
  // the cargo: wooden crates and green tarpaulin bales amidships, and a yellow deck crane forward
  const crate = kit.mat(0x9a7448);
  const crateDark = kit.mat(0x7a5a38);
  const d1 = deckY(0.45);
  for (const [x, z, y, m] of [
    [-1.8, -0.8, 0, crate],
    [-1.8, 0.6, 0, crateDark],
    [-0.8, -0.8, 0, crateDark],
    [-0.8, 0.6, 0, crate],
    [-1.8, -0.1, 0.8, crate],
    [-0.8, 0.0, 0.8, crate],
  ] as [number, number, number, THREE.Material][])
    body.add(box(0.95, 0.78, 1.2, m, [x, d1 + y + 0.39, z]));
  const tarp = kit.mat(0x5e6e4a);
  body.add(box(1.4, 0.9, 1.3, tarp, [0.5, d1 + 0.45, -0.7]), box(1.4, 0.8, 1.2, tarp, [0.6, d1 + 0.4, 0.75]), box(1.1, 0.6, 1.0, kit.mat(0x6e7e58), [0.55, d1 + 1.15, 0]));
  // ropes lashing the tarpaulins down, and the crates' battens
  for (const x of [0.15, 0.85]) body.add(box(0.05, 0.05, 2.7, rope, [x, d1 + 0.92, 0]), box(0.05, 1.5, 0.05, rope, [x, d1 + 0.45, 1.36]), box(0.05, 1.5, 0.05, rope, [x, d1 + 0.45, -1.36]));
  for (const [x, z, y] of [[-1.8, -0.8, 0], [-1.8, 0.6, 0], [-0.8, -0.8, 0], [-0.8, 0.6, 0]]) for (const s of [1, -1]) body.add(rod([x - 0.45, d1 + y + 0.05, z + s * 0.61], [x + 0.45, d1 + y + 0.73, z + s * 0.61], 0.05, crateDark));
  const crane = kit.mat(C.yellow);
  const cx = 2.6;
  const d2 = deckY(0.7);
  body.add(cyl(0.2, 0.26, 2.6, 8, crane, [cx, d2 + 1.3, 0]), rod([cx, d2 + 2.4, 0], [cx - 2.2, d2 + 3.5, 0], 0.18, crane));
  body.add(rod([cx - 2.2, d2 + 3.45, 0], [cx - 2.2, d2 + 1.7, 0], 0.02, metal), box(0.2, 0.25, 0.15, kit.mat(0x444444), [cx - 2.2, d2 + 1.6, 0]));
  body.add(box(0.15, 0.1, 0.5, metal, [5.8, sheerAt(shape, 0.95) + 0.05, 0]));
  bake(body);
  riding(made, body, shape.length, shape.beam);
}

// ---------- the crane ----------

/** How far the crane has slewed its boom (radians, 0 out over the water) and how the hook swings, `t` seconds in. */
export function craneSwing(t: number, phase: number): { slew: number; swingX: number; swingZ: number } {
  const slew = Math.sin(t * 0.11 + phase) * 0.55;
  const speed = Math.cos(t * 0.11 + phase) * 0.11 * 0.55;
  return { slew, swingX: Math.sin(t * 1.05) * 0.06 + speed * 0.8, swingZ: Math.sin(t * 0.8 + 1) * 0.05 };
}

function crane(made: Made, kit: Kit, seed: number) {
  const g = made.root;
  const steel = kit.mat(C.steel);
  const yellow = kit.mat(C.yellow);
  const rust = kit.mat(C.rust);
  const concrete = kit.mat(C.concrete);
  // four tapered legs on concrete footings, braced crosswise, under a yellow ring girder
  const foot = 1.6;
  const top = 0.9;
  const legH = 3.2;
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    g.add(box(0.8, 0.4, 0.8, concrete, [x * foot, 0.2, z * foot]));
    g.add(box(0.5, 0.08, 0.5, rust, [x * foot, 0.44, z * foot]));
    g.add(rod([x * foot, 0.4, z * foot], [x * top, legH, z * top], 0.34, steel));
  }
  for (const s of [-1, 1]) {
    g.add(rod([-foot * 0.95, 0.9, s * foot * 0.95], [top * 1.05, legH - 0.5, s * top * 1.05], 0.1, steel), rod([foot * 0.95, 0.9, s * foot * 0.95], [-top * 1.05, legH - 0.5, s * top * 1.05], 0.1, steel));
    g.add(rod([s * foot * 0.95, 0.9, -foot * 0.95], [s * top * 1.05, legH - 0.5, top * 1.05], 0.1, steel), rod([s * foot * 0.95, 0.9, foot * 0.95], [s * top * 1.05, legH - 0.5, -top * 1.05], 0.1, steel));
  }
  g.add(box(2.4, 0.55, 2.4, yellow, [0, legH + 0.1, 0]));
  g.add(cyl(1.05, 1.15, 0.35, 14, kit.mat(0x4a4642), [0, legH + 0.55, 0]), cyl(1.15, 1.15, 0.08, 14, rust, [0, legH + 0.42, 0]));
  // a ladder up one leg
  const ladder = (x: number, k: number): V3 => [foot + 0.35 + x + (top + 0.2 - foot) * k, 0.4 + (legH - 0.2) * k, foot + 0.1 + (top + 0.5 - foot) * k];
  for (const x of [-0.18, 0.18]) g.add(rod(ladder(x, 0), ladder(x, 1), 0.04, yellow));
  for (let i = 1; i < 11; i++) g.add(rod(ladder(-0.18, i / 11), ladder(0.18, i / 11), 0.03, yellow));
  // bolts round the ring girder and the slewing ring, and on the footings' plates
  const bolt = kit.mat(0x3a3330, { skin: null });
  rivets(g, bolt, [0, legH + 0.42, 0], 1.17, 32, 0.06);
  rivets(g, bolt, [0, legH + 0.62, 0], 1.12, 28, 0.05);
  for (const s of [-1, 1]) for (let i = 0; i < 7; i++) g.add(box(0.06, 0.06, 0.04, bolt, [-1.05 + i * 0.35, legH + 0.25, s * 1.21]), box(0.04, 0.06, 0.06, bolt, [s * 1.21, legH + 0.25, -1.05 + i * 0.35]));
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.add(box(0.06, 0.05, 0.06, bolt, [x * foot + a * 0.18, 0.5, z * foot + b * 0.18]));
  // the slewing top: the cab with its walkway and rails, the winch, the boom and the hook
  const top3 = moving(new THREE.Group());
  top3.position.y = legH + 0.72;
  const cabMat = kit.mat(0xd7a236);
  top3.add(box(2.8, 0.12, 2.9, steel, [0, 0.06, 0]));
  top3.add(box(2.2, 2.0, 2.2, cabMat, [-0.15, 1.12, 0.2]));
  top3.add(box(2.4, 0.16, 2.4, kit.mat(0x5d5b56), [-0.15, 2.2, 0.2]), box(1.8, 0.14, 1.8, kit.mat(0x5d5b56), [-0.15, 2.34, 0.2]));
  const cab = kit.lit(C.glass, 0xffd9a0);
  made.cabins.push(cab);
  // the boom points to -z; the windows look along it and out to the street side
  top3.add(box(1.6, 0.85, 0.05, cab, [0.05, 1.45, -0.91]), box(0.05, 0.85, 1.3, cab, [0.96, 1.45, 0.3]), box(0.7, 1.4, 0.05, kit.mat(0x6a6c6c), [-0.6, 0.85, 1.31]));
  // window frames and glazing bars, a small window in the door, and a louvred vent in the wall beside it
  const frame = kit.mat(0x8a6a2a, { skin: 'yellow' });
  frames(top3, frame, [0.05, 1.45, -0.94], 1.6, 0.85, 'z', 3, 2);
  frames(top3, frame, [0.99, 1.45, 0.3], 1.3, 0.85, 'x', 2, 2);
  top3.add(box(0.3, 0.36, 0.03, cab, [-0.6, 1.25, 1.33]));
  frames(top3, kit.mat(0x5a5c5c, { skin: 'steel' }), [-0.6, 1.25, 1.345], 0.3, 0.36, 'z', 1, 1, 0.04);
  top3.add(box(0.5, 0.4, 0.04, kit.mat(0x3a3a3a), [0.25, 1.7, 1.32]));
  for (let i = 0; i < 5; i++) top3.add(box(0.5, 0.035, 0.07, frame, [0.25, 1.55 + i * 0.075, 1.35], [0.6, 0, 0]));
  top3.add(box(0.04, 0.04, 0.04, kit.mat(0x2a2a2a), [-0.42, 0.9, 1.35]));
  for (const s of [-1, 1]) {
    top3.add(rod([s * 1.38, 0.1, -1.4], [s * 1.38, 0.1, 1.4], 0.05, yellow), rod([s * 1.38, 0.9, -1.4], [s * 1.38, 0.9, 1.4], 0.05, yellow));
    for (const z of [-1.4, 0, 1.4]) top3.add(rod([s * 1.38, 0.1, z], [s * 1.38, 0.9, z], 0.05, yellow));
  }
  top3.add(cyl(0.12, 0.12, 0.5, 6, kit.mat(0x4a4642), [-0.9, 2.6, 0.9]));
  top3.add(cyl(0.32, 0.32, 0.8, 10, kit.mat(0x4a4642), [-0.15, 2.75, 0.6], [0, 0, Math.PI / 2]));
  // the hoist cable wound round the drum, and a cap on the stove pipe
  for (let i = 0; i < 9; i++) top3.add(ring(0.33, 0.028, kit.mat(0x2e2c2a, { skin: null }), [-0.5 + i * 0.087, 2.75, 0.6], [0, Math.PI / 2, 0]));
  top3.add(box(0.3, 0.06, 0.3, kit.mat(0x4a4642), [-0.9, 2.88, 0.9]));
  for (const x of [-0.6, 0.3]) top3.add(box(0.12, 0.7, 0.5, yellow, [x, 2.65, 0.6]));
  // the boom: two lattice chords rising from the cab front to the tip, laced with diagonals
  const boomLen = 9;
  const rise = 0.75; // radians above level
  const root: V3 = [0, 1.0, -1.2];
  const tip: V3 = [0, root[1] + Math.sin(rise) * boomLen, root[2] - Math.cos(rise) * boomLen];
  const along = (k: number, s: number, lift = 0): V3 => {
    const w = 0.45 * (1 - k * 0.6);
    return [s * w, root[1] + (tip[1] - root[1]) * k + lift, root[2] + (tip[2] - root[2]) * k];
  };
  for (const s of [-1, 1]) {
    top3.add(rod(along(0, s), along(1, s), 0.16, yellow), rod(along(0, s, 0.45), along(1, s, 0.1), 0.12, yellow));
    for (let i = 0; i < 6; i++) top3.add(rod(along(i / 6, s), along((i + 1) / 6, s, 0.45 - ((i + 1) / 6) * 0.35), 0.07, yellow));
  }
  for (let i = 1; i < 6; i++) top3.add(rod(along(i / 6, -1), along(i / 6, 1), 0.06, yellow));
  top3.add(cyl(0.3, 0.3, 0.18, 10, kit.mat(0x3a3836), [0, tip[1], tip[2]], [0, 0, Math.PI / 2]));
  // the hoist cables from the winch to the tip
  for (const x of [-0.08, 0.08]) top3.add(rod([x, 2.9, 0.6], [x, tip[1] + 0.25, tip[2]], 0.03, kit.mat(0x2a2a2a)));
  const hook = moving(new THREE.Group());
  const drop = 4.2;
  for (const x of [-0.1, 0.1]) hook.add(rod([x, 0, 0], [x, -drop, 0], 0.03, kit.mat(0x2a2a2a)));
  hook.add(box(0.42, 0.55, 0.3, yellow, [0, -drop - 0.25, 0]));
  for (const y of [-0.08, -0.3]) hook.add(box(0.43, 0.08, 0.31, kit.mat(0x222222), [0, -drop + y, 0], [0, 0, 0.5]));
  hook.add(ring(0.17, 0.05, rust, [0, -drop - 0.75, 0], [0, 0, -0.6], Math.PI * 1.4), cyl(0.04, 0.04, 0.2, 5, rust, [0, -drop - 0.55, 0]));
  place(hook, tip);
  top3.add(hook);
  g.add(top3);
  bake(g);
  made.update = (t) => {
    const s = craneSwing(t, seed);
    top3.rotation.y = s.slew;
    hook.rotation.set(s.swingX, 0, s.swingZ);
  };
  made.update(0);
}

// ---------- the lighthouse ----------

/** The Greybay lighthouse on its rock: a tapering stone tower with a brass lantern, and the keeper's cottage. */
function lighthouse(made: Made, kit: Kit) {
  const g = made.root;
  const rnd = seeded(31);
  // the rock: tumbled boulders in a ring round a flat top
  const rocks = [kit.mat(C.rock), kit.mat(C.rockLight)];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const r = 6 + rnd() * 1.6;
    const s = 1.6 + rnd() * 1.6;
    const rock = place(new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), rocks[i % 2]), [Math.cos(a) * r, -0.4 + rnd() * 0.6, Math.sin(a) * r], [rnd() * 3, rnd() * 3, rnd() * 3]);
    rock.scale.set(1.2, 0.8, 1);
    g.add(rock);
  }
  g.add(cyl(6.2, 7.2, 2.4, 12, rocks[0], [0, 0.2, 0]));
  const grass = kit.mat(C.grass);
  for (let i = 0; i < 12; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 4 + rnd() * 2.2;
    g.add(place(new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.9, 4), grass), [Math.cos(a) * r, 1.75, Math.sin(a) * r], [0, rnd(), (rnd() - 0.5) * 0.5]));
  }
  // the stone platform and steps down to the water
  const stone = kit.mat(C.stone);
  const stoneDark = kit.mat(0x9a8e7c);
  g.add(box(9, 1.0, 7, stoneDark, [-0.5, 1.9, 0.5]));
  for (let i = 0; i < 6; i++) g.add(box(1.6, 0.3, 0.5, stoneDark, [2.6, 2.25 - i * 0.38, 4.2 + i * 0.45]));
  const rail = kit.mat(0x7a3e26);
  for (let i = 0; i < 6; i++) g.add(rod([3.5, 2.4 - i * 0.38, 4.2 + i * 0.45], [3.5, 3.1 - i * 0.38, 4.2 + i * 0.45], 0.08, rail));
  g.add(rod([3.5, 3.1, 4.2], [3.5, 1.2, 6.5], 0.05, kit.mat(C.rope)));
  for (let i = 0; i < 6; i++) g.add(rod([-4.6 + i * 1.3, 2.4, 3.95], [-4.6 + i * 1.3, 3.1, 3.95], 0.08, rail));
  g.add(slack([-4.6, 3.0, 3.95], [1.9, 3.0, 3.95], 0.12, 0.05, kit.mat(C.rope)));
  // the tower: ten-sided, tapering, with rust streaks, arched windows and a corbelled gallery
  const tx = 1.8;
  const base = 2.4;
  const height = 13;
  g.add(cyl(1.9, 2.5, height, 10, stone, [tx, base + height / 2, -0.4]));
  g.add(cyl(2.55, 2.6, 0.6, 10, stoneDark, [tx, base + 0.3, -0.4]), cyl(2.15, 2.2, 0.18, 10, kit.mat(0x8a5a3a), [tx, base + 6, -0.4]));
  // courses of darker stone, and rust run down from the gallery
  const rTower = (y: number) => 2.5 - (y / height) * 0.6;
  for (const y of [2.2, 4.6, 8.4, 10.2, 12.2]) g.add(cyl(rTower(y + 0.25) + 0.02, rTower(y) + 0.02, 0.5, 10, stoneDark, [tx, base + y + 0.25, -0.4]));
  for (const [a, y, len] of [
    [0.9, 9.5, 3],
    [0.45, 11, 2],
    [-0.5, 10, 4],
  ])
    g.add(box(0.14, len, 0.06, kit.mat(0x9a6a40), [tx + Math.sin(a) * rTower(y), base + y + 0.4, -0.4 + Math.cos(a) * rTower(y)], [0, a, 0]));
  const win = kit.lit(0x3a2a18, 0xffc070);
  made.windows.push(win);
  for (const [y, a] of [
    [4, 0.2],
    [7.6, 0.25],
    [10.6, 0.15],
  ]) {
    const r = rTower(y);
    g.add(box(0.5, 0.85, 0.2, win, [tx + Math.sin(a) * r, base + y, -0.4 + Math.cos(a) * r], [0, a, 0]));
    g.add(box(0.72, 0.12, 0.3, stoneDark, [tx + Math.sin(a) * (r + 0.05), base + y - 0.48, -0.4 + Math.cos(a) * (r + 0.05)], [0, a, 0]));
  }
  const gallery = base + height;
  g.add(cyl(2.6, 1.9, 0.9, 10, stoneDark, [tx, gallery + 0.1, -0.4]), cyl(2.7, 2.7, 0.22, 10, stone, [tx, gallery + 0.6, -0.4]));
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    g.add(rod([tx + Math.cos(a) * 2.55, gallery + 0.7, -0.4 + Math.sin(a) * 2.55], [tx + Math.cos(a) * 2.55, gallery + 1.6, -0.4 + Math.sin(a) * 2.55], 0.06, rail));
  }
  g.add(ring(2.55, 0.05, rail, [tx, gallery + 1.6, -0.4]));
  // the lantern room: glowing glass in brass, under a copper dome and a finial
  const lamp = kit.lit(0x6a5020, 0xffd27a);
  made.windows.push(lamp);
  const brass = kit.mat(C.copper);
  g.add(cyl(1.5, 1.5, 0.5, 10, brass, [tx, gallery + 0.95, -0.4]));
  g.add(cyl(1.35, 1.35, 1.9, 10, lamp, [tx, gallery + 2.15, -0.4]));
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    g.add(rod([tx + Math.cos(a) * 1.38, gallery + 1.2, -0.4 + Math.sin(a) * 1.38], [tx + Math.cos(a) * 1.38, gallery + 3.1, -0.4 + Math.sin(a) * 1.38], 0.07, brass));
  }
  g.add(place(new THREE.Mesh(new THREE.SphereGeometry(1.55, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), brass), [tx, gallery + 3.1, -0.4]));
  g.add(cyl(0.05, 0.12, 0.8, 6, brass, [tx, gallery + 4.9, -0.4]), ball(0.18, brass, [tx, gallery + 4.65, -0.4]));
  made.beamAt = [tx, gallery + 2.15, -0.4];
  // the keeper's cottage against the tower: stone walls, a red tiled roof with a dormer, a chimney with two pots
  const cx = -2.2;
  const wall = kit.mat(0xa89e8e);
  const roof = kit.mat(C.roofRed);
  g.add(box(4.6, 2.6, 3.6, wall, [cx, base + 1.3, 0.6]));
  const gable = new THREE.Shape([new THREE.Vector2(-2.1, 0), new THREE.Vector2(2.1, 0), new THREE.Vector2(0, 1.8)]);
  const gableGeo = new THREE.ExtrudeGeometry(gable, { depth: 4.6, bevelEnabled: false });
  gableGeo.translate(0, 0, -2.3);
  gableGeo.rotateY(Math.PI / 2);
  g.add(place(new THREE.Mesh(gableGeo, wall), [cx, base + 2.6, 0.6]));
  const slope = Math.atan2(1.8, 2.1);
  const slopeLen = Math.hypot(1.8, 2.1) + 0.3;
  for (const s of [1, -1]) g.add(box(5.0, 0.16, slopeLen, roof, [cx, base + 2.6 + 0.95, 0.6 + s * 1.0], [s * slope, 0, 0]));
  g.add(box(1.0, 0.9, 0.9, wall, [cx + 0.2, base + 3.1, 2.0]), box(1.2, 0.12, 1.2, roof, [cx + 0.2, base + 3.62, 2.05], [0.4, 0, 0]));
  g.add(box(0.5, 0.45, 0.05, win, [cx + 0.2, base + 3.1, 2.46]));
  g.add(box(0.8, 1.6, 0.8, wall, [cx - 1.8, base + 4.1, 0.2]));
  for (const x of [-0.15, 0.15]) g.add(cyl(0.1, 0.1, 0.4, 6, kit.mat(0x9a4a30), [cx - 1.8 + x, base + 5.1, 0.2]));
  const shutter = kit.mat(0x4f6a4a);
  for (const x of [-1.4, 0.0]) {
    g.add(box(0.7, 0.9, 0.05, win, [cx + x, base + 1.4, 2.42]));
    for (const s of [-1, 1]) g.add(box(0.28, 0.95, 0.06, shutter, [cx + x + s * 0.5, base + 1.4, 2.43]));
  }
  g.add(box(0.8, 1.7, 0.06, kit.mat(0x3f5a40), [cx + 1.5, base + 0.85, 2.42]), box(1.2, 0.12, 0.8, roof, [cx + 1.5, base + 2.0, 2.7], [0.35, 0, 0]));
  // the lamp by the door
  g.add(ball(0.12, win, [cx + 0.9, base + 1.9, 2.5]));
}

// ---------- making one ----------

const BUILDERS: Record<PropKind, (made: Made, kit: Kit, seed: number) => void> = {
  lamp,
  bollard,
  crate: crates,
  barrels,
  stall,
  cart,
  bench,
  nets,
  laundry,
  teasign: teaSign,
  gulls,
  gull,
  skiff,
  trawler,
  cargo,
  crane,
  lighthouse,
  camera,
};

/** The old dock camera post, which has no art of its own yet. */
function camera(made: Made, kit: Kit) {
  const g = made.root;
  g.add(cyl(0.06, 0.08, 3.4, 6, kit.mat(0x2a2f38), [0, 1.7, 0]));
  g.add(box(0.3, 0.26, 0.6, kit.mat(0xd8dce4), [0, 3.4, -0.2], [0.35, 0, 0]));
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 4), new THREE.MeshBasicMaterial({ color: 0xff3020 }));
  g.add(place(led, [0.1, 3.42, -0.52]));
}

/** Builds a prop of this kind. `seed` varies the details (the crates' stack, the gulls' loop, the boats' rocking). */
export function makeProp(kind: PropKind, seed = 0): Made {
  const made: Made = { root: new THREE.Group(), windows: [], cabins: [], pictures: [], skins: [] };
  BUILDERS[kind](made, new Kit(made), seed);
  // props that move merged their own parts; the rest are merged here
  if (!made.update) bake(made.root);
  return made;
}

/** A seed for a prop from where it stands, so each one moves a little differently. */
export const propSeed = (p: Prop): number => Math.abs(p.at[0] * 1.37 + p.at[1] * 0.71) % 10;

/**
 * Builds a prop where the town file puts it: at its spot, turned by `turn` degrees (anticlockwise seen from above;
 * 0 faces south, toward the street's camera) and raised `y` metres (a gull on a bollard).
 */
export function placeProp(p: Prop): Made {
  const made = makeProp(p.kind, propSeed(p));
  made.root.position.set(p.at[0], p.y ?? 0, p.at[1]);
  made.root.rotation.y = ((p.turn ?? 0) * Math.PI) / 180;
  return made;
}

/** Spots round a prop the detective can't walk through (each a circle as wide as a person), in town space. */
export function propSolids(p: Prop): Vec2[] {
  const local: Vec2[] = (
    {
      stall: [[-1.1, 0], [0, 0.1], [1.1, 0], [-1.6, 0.3]],
      cart: [[-0.6, 0], [0.4, 0], [1.2, 0]],
      bench: [[-0.6, 0], [0.6, 0]],
      barrels: [[0, 0]],
      crate: [[0, 0]],
      laundry: [[-2.2, 0], [2.2, 0]],
      teasign: [[0, 0]],
      crane: [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]],
      lamp: [],
      bollard: [],
      nets: [],
      gulls: [],
      gull: [],
      skiff: [],
      trawler: [],
      cargo: [],
      lighthouse: [],
      camera: [],
    } satisfies Record<PropKind, Vec2[]>
  )[p.kind];
  const a = ((p.turn ?? 0) * Math.PI) / 180;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  return local.map(([x, z]): Vec2 => [p.at[0] + x * c + z * s, p.at[1] - x * s + z * c]);
}

// ---------- distant props ----------

/**
 * A prop can be swapped for one box when it is far off: it moves nothing, glows nothing, and is not a hull or a
 * street lamp (those keep their look), and it is not already drawn as one of SHARED_KINDS.
 */
export function farPropEligible(kind: PropKind, made: Made, contact: boolean): boolean {
  return !contact && !made.update && !made.hull && !made.lantern && !made.beamAt && made.windows.length === 0 && made.cabins.length === 0 && !SHARED_KINDS.includes(kind);
}

/**
 * The far look of a prop: one box the size of the prop, painted the average colour of its parts. Call it while the
 * root is at the origin with no turn, since the box is measured from there.
 */
export function farProp(made: Made): THREE.Mesh {
  const box = new THREE.Box3().setFromObject(made.root);
  const size = box.getSize(new THREE.Vector3());
  const colours: THREE.Color[] = [];
  made.root.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.MeshLambertMaterial | undefined;
    if ((o as THREE.Mesh).isMesh && m?.color) colours.push(m.color);
  });
  const mean = colours.reduce((acc, c) => acc.add(c), new THREE.Color(0, 0, 0)).multiplyScalar(1 / colours.length);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(size.x, size.y, size.z), new THREE.MeshLambertMaterial({ color: mean, flatShading: true }));
  mesh.position.copy(box.getCenter(new THREE.Vector3()));
  mesh.castShadow = true;
  return mesh;
}

// ---------- many copies of one prop ----------

/** Street props the town draws together: the same thing repeated along the quay, standing still. */
export const SHARED_KINDS: readonly PropKind[] = ['lamp', 'bollard', 'barrels', 'crate'];

/** True when two materials paint a part the same way, so one can stand in for the other. */
export function sameLook(a: THREE.Material, b: THREE.Material): boolean {
  const [x, y] = [a as THREE.MeshLambertMaterial, b as THREE.MeshLambertMaterial];
  return (
    a.type === b.type &&
    a.transparent === b.transparent &&
    a.opacity === b.opacity &&
    a.blending === b.blending &&
    a.side === b.side &&
    a.alphaTest === b.alphaTest &&
    a.depthWrite === b.depthWrite &&
    x.flatShading === y.flatShading &&
    a.vertexColors === b.vertexColors &&
    x.map === y.map &&
    x.emissiveIntensity === y.emissiveIntensity &&
    !!x.color === !!y.color &&
    (!x.color || x.color.equals(y.color)) &&
    !!x.emissive === !!y.emissive &&
    (!x.emissive || x.emissive.equals(y.emissive)) &&
    a.userData.tex === b.userData.tex &&
    JSON.stringify(a.userData.tile) === JSON.stringify(b.userData.tile)
  );
}

/**
 * Merges the still pieces of a building that are painted the same way into one mesh each (see bake), so the town draws
 * a building in a few goes instead of one per piece. Pieces that move, are looked up by name (the closed sign, the
 * pilot front) or are drawn in a set order are kept as they are. Returns `root`.
 */
export function bakeStill(root: THREE.Object3D): THREE.Object3D {
  const kept: THREE.Material[] = [];
  const walk = (o: THREE.Object3D) => {
    for (const c of o.children) {
      const mesh = c as THREE.Mesh;
      // a piece drawn with several materials is kept whole too: bake merges by one material per piece
      if (c.name || c.renderOrder || Array.isArray(mesh.material)) c.userData.moves = true;
      if (c.userData.moves) continue;
      if (mesh.isMesh) {
        const same = kept.find((m) => sameLook(m, mesh.material as THREE.Material));
        if (same) mesh.material = same;
        else kept.push(mesh.material as THREE.Material);
      }
      walk(c);
    }
  };
  walk(root);
  return bake(root, false);
}

/** True when two pieces have the very same points, so one shape can be drawn at many places. */
export function sameShape(a: THREE.BufferGeometry, b: THREE.BufferGeometry): boolean {
  if (a === b) return true;
  const names = Object.keys(a.attributes);
  if (names.join() !== Object.keys(b.attributes).join() || !!a.index !== !!b.index) return false;
  const arrays = [...names.map((n) => [a.attributes[n].array, b.attributes[n].array]), ...(a.index ? [[a.index.array, b.index!.array]] : [])];
  return arrays.every(([p, q]) => p.length === q.length && p.every((v, i) => v === q[i]));
}

/**
 * Draws the still parts of many copies of one prop in a single go: a part that is the same shape in every copy becomes
 * one InstancedMesh, a part that differs from copy to copy (crates are stacked by their seed) is merged into one mesh in
 * town space. The copies keep everything else (lights, moving parts). Each part takes the first copy's material, so
 * that material is the one to light or skin. Returns the new meshes, to add to the scene in place of the copies' parts.
 */
export function shareParts(copies: THREE.Object3D[]): THREE.Mesh[] {
  if (copies.length < 2) return [];
  for (const c of copies) c.updateMatrixWorld(true);
  const shared: THREE.Mesh[] = [];
  const taken: THREE.Object3D[] = [];
  copies[0].children.forEach((proto, i) => {
    const parts = copies.map((c) => c.children[i] as THREE.Mesh | undefined);
    const still = (p: THREE.Mesh | undefined): p is THREE.Mesh => !!p?.isMesh && !p.userData.moves && !Array.isArray(p.material) && sameLook(p.material as THREE.Material, (proto as THREE.Mesh).material as THREE.Material);
    if (!parts.every(still)) return;
    const material = (proto as THREE.Mesh).material as THREE.Material;
    let mesh: THREE.Mesh;
    if (parts.every((p) => sameShape(p.geometry, parts[0].geometry))) {
      const many = new THREE.InstancedMesh(parts[0].geometry, material, parts.length);
      parts.forEach((p, k) => many.setMatrixAt(k, p.matrixWorld));
      many.computeBoundingSphere();
      mesh = many;
    } else {
      mesh = new THREE.Mesh(mergeGeometries(parts.map((p) => (p.geometry.index ? p.geometry.toNonIndexed() : p.geometry.clone()).applyMatrix4(p.matrixWorld)))!, material);
    }
    mesh.name = `shared-${proto.name || i}`;
    shared.push(mesh);
    taken.push(...parts);
  });
  for (const p of taken) p.removeFromParent();
  return shared;
}
