import * as THREE from 'three';
import {
  OUTFITS,
  workerPose,
  type Action,
  type FaceShape,
  type HairStyle,
  type NoseKind,
  type Outfit,
  type OutfitId,
  type PhysiqueKind,
  type WorkerExpression,
} from './workerActions';

/** The same run of numbers in 0..1 for the same seed, so a worker looks the same every visit. */
function random(seed: number) {
  let a = Math.floor(seed * 9301 + 49297) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A colour made darker (k < 1) or lighter (k > 1), clamped per channel. */
const shade = (c: number, k: number) => {
  const ch = (s: number) => Math.max(0, Math.min(255, Math.round(((c >> s) & 255) * k)));
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};

/** Anatomical proportions derived from a worker's physique archetype plus per-seed variation. */
export interface PhysiqueSpec {
  height: number;
  shoulders: number;
  chest: number;
  waist: number;
  hips: number;
  depth: number;
  belly: number;
  arm: number;
  leg: number;
  neck: number;
  stoop: number;
  headScale: number;
}

const PHYSIQUES: Record<PhysiqueKind, Omit<PhysiqueSpec, 'height'>> = {
  petite: { shoulders: 0.84, chest: 0.86, waist: 0.78, hips: 0.94, depth: 0.86, belly: 0.0, arm: 0.82, leg: 0.86, neck: 0.92, stoop: 0.0, headScale: 1.03 },
  lean: { shoulders: 0.94, chest: 0.92, waist: 0.84, hips: 0.88, depth: 0.88, belly: 0.0, arm: 0.88, leg: 0.9, neck: 1.06, stoop: -0.02, headScale: 0.98 },
  average: { shoulders: 1.0, chest: 1.0, waist: 0.96, hips: 0.98, depth: 0.98, belly: 0.012, arm: 0.98, leg: 0.98, neck: 1.0, stoop: 0.01, headScale: 1.0 },
  athletic: { shoulders: 1.16, chest: 1.12, waist: 0.9, hips: 0.96, depth: 1.04, belly: 0.0, arm: 1.14, leg: 1.08, neck: 1.02, stoop: -0.03, headScale: 0.98 },
  stocky: { shoulders: 1.08, chest: 1.12, waist: 1.14, hips: 1.08, depth: 1.14, belly: 0.042, arm: 1.08, leg: 1.08, neck: 0.92, stoop: 0.02, headScale: 1.02 },
  broad: { shoulders: 1.24, chest: 1.22, waist: 1.16, hips: 1.12, depth: 1.18, belly: 0.036, arm: 1.2, leg: 1.14, neck: 0.94, stoop: 0.02, headScale: 1.0 },
  curvy: { shoulders: 0.94, chest: 1.06, waist: 0.88, hips: 1.18, depth: 1.06, belly: 0.014, arm: 0.96, leg: 1.06, neck: 0.98, stoop: 0.0, headScale: 1.0 },
  sturdy: { shoulders: 1.04, chest: 1.08, waist: 1.04, hips: 1.14, depth: 1.08, belly: 0.022, arm: 1.08, leg: 1.1, neck: 0.96, stoop: 0.01, headScale: 1.01 },
  elder: { shoulders: 0.9, chest: 0.92, waist: 0.92, hips: 0.94, depth: 0.94, belly: 0.015, arm: 0.84, leg: 0.88, neck: 0.92, stoop: 0.09, headScale: 1.03 },
};

/** Derives a reproducible individual physique from an outfit and seed. */
export function buildPhysique(o: Outfit, seed: number): PhysiqueSpec {
  const rnd = random(seed + 13.7);
  const base = PHYSIQUES[o.physique];
  const jitter = (amt: number) => 1 + (rnd() - 0.5) * 2 * amt;
  return {
    height: 0.94 + 0.12 * rnd(),
    shoulders: base.shoulders * jitter(0.06),
    chest: base.chest * jitter(0.06),
    waist: base.waist * jitter(0.07),
    hips: base.hips * jitter(0.06),
    depth: base.depth * jitter(0.05),
    belly: Math.max(0, base.belly + (rnd() - 0.45) * 0.014),
    arm: base.arm * jitter(0.06),
    leg: base.leg * jitter(0.06),
    neck: base.neck * jitter(0.05),
    stoop: base.stoop + (rnd() - 0.5) * 0.02,
    headScale: base.headScale * jitter(0.03),
  };
}

/** Builds a smooth contoured limb or torso segment using a LatheGeometry with elliptical Z-depth. */
function sculptedLathe(profile: [r: number, y: number][], zScale = 1, segments = 14, bellyBias = 0): THREE.BufferGeometry {
  const pts = profile.map(([r, y]) => new THREE.Vector2(Math.max(0.002, r), y));
  const geo = new THREE.LatheGeometry(pts, segments);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    let z = pos.getZ(i) * zScale;
    if (bellyBias > 0 && z > 0) {
      // Smooth forward belly projection centered around the lower torso
      const t = Math.max(0, 1 - Math.abs(y - 0.18) / 0.22);
      z += bellyBias * t * t;
    }
    pos.setZ(i, z);
  }
  geo.computeVertexNormals();
  return geo;
}

