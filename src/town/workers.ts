import * as THREE from 'three';
import {
  OUTFITS,
  workerPose,
  type Action,
  type HairStyle,
  type Outfit,
  type OutfitId,
  type PhysiqueKind,
} from './workerActions';
import { BONE, HIP_Y, buildSkinnedWorker } from './workerMesh';
import { makeWorkerAtlas } from './workerSkin';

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

/** How high the hips sit on a stool, or squatting. */
const SEAT = 0.5;
const SQUAT = 0.48;

/**
 * A shop worker built as a single seamless, smooth-shaded SkinnedMesh driven by a 13-bone Skeleton,
 * wrapped in a painterly 512x512 procedural character atlas (illustrated face, clothing folds, woven
 * saree borders, aprons, and ambient occlusion) with fitted sculpted hair, blinking eyelids, and trade tools.
 */
export class Worker {
  readonly root = new THREE.Group();
  /** Every material, so the town can light them up warmly at night. */
  readonly materials: THREE.MeshLambertMaterial[] = [];
  /** The resolved physique for this worker (exposed for inspection and tests). */
  readonly physique: PhysiqueSpec;
  private readonly bones: THREE.Bone[];
  private readonly eyelids: THREE.Mesh[] = [];
  private readonly skirt: THREE.SkinnedMesh | null;
  private readonly atlas: THREE.CanvasTexture | null;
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
    const longSleeves = o.longSleeves ?? (!woman && rnd() < 0.35);

    // Slight per-seed complexion variation so two workers with the same outfit are distinct individuals
    const skinTint = shade(o.skin, 0.94 + 0.12 * rnd());
    this.atlas = makeWorkerAtlas(o, skinTint, seed);

    const mat = (c: number) => {
      const m = new THREE.MeshLambertMaterial({ color: c, flatShading: false });
      this.materials.push(m);
      return m;
    };

    const built = buildSkinnedWorker(o, p, this.atlas, o.top, longSleeves);
    this.bones = built.bones;
    this.skirt = built.skirtMesh;
    this.materials.push(built.material);
    this.root.add(built.mesh);
    if (built.skirtMesh) {
      this.materials.push(built.skirtMesh.material as THREE.MeshLambertMaterial);
      this.root.add(built.skirtMesh);
    }

    this.root.scale.setScalar(p.height);

