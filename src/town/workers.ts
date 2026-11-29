import * as THREE from 'three';
import { OUTFITS, workerPose, type Action, type HairStyle, type Outfit, type OutfitId } from './workerActions';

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

/** A colour made darker by k (0 to 1). */
const darken = (c: number, k: number) => {
  const ch = (s: number) => Math.round(((c >> s) & 255) * k);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};

/**
 * A shop worker: a low-poly person made of rounded, tapered pieces (a head with a face and hair, a chest that narrows
 * to the waist, tapered arms and legs), with jointed arms and legs, a thing in hand for their trade, and a loop of work.
 * Each one gets their own height, build, hair and face from their seed, so no two look alike. Guha's own background
 * people can replace them later.
 */

interface Arm {
  shoulder: THREE.Group;
  elbow: THREE.Group;
  hand: THREE.Group;
}

const HIP = 0.86;
/** How high the hips sit on a stool, or squatting. */
const SEAT = 0.5;
const SQUAT = 0.48;

export class Worker {
  readonly root = new THREE.Group();
  /** Every material, so the town can light them up a little at night. */
  readonly materials: THREE.MeshLambertMaterial[] = [];
  private readonly hips = new THREE.Group();
  private readonly torso = new THREE.Group();
  private readonly head = new THREE.Group();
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
    const mat = (c: number) => {
      const m = new THREE.MeshLambertMaterial({ color: c, flatShading: true });
      this.materials.push(m);
      return m;
    };
    // each worker is drawn a little differently: taller or shorter, slighter or broader, their own hair and face
    const rnd = random(seed);
    const tall = 0.94 + 0.12 * rnd();
    const girth = 0.9 + 0.28 * rnd();
    const woman = !!o.skirt;
    const hairStyle: HairStyle = o.hairStyle ?? (woman ? (rnd() < 0.5 ? 'bun' : 'braid') : (['short', 'curly', 'receding'] as const)[Math.floor(rnd() * 3)]);
    const moustache = !woman && (o.moustache ?? rnd() < 0.6);
    const beard = !woman && (o.beard ?? rnd() < 0.25);
    const longSleeves = o.longSleeves ?? (!woman && rnd() < 0.4);
    this.root.scale.setScalar(tall);