const FACE_PRESETS: Record<FaceShape, { w: number; h: number; d: number; jaw: number; cheek: number; chin: number }> = {
  oval: { w: 0.93, h: 1.16, d: 1.0, jaw: 0.88, cheek: 1.02, chin: 0.82 },
  round: { w: 1.05, h: 1.08, d: 1.04, jaw: 0.98, cheek: 1.08, chin: 0.94 },
  square: { w: 1.0, h: 1.12, d: 1.0, jaw: 1.06, cheek: 1.02, chin: 0.98 },
  long: { w: 0.87, h: 1.24, d: 0.98, jaw: 0.86, cheek: 0.98, chin: 0.84 },
  angular: { w: 0.94, h: 1.15, d: 1.02, jaw: 0.94, cheek: 1.08, chin: 0.78 },
  heart: { w: 0.98, h: 1.12, d: 0.98, jaw: 0.82, cheek: 1.09, chin: 0.75 },
};

/** Builds a sculpted head mesh deformed to match the character's jaw, cheekbones, and cranial shape. */
function sculptedHeadGeo(shape: FaceShape): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.106, 18, 14);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const f = FACE_PRESETS[shape];
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i) * f.w;
    let y = pos.getY(i) * f.h;
    let z = pos.getZ(i) * f.d;
    const ny = y / (0.106 * f.h); // -1 bottom of chin, +1 crown
    if (ny < 0) {
      // Taper lower face toward jawline and chin
      const low = -ny;
      x *= 1 - (1 - f.jaw) * low * 0.75;
      if (z > 0) z *= 1 + (f.chin - 0.88) * low * 0.4;
      if (low > 0.65) {
        const chinT = (low - 0.65) / 0.35;
        x *= 1 - (1 - f.chin) * chinT * 0.55;
      }
    } else if (ny < 0.35 && z > 0) {
      // Subtle cheekbone prominence
      x *= 1 + (f.cheek - 1) * (1 - Math.abs(ny - 0.12) / 0.35);
    }
    // Slight brow ridge and back-of-skull fullness
    if (ny > 0.18 && ny < 0.45 && z > 0.04) z += 0.005;
    if (ny > 0.05 && z < 0) z *= 1.06;
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Optional browser-only procedural face skin shading texture (cheek warmth, brow shadow, age lines, stubble). */
/* v8 ignore start -- Canvas2D face shading runs in the browser; Node unit tests have no 2D canvas context */
function makeSkinTexture(skinHex: number, o: Outfit, seed: number): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext?.('2d');
  if (!g) return null;

  const css = (hex: number) => `#${hex.toString(16).padStart(6, '0')}`;
  g.fillStyle = css(skinHex);
  g.fillRect(0, 0, 256, 128);

  // Subtle top-to-bottom skin tonal gradient (warmer forehead/cheeks, slightly cooler under-chin)
  const grad = g.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, 'rgba(255,235,215,0.08)');
  grad.addColorStop(0.55, 'rgba(255,210,185,0.04)');
  grad.addColorStop(1, 'rgba(28,16,10,0.16)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 128);

  // Soft cheek warmth centered around UV front (+Z maps near u = 0.25 on Three.js SphereGeometry)
  const drawBlush = (cx: number, cy: number, r: number, alpha: number) => {
    const rg = g.createRadialGradient(cx, cy, 2, cx, cy, r);
    rg.addColorStop(0, `rgba(175,78,62,${alpha})`);
    rg.addColorStop(1, 'rgba(175,78,62,0)');
    g.fillStyle = rg;
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.fill();
  };
  drawBlush(52, 74, 15, o.skirt ? 0.22 : 0.12);
  drawBlush(76, 74, 15, o.skirt ? 0.22 : 0.12);

  // Subtle stubble shadow along lower jaw for men with stubble
  if (o.stubble) {
    const sg = g.createLinearGradient(0, 76, 0, 112);
    sg.addColorStop(0, 'rgba(22,16,12,0)');
    sg.addColorStop(0.5, 'rgba(22,16,12,0.22)');
    sg.addColorStop(1, 'rgba(22,16,12,0.28)');
    g.fillStyle = sg;
    g.fillRect(34, 76, 60, 36);
  }

  // Gentle laugh/age lines for elder workers
  if (o.ageLines) {
    g.strokeStyle = 'rgba(42,24,14,0.28)';
    g.lineWidth = 1.4;
    for (const y of [44, 49]) {
      g.beginPath();
      g.moveTo(52, y);
      g.quadraticCurveTo(64, y - 2, 76, y);
      g.stroke();
    }
    for (const sx of [-1, 1]) {
      g.beginPath();
      g.moveTo(64 + sx * 10, 72);
      g.quadraticCurveTo(64 + sx * 14, 80, 64 + sx * 11, 88);
      g.stroke();
    }
  }

  // Fine natural skin grain
  const rnd = random(seed + 71);
  for (let i = 0; i < 180; i++) {
    g.fillStyle = rnd() > 0.5 ? 'rgba(255,245,235,0.04)' : 'rgba(25,14,8,0.05)';
    g.fillRect(rnd() * 256, rnd() * 128, 2, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
/* v8 ignore stop */

interface Arm {
  shoulder: THREE.Group;
  elbow: THREE.Group;
  hand: THREE.Group;
}

const HIP = 0.86;
/** How high the hips sit on a stool, or squatting. */
const SEAT = 0.5;
const SQUAT = 0.48;

/**
 * A shop worker with a sculpted, unique physique, contoured limbs, draped clothing, and an expressive
 * face with blinking eyes and individual hair/facial-hair details. Each worker's trade, physique and
 * seed combine so no two townsfolk look alike.
 */
export class Worker {
  readonly root = new THREE.Group();
  /** Every material, so the town can light them up a little at night. */
  readonly materials: THREE.MeshLambertMaterial[] = [];
  /** The resolved physique for this worker (exposed for inspection and tests). */
  readonly physique: PhysiqueSpec;
  private readonly hips = new THREE.Group();
  private readonly torso = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly eyelids: THREE.Mesh[] = [];
  private readonly armL: Arm;
  private readonly armR: Arm;
  private readonly legs: { hip: THREE.Group; knee: THREE.Group }[] = [];
  private skirt: THREE.Mesh | null = null;
  /** Things that show only at a moment of the work: a flower in hand, the stream of tea. */
  private held: THREE.Object3D | null = null;
  private stream: THREE.Mesh | null = null;
  private readonly seed: number;

  constructor(
    readonly action: Action,
    outfitId: OutfitId,
    seed: number,
  ) {
    this.seed = seed;
    const o: Outfit = OUTFITS[outfitId];
    const rnd = random(seed);
    const p = (this.physique = buildPhysique(o, seed));
    const woman = !!o.skirt;

    // Slight per-seed skin warmth variation so two workers with the same outfit still have distinct complexions
    const skinTint = shade(o.skin, 0.94 + 0.12 * rnd());
    const mat = (c: number, opts: { doubleSide?: boolean; map?: THREE.Texture | null } = {}) => {
      const m = new THREE.MeshLambertMaterial({
        color: c,
        flatShading: false,
        side: opts.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
        map: opts.map ?? null,
        emissiveMap: opts.map ?? null,
      });
      this.materials.push(m);
      return m;
    };

    const hairStyle: HairStyle = o.hairStyle;
    const faceShape: FaceShape = o.faceShape;
    const noseKind: NoseKind = o.nose;
    const expression: WorkerExpression = o.expression;
    const moustache = !woman && (o.moustache ?? rnd() < 0.55);
    const beard = !woman && (o.beard ?? rnd() < 0.2);
    const longSleeves = o.longSleeves ?? (!woman && rnd() < 0.35);

    this.root.scale.setScalar(p.height);

    const put = (parent: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => {
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.set(x, y, z);
      mesh.scale.set(sx, sy, sz);
      parent.add(mesh);
      return mesh;
    };
    const ball = (r: number, w = 12, h = 9) => new THREE.SphereGeometry(r, w, h);

    const skinTex = makeSkinTexture(skinTint, o, seed);
    const skin = mat(skinTint);
    const headSkin = mat(skinTex ? 0xffffff : skinTint, { map: skinTex });
    const top = mat(o.top);
    const topTrim = mat(shade(o.top, 0.78));
    const bottom = mat(o.bottom);
    const hair = mat(o.hair);
    const feet = mat(woman ? 0x4e3628 : 0x2a2420);
    const sclera = mat(0xf4f0e8);
    const iris = mat(shade(0x2a1c14, 0.8 + rnd() * 0.5));
    const pupil = mat(0x0f0c0a);
    const lip = mat(shade(skinTint, woman ? 0.74 : 0.72));

    this.root.add(this.hips);
    this.hips.position.y = HIP;

    // 1. Sculpted legs: contoured thigh (quad taper) and calf (gastrocnemius curve) + distinct footwear
    const thighGeo = sculptedLathe([
      [0.062 * p.leg, -0.42],
      [0.072 * p.leg, -0.32],
      [0.088 * p.leg, -0.16],
      [0.094 * p.leg, -0.02],
      [0.078 * p.leg, 0.04],
    ], 1.04, 12);
    const calfGeo = sculptedLathe([
      [0.042 * p.leg, -0.38],
      [0.052 * p.leg, -0.26],
      [0.068 * p.leg, -0.14],
      [0.066 * p.leg, -0.04],
      [0.06 * p.leg, 0.02],
    ], 1.02, 12);

    for (const x of [-0.098, 0.098]) {
      const hip = new THREE.Group();
      hip.position.x = x * p.hips;
      put(hip, thighGeo, bottom);
      const knee = new THREE.Group();
      knee.position.y = -0.42;
      put(knee, ball(0.064 * p.leg, 10, 8), woman ? skin : bottom);
      put(knee, calfGeo, woman ? skin : bottom);
      // Sculpted shoe or sandal
      put(knee, ball(0.056, 10, 7), feet, 0, -0.395, 0.048, 0.92, 0.56, 1.95);
      if (woman) {
        // Saree sandal strap over instep
        put(knee, new THREE.TorusGeometry(0.044, 0.008, 5, 10, Math.PI), feet, 0, -0.375, 0.06).rotation.y = Math.PI / 2;
      }
      hip.add(knee);
      this.hips.add(hip);
      this.legs.push({ hip, knee });
    }

    // Draped pleated saree skirt for women
    if (o.skirt) {
      const skirtGeo = sculptedLathe([
        [0.265 * p.hips, -0.82],
        [0.245 * p.hips, -0.58],
        [0.22 * p.hips, -0.32],
        [0.195 * p.hips, -0.12],
        [0.165 * p.waist, 0.02],
      ], 0.84 * p.depth, 18);
      // Subtle vertical pleat folds on the front of the saree
      const sp = skirtGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < sp.count; i++) {
        const vx = sp.getX(i);
        const vz = sp.getZ(i);
        const vy = sp.getY(i);
        const angle = Math.atan2(vx, vz);
        const pleat = 1 + 0.032 * Math.sin(angle * 10) * Math.min(1, -vy / 0.6);
        sp.setX(i, vx * pleat);
        sp.setZ(i, vz * pleat);
      }
      skirtGeo.computeVertexNormals();
      this.skirt = new THREE.Mesh(skirtGeo, bottom);
      // Woven contrast zari border at the saree hem
      put(this.skirt, new THREE.CylinderGeometry(0.258 * p.hips, 0.272 * p.hips, 0.075, 18), mat(shade(o.bottom, 0.58)), 0, -0.78, 0, 1, 1, 0.84 * p.depth);
      this.hips.add(this.skirt);
    }

    // 2. Sculpted anatomical torso: single smooth LatheGeometry from pelvis -> waist -> ribcage -> shoulders
    this.hips.add(this.torso);
    const torsoGeo = sculptedLathe([
      [0.135 * p.hips, -0.04],
      [0.175 * p.hips, 0.03],
      [0.15 * p.waist, 0.16],
      [0.166 * p.chest, 0.3],
      [0.184 * p.chest, 0.43],
      [0.194 * p.shoulders, 0.52],
      [0.12 * p.shoulders, 0.58],
      [0.056 * p.neck, 0.61],
    ], 0.68 * p.depth, 16, p.belly);
    put(this.torso, torsoGeo, top);

    // Lower pelvis / trouser waistband blending smoothly into the hips
    put(this.torso, sculptedLathe([
      [0.155 * p.hips, -0.05],
      [0.178 * p.hips, 0.02],
      [0.16 * p.waist, 0.09],
    ], 0.72 * p.depth, 14), bottom);

    // Subtle feminine bust contour or tailored collar/placket details
    if (woman) {
      put(this.torso, ball(0.088 * p.chest, 10, 8), top, 0, 0.39, 0.075 * p.depth, 1.45, 0.82, 0.8);
      // Draped saree pallu wrapping diagonally across chest and over left shoulder
      const pallu = put(this.torso, new THREE.BoxGeometry(0.095, 0.54, 0.22 * p.depth), mat(shade(o.top, 0.84)), 0.055 * p.chest, 0.3, 0.015, p.chest, 1, 1);
      pallu.rotation.z = -0.4;
    } else {
      // Folded shirt collar, open V-neck, button placket, and waist belt
      put(this.torso, new THREE.TorusGeometry(0.068 * p.neck, 0.017, 6, 12), topTrim, 0, 0.585, 0.0, 1.04, 1, 0.94).rotation.x = Math.PI / 2;
      put(this.torso, new THREE.BoxGeometry(0.02, 0.42, 0.012), topTrim, 0, 0.34, 0.124 * p.chest * p.depth + p.belly * 0.4);
      put(this.torso, new THREE.CylinderGeometry(0.162 * p.waist, 0.168 * p.hips, 0.04, 14), mat(0x2e241c), 0, 0.08, 0, 1.02, 1, 0.72 * p.depth);
    }

    if (o.apron) {
      const a = mat(o.apron, { doubleSide: true });
      const frontZ = 0.128 * p.chest * p.depth + p.belly * 0.6;
      put(this.torso, new THREE.BoxGeometry(0.26 * p.chest, 0.58, 0.014), a, 0, 0.14, frontZ);
      for (const x of [-0.068, 0.068]) {
        put(this.torso, new THREE.BoxGeometry(0.02, 0.19, 0.018), a, x * p.chest, 0.5, frontZ - 0.02).rotation.z = x * 1.8;
      }
    }
    if (o.towel) {
      put(this.torso, new THREE.BoxGeometry(0.12, 0.055, 0.28 * p.depth), mat(o.towel), -0.13 * p.shoulders, 0.575, 0.01);
      put(this.torso, new THREE.BoxGeometry(0.11, 0.2, 0.03), mat(o.towel), -0.13 * p.shoulders, 0.48, 0.13 * p.depth);
    }
    if (o.tape) {
      for (const x of [-0.072, 0.072]) {
        put(this.torso, new THREE.BoxGeometry(0.032, 0.38, 0.012), mat(o.tape), x * p.chest, 0.38, 0.126 * p.chest * p.depth);
      }
    }

    // 3. Sculpted neck, head, face shape, nose, blinking eyes, expression & hair
    put(this.torso, sculptedLathe([
      [0.058 * p.neck, 0.0],
      [0.049 * p.neck, 0.06],
      [0.052 * p.neck, 0.12],
    ], 0.96, 10), skin, 0, 0.58);

    this.head.position.y = 0.64;
    this.head.scale.setScalar(p.headScale);
    this.torso.add(this.head);

    const face = FACE_PRESETS[faceShape];
    const zOff = (face.d - 1) * 0.106;
    put(this.head, sculptedHeadGeo(faceShape), headSkin, 0, 0.17, 0);

    // Sculpted ears angled subtly backward, seated against the face width
    for (const side of [-1, 1]) {
      const ear = put(this.head, ball(0.024, 8, 6), skin, side * 0.098 * face.w, 0.168, -0.008, 0.48, 1.12, 0.85);
      ear.rotation.y = side * -0.22;
    }

    // Sculpted 3D nose (bridge + tip + nostrils instead of a sharp cone)
    this.buildNose(noseKind, skin, zOff, put, ball);

    // Expressive eyes with sclera, iris, pupil, specular catchlight, and blinking upper eyelids
    const browTilt: Record<WorkerExpression, number> = {
      cheerful: -0.08,
      focused: 0.22,
      relaxed: -0.04,
      stern: 0.28,
      poised: 0.04,
    };
    const browY: Record<WorkerExpression, number> = {
      cheerful: 0.224,
      focused: 0.214,
      relaxed: 0.221,
      stern: 0.212,
      poised: 0.22,
    };
    const eyeZ = 0.093 + zOff;
    for (const side of [-1, 1]) {
      const ex = side * 0.036;
      put(this.head, ball(0.0155, 10, 7), sclera, ex, 0.19, eyeZ, 1.15, 0.78, 0.65);
      put(this.head, ball(0.0095, 8, 6), iris, ex, 0.19, eyeZ + 0.0075, 1.0, 1.0, 0.6);
      put(this.head, ball(0.0052, 6, 5), pupil, ex, 0.19, eyeZ + 0.0115, 1.0, 1.0, 0.5);
      // Tiny catchlight gleam gives immediate life to the eyes
      put(this.head, ball(0.0028, 5, 4), sclera, ex + 0.0035, 0.1935, eyeZ + 0.0135);
      // Upper eyelid pivoted around the eye center so positive X rotation closes downward over the eye
      const lid = put(this.head, new THREE.SphereGeometry(0.017, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.52), skin, ex, 0.19, eyeZ, 1.18, 0.88, 1.0);
      this.eyelids.push(lid);
      // Contoured eyebrow
      const brow = put(this.head, new THREE.CapsuleGeometry(0.006, 0.028, 3, 6), hair, ex, browY[expression], 0.1 + zOff);
      brow.rotation.z = Math.PI / 2 + side * browTilt[expression];
    }

    // Sculpted lips reflecting the character's expression
    this.buildMouth(expression, lip, zOff, put);

    // Traditional bindi / pottu if specified
    if (o.bindi) {
      put(this.head, ball(0.007, 8, 6), mat(o.bindi), 0, 0.215, 0.104 + zOff, 1.0, 1.15, 0.4);
    }

    // Distinct facial hair
    if (moustache) {
      for (const side of [-1, 1]) {
        const half = put(this.head, new THREE.CapsuleGeometry(0.011, 0.028, 4, 6), hair, side * 0.02, 0.137, 0.103 + zOff);
        half.rotation.z = Math.PI / 2 - side * 0.26;
      }
    }
    if (beard) {
      const beardGeo = sculptedLathe([
        [0.05, 0.04],
        [0.088, 0.085],
        [0.098, 0.13],
      ], 0.92, 12);
      put(this.head, beardGeo, hair, 0, 0.015, 0.022 + zOff);
    }

    // 4. Sculpted hairstyles, headscarf, cap, glasses & flowers
    this.buildHair(hairStyle, o, hair, mat, put, ball);

    if (o.glasses) {
      const frame = mat(0x201c1a);
      for (const x of [-0.036, 0.036]) {
        put(this.head, new THREE.TorusGeometry(0.024, 0.0042, 6, 14), frame, x, 0.19, 0.112 + zOff);
      }
      put(this.head, new THREE.BoxGeometry(0.026, 0.005, 0.005), frame, 0, 0.194, 0.112 + zOff);
      for (const side of [-1, 1]) {
        put(this.head, new THREE.BoxGeometry(0.004, 0.005, 0.1), frame, side * 0.062, 0.192, 0.062 + zOff);
      }
    }

    // 5. Sculpted arms (deltoid -> bicep -> tapered forearm -> anatomical hand with thumb)
    const upperFullGeo = longSleeves
      ? sculptedLathe([
        [0.045 * p.arm, -0.28],
        [0.053 * p.arm, -0.15],
        [0.057 * p.arm, -0.02],
        [0.052 * p.arm, 0.02],
      ], 1.0, 10)
      : null;
    const upperSleeveGeo = longSleeves
      ? null
      : sculptedLathe([
        [0.05 * p.arm, -0.14],
        [0.056 * p.arm, -0.06],
        [0.058 * p.arm, 0.02],
      ], 1.0, 10);
    const upperBareGeo = longSleeves
      ? null
      : sculptedLathe([
        [0.042 * p.arm, -0.28],
        [0.048 * p.arm, -0.19],
        [0.049 * p.arm, -0.12],
      ], 1.0, 10);
    const forearmGeo = sculptedLathe([
      [0.03 * p.arm, -0.26],
      [0.038 * p.arm, -0.14],
      [0.044 * p.arm, -0.04],
      [0.041 * p.arm, 0.01],
    ], 1.0, 10);

    const arm = (side: 1 | -1): Arm => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.215 * p.shoulders, 0.525, 0);
      put(shoulder, ball(0.059 * p.arm, 10, 8), top);
      if (upperFullGeo) {
        put(shoulder, upperFullGeo, top);
      } else {
        put(shoulder, upperSleeveGeo!, top);
        // Rolled sleeve cuff
        put(shoulder, new THREE.TorusGeometry(0.051 * p.arm, 0.01, 5, 10), topTrim, 0, -0.14, 0).rotation.x = Math.PI / 2;
        put(shoulder, upperBareGeo!, skin);
      }
      const elbow = new THREE.Group();
      elbow.position.y = -0.28;
      const foreMat = longSleeves ? top : skin;
      put(elbow, ball(0.043 * p.arm, 8, 6), foreMat);
      put(elbow, forearmGeo, foreMat);
      if (longSleeves) {
        put(elbow, new THREE.TorusGeometry(0.033 * p.arm, 0.008, 5, 10), topTrim, 0, -0.25, 0).rotation.x = Math.PI / 2;
      }
      const hand = new THREE.Group();
      hand.position.y = -0.275;
      // Sculpted palm + finger block + opposable thumb
      put(hand, ball(0.036, 8, 6), skin, 0, -0.018, 0, 0.78, 1.15, 0.52);
      put(hand, new THREE.CapsuleGeometry(0.012, 0.026, 3, 5), skin, side * -0.022, -0.018, 0.016).rotation.z = side * 0.55;
      elbow.add(hand);
      shoulder.add(elbow);
      this.torso.add(shoulder);
      return { shoulder, elbow, hand };
    };

    // facing south (+z), the worker's left hand is on the east (+x)
    this.armL = arm(1);
    this.armR = arm(-1);
    this.addTools(mat);

    // Soft ground shadow
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.42 * Math.max(p.shoulders, p.hips), 18),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.02;
    this.root.add(shadow);
    this.update(0);
  }

  private buildNose(
    kind: NoseKind,
    skin: THREE.Material,
    zOff: number,
    put: (parent: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x?: number, y?: number, z?: number, sx?: number, sy?: number, sz?: number) => THREE.Mesh,
    ball: (r: number, w?: number, h?: number) => THREE.SphereGeometry,
  ) {
    const specs: Record<NoseKind, { len: number; w: number; proj: number; tilt: number; tipR: number }> = {
      straight: { len: 0.038, w: 0.013, proj: 0.107, tilt: -0.22, tipR: 0.014 },
      broad: { len: 0.034, w: 0.019, proj: 0.105, tilt: -0.28, tipR: 0.018 },
      button: { len: 0.028, w: 0.014, proj: 0.104, tilt: -0.14, tipR: 0.015 },
      aquiline: { len: 0.044, w: 0.012, proj: 0.111, tilt: -0.32, tipR: 0.013 },
      long: { len: 0.046, w: 0.014, proj: 0.109, tilt: -0.24, tipR: 0.014 },
    };
    const s = specs[kind];
    const proj = s.proj + zOff;
    const bridge = put(this.head, new THREE.CapsuleGeometry(s.w * 0.72, s.len, 4, 6), skin, 0, 0.172, proj - 0.004);
    bridge.rotation.x = s.tilt;
    put(this.head, ball(s.tipR, 8, 6), skin, 0, 0.156, proj + 0.004, 1.15, 0.82, 0.9);
    for (const side of [-1, 1]) {
      put(this.head, ball(s.w * 0.56, 6, 5), skin, side * s.w * 0.85, 0.154, proj - 0.003);
    }
  }

  private buildMouth(
    expr: WorkerExpression,
    lip: THREE.Material,
    zOff: number,
    put: (parent: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x?: number, y?: number, z?: number, sx?: number, sy?: number, sz?: number) => THREE.Mesh,
  ) {
    const curve = expr === 'cheerful' ? 0.008 : expr === 'relaxed' ? 0.004 : expr === 'stern' ? -0.005 : 0;
    const width = expr === 'cheerful' ? 0.024 : 0.019;
    const pts = [
      new THREE.Vector3(-width, 0.122 + curve, 0.095 + zOff),
      new THREE.Vector3(0, 0.119, 0.102 + zOff),
      new THREE.Vector3(width, 0.122 + curve, 0.095 + zOff),
    ];
    const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 8, 0.006, 6, false);
    put(this.head, tube, lip);
  }

  private buildHair(
    style: HairStyle,
    o: Outfit,
    hair: THREE.Material,
    mat: (c: number) => THREE.MeshLambertMaterial,
    put: (parent: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x?: number, y?: number, z?: number, sx?: number, sy?: number, sz?: number) => THREE.Mesh,
    ball: (r: number, w?: number, h?: number) => THREE.SphereGeometry,
  ) {
    const cap = (r: number, m: THREE.Material, y: number, sy = 0.88, tip = -0.45) => {
      const dome = put(this.head, new THREE.SphereGeometry(r, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.56), m, 0, y, -0.012, 1.0, sy, 1.04);
      dome.rotation.x = tip;
      return dome;
    };

    if (o.scarf) {
      const sc = mat(o.scarf);
      cap(0.124, sc, 0.18, 1.06, -0.28);
      put(this.head, new THREE.CapsuleGeometry(0.062, 0.18, 4, 8), sc, 0, 0.02, -0.082, 1.6, 1, 0.62);
    } else {
      if (style === 'receding') {
        for (const x of [-0.085, 0.085]) put(this.head, ball(0.052, 8, 6), hair, x, 0.18, -0.028, 0.52, 1, 1.2);
      } else if (style === 'buzz') {
        cap(0.11, hair, 0.185, 0.98, -0.42);
      } else {
        cap(0.116, hair, 0.188, 1.04, -0.46);
      }
      // Back-of-head hair volume
      put(this.head, ball(0.102, 12, 8), hair, 0, 0.15, -0.036, 0.96, 0.96, 0.86);

      if (style === 'wavy') {
        for (const [x, y, z, r] of [[-0.055, 0.275, 0.04, 0.046], [0.005, 0.29, 0.03, 0.052], [0.06, 0.272, 0.02, 0.046], [0.04, 0.255, 0.075, 0.036]] as const) {
          put(this.head, ball(r, 8, 6), hair, x, y, z, 1.25, 0.72, 1.0);
        }
      } else if (style === 'curly') {
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * Math.PI * 2;
          put(this.head, ball(0.04, 7, 5), hair, Math.cos(a) * 0.074, 0.258 + 0.016 * Math.sin(a * 3), Math.sin(a) * 0.074 - 0.01);
        }
      } else if (style === 'bun') {
        put(this.head, ball(0.06, 10, 8), hair, 0, 0.19, -0.125, 1.05, 0.95, 0.9);
      } else if (style === 'braid') {
        for (let i = 0; i < 6; i++) {
          put(this.head, ball(0.034 - i * 0.003, 8, 6), hair, (i % 2 ? 0.006 : -0.006), 0.1 - i * 0.062, -0.105 - i * 0.006, 1.05, 1.2, 0.85);
        }
      } else if (style === 'short') {
        // Side-parted fringe
        put(this.head, ball(0.044, 8, 6), hair, -0.04, 0.262, 0.058, 1.45, 0.65, 0.85).rotation.z = 0.22;
      }
    }

    if (o.cap) {
      const c = mat(o.cap);
      cap(0.122, c, 0.215, 0.72, -0.2);
      put(this.head, new THREE.BoxGeometry(0.165, 0.014, 0.1), c, 0, 0.225, 0.118).rotation.x = -0.12;
    }

    if (o.bloom) {
      // Jasmine strand (mallipoo) tucked around the bun or braid top
      const bMat = mat(o.bloom);
      for (let i = -2; i <= 2; i++) {
        put(this.head, ball(0.02, 6, 5), bMat, i * 0.026, 0.215 - Math.abs(i) * 0.01, -0.118 + Math.abs(i) * 0.012);
      }
    }
  }

  /** The things each trade holds. Hands hang down (-y), so a held thing points along -y from the palm. */
  private addTools(mat: (c: number) => THREE.MeshLambertMaterial) {
    const R = this.armR.hand;
    const L = this.armL.hand;
    const put = (parent: THREE.Object3D, geo: THREE.BufferGeometry, color: number, x = 0, y = 0, z = 0) => {
      const m = new THREE.Mesh(geo, mat(color));
      m.position.set(x, y, z);
      parent.add(m);
      return m;
    };
    const cup = () => new THREE.CylinderGeometry(0.04, 0.035, 0.1, 8);
    switch (this.action) {
      case 'pour': {
        const kettle = put(R, new THREE.CylinderGeometry(0.08, 0.1, 0.16, 8), 0x9a948a, 0, -0.1, 0.02);
        put(kettle, new THREE.CylinderGeometry(0.015, 0.02, 0.14, 5), 0x9a948a, 0, -0.04, 0.1).rotation.x = 1.0;
        put(L, cup(), 0xd8d2c4, 0, -0.06, 0.03);
        // the long stream of tea between kettle and tumbler, stretched each frame
        const s = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 5), new THREE.MeshBasicMaterial({ color: 0xb07a40, transparent: true, opacity: 0.85 }));
        this.root.add(s);
        this.stream = s;
        break;
      }
      case 'sip':
        put(R, cup(), 0xd8d2c4, 0, -0.06, 0.03);
        break;
      case 'repair':
        put(R, new THREE.BoxGeometry(0.03, 0.18, 0.02), 0x8a9096, 0, -0.1);
        break;
      case 'gut':
        put(R, new THREE.BoxGeometry(0.02, 0.2, 0.04), 0xc8ccd0, 0, -0.12);
        put(L, new THREE.SphereGeometry(0.1, 6, 4), 0x8fa2b4, 0, -0.06, 0.06).scale.set(0.5, 1.8, 0.5);
        break;
      case 'arrange': {
        const stem = new THREE.Group();
        put(stem, new THREE.CylinderGeometry(0.01, 0.01, 0.3, 4), 0x4f7a3a, 0, -0.12);
        put(stem, new THREE.SphereGeometry(0.07, 6, 4), 0xe87a5a, 0, -0.28);
        R.add(stem);
        this.held = stem;
        break;
      }
      case 'pin':
        put(R, new THREE.BoxGeometry(0.16, 0.2, 0.01), 0xf0e6cc, 0, -0.12, 0.05);
        put(L, new THREE.BoxGeometry(0.2, 0.26, 0.04), 0xf0e6cc, 0, -0.1, 0.08);
        break;
      case 'mend':
        put(R, new THREE.BoxGeometry(0.03, 0.14, 0.02), 0xc8a86a, 0, -0.07);
        break;
      case 'sew':
        put(L, new THREE.BoxGeometry(0.3, 0.02, 0.22), 0xc8b48a, -0.05, -0.04, 0.08);
        put(R, new THREE.BoxGeometry(0.008, 0.08, 0.008), 0xe0e0e0, 0, -0.06);
        break;
      case 'pump':
        // the pump's T-handle across both hands
        put(R, new THREE.BoxGeometry(0.5, 0.04, 0.04), 0x2a2620, 0.24, -0.05);
        break;
      case 'measure':
        // the tape stretched between the two hands
        put(R, new THREE.BoxGeometry(0.5, 0.012, 0.03), 0xe0c040, 0.24, -0.06);
        break;
      case 'press':
        put(R, new THREE.BoxGeometry(0.12, 0.08, 0.22), 0x9aa0a8, 0, -0.08, 0.04);
        break;
      case 'coil':
        put(R, new THREE.CylinderGeometry(0.025, 0.025, 0.4, 5), 0xc8a86a, 0, -0.2);
        put(L, new THREE.TorusGeometry(0.14, 0.03, 4, 12), 0xc8a86a, 0, -0.12, 0.04);
        break;
    }
  }

  /** Strikes the pose for time t, including natural posture stoop, breathing, and blinking. */
  update(t: number) {
    const p = workerPose(this.action, t, this.seed);
    const setArm = (a: Arm, s: { fwd: number; side: number; elbow: number }, left: boolean) => {
      a.shoulder.rotation.set(-s.fwd, 0, left ? s.side : -s.side);
      a.elbow.rotation.x = -s.elbow;
    };
    setArm(this.armL, p.armL, true);
    setArm(this.armR, p.armR, false);
    this.torso.rotation.set(p.lean + this.physique.stoop, p.twist, 0);
    this.head.rotation.set(p.pitch, p.yaw, 0);

    // Subtle natural blinking on an asynchronous cycle per worker
    const blinkCycle = ((t + this.seed * 1.37) % 4.3 + 4.3) % 4.3;
    const blink = blinkCycle < 0.14 ? Math.sin((blinkCycle / 0.14) * Math.PI) : 0;
    for (const lid of this.eyelids) lid.rotation.x = -0.45 + blink * 1.8;

    const sit = p.stance === 'sit';
    const squat = p.stance === 'squat';
    this.hips.position.y = sit ? SEAT : squat ? SQUAT : HIP;
    this.legs.forEach((leg, i) => {
      // sitting: thighs forward, shins down; squatting: knees up high, one foot back a little
      leg.hip.rotation.x = sit ? -1.5 : squat ? -1.9 + i * 0.3 : 0;
      leg.knee.rotation.x = sit ? 1.5 : squat ? 2.3 - i * 0.2 : 0;
      leg.hip.rotation.z = sit || squat ? (i ? 0.12 : -0.12) : 0;
    });
    if (this.skirt) this.skirt.visible = !sit && !squat;
    if (this.held) this.held.visible = p.beat > 0.5;
    if (this.stream) {
      // from the kettle's spout down to the tumbler, only while the tea is pulled high
      this.root.updateMatrixWorld(true);
      const a = this.root.worldToLocal(this.armR.hand.localToWorld(new THREE.Vector3(0, -0.12, 0.12)));
      const b = this.root.worldToLocal(this.armL.hand.localToWorld(new THREE.Vector3(0, -0.02, 0.03)));
      const len = a.distanceTo(b);
      this.stream.visible = p.beat > 0.25 && len > 0.1;
      this.stream.position.copy(a).add(b).multiplyScalar(0.5);
      this.stream.scale.set(1, len, 1);
      this.stream.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    }
  }

  dispose() {
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose?.();
      const mat = m.material as THREE.MeshLambertMaterial | undefined;
      mat?.map?.dispose?.();
      mat?.dispose?.();
    });
  }
}