    const put = (parent: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => {
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.set(x, y, z);
      mesh.scale.set(sx, sy, sz);
      parent.add(mesh);
      return mesh;
    };
    const ball = (r: number, w = 12, h = 9) => new THREE.SphereGeometry(r, w, h);

    // Head attachments mounted directly on the head bone (in head-bone local coordinates)
    const headBone = this.bones[BONE.head];
    const hs = p.headScale;
    const skinMat = mat(skinTint);
    const hairMat = mat(o.hair);

    // Subtle sculpted ears
    for (const side of [-1, 1]) {
      const ear = put(headBone, ball(0.021 * hs, 8, 6), skinMat, side * 0.097 * hs, 0.165 * hs, -0.008 * hs, 0.45, 1.1, 0.8);
      ear.rotation.y = side * -0.2;
    }

    // Subtle skin-toned upper eyelids that rotate smoothly closed during asynchronous natural blinks
    for (const side of [-1, 1]) {
      const lid = put(
        headBone,
        new THREE.SphereGeometry(0.017, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.52),
        skinMat,
        side * 0.035 * hs,
        0.184 * hs,
        0.092 * hs,
        1.15 * hs,
        0.55 * hs,
        0.72 * hs,
      );
      this.eyelids.push(lid);
    }

    // Fitted 3D hairstyle, headscarf, cap, glasses, beard & jasmine garland
    this.buildHeadwear(headBone, o.hairStyle, o, hs, hairMat, mat, put, ball);

    // Mechanic's folded shoulder towel draped smoothly over the left trapezius
    if (o.towel) {
      const tMat = mat(o.towel);
      const torsoBone = this.bones[BONE.torso];
      put(torsoBone, new THREE.CapsuleGeometry(0.045, 0.18, 4, 8), tMat, -0.125 * p.shoulders, 0.53, 0.0, 1.25, 0.55, 1.8).rotation.x = Math.PI / 2;
      put(torsoBone, new THREE.BoxGeometry(0.095, 0.18, 0.025), tMat, -0.125 * p.shoulders, 0.44, 0.125 * p.depth);
    }

    // Trade tools mounted directly to the handL and handR skeleton bones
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

  private buildHeadwear(
    headBone: THREE.Bone,
    style: HairStyle,
    o: Outfit,
    hs: number,
    hair: THREE.Material,
    mat: (c: number) => THREE.MeshLambertMaterial,
    put: (parent: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x?: number, y?: number, z?: number, sx?: number, sy?: number, sz?: number) => THREE.Mesh,
    ball: (r: number, w?: number, h?: number) => THREE.SphereGeometry,
  ) {
    const cap = (r: number, m: THREE.Material, y: number, sy = 0.9, tip = -0.46) => {
      const dome = put(headBone, new THREE.SphereGeometry(r * hs, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), m, 0, y * hs, -0.01 * hs, 1.0, sy, 1.04);
      dome.rotation.x = tip;
      return dome;
    };

    if (o.scarf) {
      const sc = mat(o.scarf);
      cap(0.122, sc, 0.175, 1.06, -0.28);
      put(headBone, new THREE.CapsuleGeometry(0.06 * hs, 0.17 * hs, 4, 8), sc, 0, 0.02 * hs, -0.08 * hs, 1.55, 1, 0.62);
    } else {
      if (style === 'receding') {
        for (const x of [-0.084, 0.084]) put(headBone, ball(0.048 * hs, 8, 6), hair, x * hs, 0.175 * hs, -0.026 * hs, 0.5, 1, 1.18);
      } else if (style === 'buzz') {
        cap(0.11, hair, 0.18, 0.98, -0.44);
      } else {
        cap(0.116, hair, 0.183, 1.04, -0.46);
      }
      put(headBone, ball(0.102 * hs, 12, 8), hair, 0, 0.148 * hs, -0.036 * hs, 0.96, 0.96, 0.86);

      if (style === 'wavy') {
        for (const [x, y, z, r] of [[-0.052, 0.27, 0.038, 0.044], [0.005, 0.286, 0.028, 0.05], [0.058, 0.268, 0.02, 0.044], [0.038, 0.25, 0.072, 0.034]] as const) {
          put(headBone, ball(r * hs, 8, 6), hair, x * hs, y * hs, z * hs, 1.25, 0.7, 1.0);
        }
      } else if (style === 'curly') {
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * Math.PI * 2;
          put(headBone, ball(0.038 * hs, 8, 6), hair, Math.cos(a) * 0.072 * hs, (0.255 + 0.015 * Math.sin(a * 3)) * hs, (Math.sin(a) * 0.072 - 0.01) * hs);
        }
      } else if (style === 'bun') {
        put(headBone, ball(0.058 * hs, 10, 8), hair, 0, 0.185 * hs, -0.122 * hs, 1.05, 0.95, 0.9);
      } else if (style === 'braid') {
        for (let i = 0; i < 6; i++) {
          put(headBone, ball((0.033 - i * 0.003) * hs, 8, 6), hair, (i % 2 ? 0.005 : -0.005) * hs, (0.095 - i * 0.06) * hs, (-0.102 - i * 0.006) * hs, 1.05, 1.18, 0.85);
        }
      } else if (style === 'short') {
        put(headBone, ball(0.042 * hs, 8, 6), hair, -0.038 * hs, 0.258 * hs, 0.055 * hs, 1.4, 0.65, 0.85).rotation.z = 0.2;
      }
    }

    if (o.beard) {
      put(headBone, ball(0.088 * hs, 12, 8), hair, 0, 0.088 * hs, 0.025 * hs, 0.98, 0.68, 0.82);
    }

    if (o.cap) {
      const c = mat(o.cap);
      cap(0.122, c, 0.21, 0.72, -0.2);
      const visor = put(headBone, new THREE.CylinderGeometry(0.115 * hs, 0.118 * hs, 0.014 * hs, 14, 1, false, -Math.PI * 0.42, Math.PI * 0.84), c, 0, 0.218 * hs, 0.045 * hs, 1.0, 1.0, 1.4);
      visor.rotation.x = 0.12;
    }

    if (o.glasses) {
      const frame = mat(0x201c1a);
      for (const x of [-0.035, 0.035]) {
        put(headBone, new THREE.TorusGeometry(0.023 * hs, 0.0038 * hs, 6, 14), frame, x * hs, 0.184 * hs, 0.108 * hs);
      }
      put(headBone, new THREE.BoxGeometry(0.024 * hs, 0.004 * hs, 0.004 * hs), frame, 0, 0.188 * hs, 0.108 * hs);
      for (const side of [-1, 1]) {
        put(headBone, new THREE.BoxGeometry(0.004 * hs, 0.004 * hs, 0.095 * hs), frame, side * 0.06 * hs, 0.186 * hs, 0.06 * hs);
      }
    }

    if (o.bloom) {
      const bMat = mat(o.bloom);
      for (let i = -2; i <= 2; i++) {
        put(headBone, ball(0.019 * hs, 6, 5), bMat, i * 0.025 * hs, (0.21 - Math.abs(i) * 0.01) * hs, (-0.116 + Math.abs(i) * 0.012) * hs);
      }
    }
  }