    const put = (parent: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => {
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.set(x, y, z);
      mesh.scale.set(sx, sy, sz);
      parent.add(mesh);
      return mesh;
    };
    const ball = (r: number, w = 10, h = 7) => new THREE.SphereGeometry(r, w, h);
    /** A tapered limb hanging down from its joint. */
    const limb = (parent: THREE.Object3D, top: number, bottom: number, len: number, m: THREE.Material, y = 0) => put(parent, new THREE.CylinderGeometry(top, bottom, len, 8), m, 0, y - len / 2);
    const skin = mat(o.skin);
    const top = mat(o.top);
    const bottom = mat(o.bottom);
    const hair = mat(o.hair);
    const feet = mat(0x2a2420);
    const dark = mat(0x1a1410);
    const lip = mat(darken(o.skin, 0.7));

    this.root.add(this.hips);
    this.hips.position.y = HIP;
    // legs: thigh and shin on hip and knee joints, a knee to bend round and a rounded shoe
    for (const x of [-0.095, 0.095]) {
      const hip = new THREE.Group();
      hip.position.x = x * girth;
      limb(hip, 0.085 * girth, 0.066, 0.43, bottom, 0.01);
      const knee = new THREE.Group();
      knee.position.y = -0.42;
      put(knee, ball(0.066, 8, 6), bottom);
      limb(knee, 0.064, 0.048, 0.38, woman ? skin : bottom);
      put(knee, ball(0.06, 8, 5), feet, 0, -0.39, 0.05, 0.95, 0.6, 1.9);
      hip.add(knee);
      this.hips.add(hip);
      this.legs.push({ hip, knee });
    }
    if (o.skirt) {
      // a saree falls to the ankles while standing, a darker border at its hem
      this.skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.17 * girth, 0.27, 0.82, 12), bottom);
      this.skirt.position.y = -0.41;
      put(this.skirt, new THREE.CylinderGeometry(0.272, 0.276, 0.07, 12), mat(darken(o.bottom, 0.6)), 0, -0.37);
      this.hips.add(this.skirt);
    }
    // body: hips, a chest that narrows to the waist, round shoulders, a belly on the broader ones
    this.hips.add(this.torso);
    put(this.torso, ball(0.17, 10, 6), bottom, 0, 0.02, 0, 1.05 * girth, 0.55, 0.72 * girth);
    put(this.torso, new THREE.CylinderGeometry(0.17, 0.15, 0.48, 10), top, 0, 0.28, 0, girth, 1, 0.66 * girth);
    put(this.torso, ball(0.17, 10, 6), top, 0, 0.5, 0, 1.12 * girth, 0.42, 0.68 * girth);
    if (girth > 1.08 && !woman) put(this.torso, ball(0.15, 10, 6), top, 0, 0.17, 0.03, girth, 1.0, 0.8 * girth);
    if (!woman) {
      // an open collar and the line of buttons down the front
      put(this.torso, new THREE.TorusGeometry(0.06, 0.016, 4, 10), mat(darken(o.top, 0.85)), 0, 0.575, 0.0, 1, 1, 0.9).rotation.x = Math.PI / 2;
      put(this.torso, new THREE.BoxGeometry(0.016, 0.4, 0.01), mat(darken(o.top, 0.8)), 0, 0.33, 0.114 * girth);
    }
    if (o.skirt) put(this.torso, new THREE.BoxGeometry(0.085, 0.5, 0.23), mat(darken(o.top, 0.88)), 0.05, 0.28, 0, girth, 1, girth).rotation.z = -0.38; // the pallu across the chest and over one shoulder
    if (o.apron) {
      const a = mat(o.apron);
      // a bib apron from the chest to the thighs, hung from the neck on two straps
      put(this.torso, new THREE.BoxGeometry(0.25, 0.6, 0.012), a, 0, 0.12, 0.118 * girth, girth, 1, 1);
      for (const x of [-0.06, 0.06]) put(this.torso, new THREE.BoxGeometry(0.018, 0.16, 0.018), a, x, 0.5, 0.1 * girth).rotation.z = x * 2;
    }
    if (o.towel) put(this.torso, new THREE.BoxGeometry(0.12, 0.05, 0.26), mat(o.towel), -0.12 * girth, 0.6, 0, 1, 1, girth);
    if (o.tape) for (const x of [-0.07, 0.07]) put(this.torso, new THREE.BoxGeometry(0.035, 0.38, 0.01), mat(o.tape), x, 0.38, 0.118 * girth);
    // neck and head
    put(this.torso, new THREE.CylinderGeometry(0.048, 0.055, 0.12, 8), skin, 0, 0.62);
    this.head.position.y = 0.62;
    this.torso.add(this.head);
    put(this.head, ball(0.105, 12, 9), skin, 0, 0.17, 0, 0.94, 1.15, 1.0);
    for (const x of [-0.1, 0.1]) put(this.head, ball(0.024, 6, 4), skin, x, 0.17, -0.005, 0.6, 1, 1);
    put(this.head, new THREE.ConeGeometry(0.02, 0.05, 5), skin, 0, 0.165, 0.112).rotation.x = Math.PI / 2;
    for (const x of [-0.038, 0.038]) {
      put(this.head, ball(0.013, 6, 4), dark, x, 0.19, 0.094);
      put(this.head, new THREE.BoxGeometry(0.042, 0.011, 0.01), hair, x, 0.218, 0.097).rotation.z = x > 0 ? -0.15 : 0.15;
    }
    put(this.head, new THREE.BoxGeometry(0.042, 0.009, 0.01), lip, 0, 0.12, 0.097);
    if (moustache) put(this.head, new THREE.BoxGeometry(0.075, 0.018, 0.02), hair, 0, 0.138, 0.102);
    if (beard) put(this.head, ball(0.095, 10, 6), hair, 0, 0.1, 0.025, 0.95, 0.62, 0.8);
    // hair, cap or headscarf
    // a dome over the crown, tipped back so it sits above the brow in front and down to the nape behind
    const cap = (r: number, m: THREE.Material, y: number, sy = 0.85, tip = -0.5) => {
      const dome = put(this.head, new THREE.SphereGeometry(r, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), m, 0, y, -0.012, 0.98, sy, 1.04);
      dome.rotation.x = tip;
      return dome;
    };
    if (o.scarf) {
      const sc = mat(o.scarf);
      cap(0.124, sc, 0.18, 1.05, -0.3);
      put(this.head, new THREE.CapsuleGeometry(0.06, 0.18, 3, 8), sc, 0, 0.02, -0.08, 1.6, 1, 0.6);
    } else {
      if (hairStyle !== 'receding') cap(0.113, hair, 0.185, 1.02);
      else for (const x of [-0.085, 0.085]) put(this.head, ball(0.05, 8, 6), hair, x, 0.18, -0.03, 0.5, 1, 1.2);
      // the back of the head, under the cap of hair
      put(this.head, ball(0.1, 10, 6), hair, 0, 0.15, -0.035, 0.95, 0.95, 0.85);
      if (hairStyle === 'bun') put(this.head, ball(0.055, 8, 6), hair, 0, 0.2, -0.12);
      if (hairStyle === 'braid') put(this.head, new THREE.CapsuleGeometry(0.035, 0.32, 3, 6), hair, 0, -0.08, -0.105).rotation.x = 0.12;
      if (hairStyle === 'curly') for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        put(this.head, ball(0.042, 6, 4), hair, Math.cos(a) * 0.07, 0.26 + 0.015 * Math.sin(a * 3), Math.sin(a) * 0.07 - 0.01);
      }
    }
    if (o.cap) {
      const c = mat(o.cap);
      cap(0.12, c, 0.215, 0.7, -0.2);
      put(this.head, new THREE.BoxGeometry(0.17, 0.014, 0.1), c, 0, 0.225, 0.12).rotation.x = -0.12;
    }
    if (o.glasses) {
      for (const x of [-0.038, 0.038]) put(this.head, new THREE.TorusGeometry(0.025, 0.005, 4, 10), dark, x, 0.19, 0.108);
      put(this.head, new THREE.BoxGeometry(0.03, 0.006, 0.006), dark, 0, 0.195, 0.108);
    }
    if (o.bloom) put(this.head, ball(0.035, 6, 4), mat(o.bloom), 0.05, 0.22, -0.12);
    // arms: upper arm on the shoulder, forearm on the elbow, a hand to hold things
    const arm = (x: number): Arm => {
      const shoulder = new THREE.Group();
      shoulder.position.set(x * girth, 0.52, 0);
      put(shoulder, ball(0.058, 8, 6), top);
      if (longSleeves) limb(shoulder, 0.054, 0.046, 0.29, top);
      else {
        limb(shoulder, 0.056, 0.052, 0.13, top);
        limb(shoulder, 0.046, 0.042, 0.17, skin, -0.12);
      }
      const elbow = new THREE.Group();
      elbow.position.y = -0.28;
      put(elbow, ball(0.043, 6, 5), longSleeves ? top : skin);
      limb(elbow, 0.042, 0.034, 0.25, longSleeves ? top : skin);
      const hand = new THREE.Group();
      hand.position.y = -0.28;
      put(hand, ball(0.04, 8, 6), skin, 0, -0.005, 0, 0.75, 1.15, 0.6);
      elbow.add(hand);
      shoulder.add(elbow);
      this.torso.add(shoulder);
      return { shoulder, elbow, hand };
    };
    // facing south (+z), the worker's left hand is on the east (+x)
    this.armL = arm(0.21);
    this.armR = arm(-0.21);
    this.addTools(mat);
    // a soft shadow under them
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.42, 16), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.02;
    this.root.add(shadow);
    this.update(0);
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

  /** Strikes the pose for time t. */
  update(t: number) {
    const p = workerPose(this.action, t, this.seed);
    const setArm = (a: Arm, s: { fwd: number; side: number; elbow: number }, left: boolean) => {
      a.shoulder.rotation.set(-s.fwd, 0, left ? s.side : -s.side);
      a.elbow.rotation.x = -s.elbow;
    };
    setArm(this.armL, p.armL, true);
    setArm(this.armR, p.armR, false);
    this.torso.rotation.set(p.lean, p.twist, 0);
    this.head.rotation.set(p.pitch, p.yaw, 0);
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
      (m.material as THREE.Material | undefined)?.dispose?.();
    });
  }
}