  /** The things each trade holds. Hands hang down (-y), so a held thing points along -y from the palm. */
  private addTools(mat: (c: number) => THREE.MeshLambertMaterial) {
    const R = this.bones[BONE.handR];
    const L = this.bones[BONE.handL];
    const put = (parent: THREE.Object3D, geo: THREE.BufferGeometry, color: number, x = 0, y = 0, z = 0) => {
      const m = new THREE.Mesh(geo, mat(color));
      m.position.set(x, y, z);
      parent.add(m);
      return m;
    };
    const cup = () => new THREE.CylinderGeometry(0.04, 0.035, 0.1, 8);
    switch (this.action) {
      case 'pour': {
        const kettle = put(R, new THREE.CylinderGeometry(0.08, 0.1, 0.16, 10), 0x9a948a, 0, -0.1, 0.02);
        put(kettle, new THREE.CylinderGeometry(0.015, 0.02, 0.14, 6), 0x9a948a, 0, -0.04, 0.1).rotation.x = 1.0;
        put(L, cup(), 0xd8d2c4, 0, -0.06, 0.03);
        const s = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 6), new THREE.MeshBasicMaterial({ color: 0xb07a40, transparent: true, opacity: 0.85 }));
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
        put(L, new THREE.SphereGeometry(0.1, 8, 6), 0x8fa2b4, 0, -0.06, 0.06).scale.set(0.5, 1.8, 0.5);
        break;
      case 'arrange': {
        const stem = new THREE.Group();
        put(stem, new THREE.CylinderGeometry(0.01, 0.01, 0.3, 5), 0x4f7a3a, 0, -0.12);
        put(stem, new THREE.SphereGeometry(0.07, 8, 6), 0xe87a5a, 0, -0.28);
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
        put(R, new THREE.BoxGeometry(0.5, 0.04, 0.04), 0x2a2620, 0.24, -0.05);
        break;
      case 'measure':
        put(R, new THREE.BoxGeometry(0.5, 0.012, 0.03), 0xe0c040, 0.24, -0.06);
        break;
      case 'press':
        put(R, new THREE.BoxGeometry(0.12, 0.08, 0.22), 0x9aa0a8, 0, -0.08, 0.04);
        break;
      case 'coil':
        put(R, new THREE.CylinderGeometry(0.025, 0.025, 0.4, 6), 0xc8a86a, 0, -0.2);
        put(L, new THREE.TorusGeometry(0.14, 0.03, 6, 14), 0xc8a86a, 0, -0.12, 0.04);
        break;
    }
  }

  /** Strikes the pose for time t on the 13-bone Skeleton, including posture stoop and asynchronous blinking. */
  update(t: number) {
    const p = workerPose(this.action, t, this.seed);
    const setArm = (sh: THREE.Bone, el: THREE.Bone, s: { fwd: number; side: number; elbow: number }, left: boolean) => {
      sh.rotation.set(-s.fwd, 0, left ? s.side : -s.side);
      el.rotation.x = -s.elbow;
    };
    setArm(this.bones[BONE.shoulderL], this.bones[BONE.elbowL], p.armL, true);
    setArm(this.bones[BONE.shoulderR], this.bones[BONE.elbowR], p.armR, false);
    this.bones[BONE.torso].rotation.set(p.lean + this.physique.stoop, p.twist, 0);
    this.bones[BONE.head].rotation.set(p.pitch, p.yaw, 0);

    // Subtle asynchronous blinking (eyelids sweep down over the eye and back up)
    const blinkCycle = ((t + this.seed * 1.37) % 4.3 + 4.3) % 4.3;
    const blink = blinkCycle < 0.14 ? Math.sin((blinkCycle / 0.14) * Math.PI) : 0;
    for (const lid of this.eyelids) lid.rotation.x = -0.35 + blink * 1.65;

    const sit = p.stance === 'sit';
    const squat = p.stance === 'squat';
    this.bones[BONE.hips].position.y = sit ? SEAT : squat ? SQUAT : HIP_Y;
    const legs: [THREE.Bone, THREE.Bone][] = [
      [this.bones[BONE.hipL], this.bones[BONE.kneeL]],
      [this.bones[BONE.hipR], this.bones[BONE.kneeR]],
    ];
    legs.forEach(([hip, knee], i) => {
      hip.rotation.x = sit ? -1.5 : squat ? -1.9 + i * 0.3 : 0;
      knee.rotation.x = sit ? 1.5 : squat ? 2.3 - i * 0.2 : 0;
      hip.rotation.z = sit || squat ? (i ? 0.12 : -0.12) : 0;
    });

    if (this.skirt) this.skirt.visible = !sit && !squat;
    if (this.held) this.held.visible = p.beat > 0.5;
    if (this.stream) {
      this.root.updateMatrixWorld(true);
      const a = this.root.worldToLocal(this.bones[BONE.handR].localToWorld(new THREE.Vector3(0, -0.12, 0.12)));
      const b = this.root.worldToLocal(this.bones[BONE.handL].localToWorld(new THREE.Vector3(0, -0.02, 0.03)));
      const len = a.distanceTo(b);
      this.stream.visible = p.beat > 0.25 && len > 0.1;
      this.stream.position.copy(a).add(b).multiplyScalar(0.5);
      this.stream.scale.set(1, len, 1);
      this.stream.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    }
  }

  dispose() {
    this.atlas?.dispose();
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose?.();
      (m.material as THREE.Material | undefined)?.dispose?.();
    });
  }
}
