import * as THREE from 'three';

/**
 * The player's detective in the town: a Tamil man in his mid thirties, built the same way as the shop workers (rounded,
 * tapered low-poly pieces on jointed arms and legs) and dressed to match his portraits: a charcoal trench coat with the
 * collar turned up, a white shirt and dark tie, wavy black hair, a thick moustache and a short beard. He carries a
 * notebook and pen. Walking, his arms and legs swing with bent knees; standing still, he opens the notebook, writes and
 * looks about. Guha's own model can replace him later.
 */

/** Joint angles in radians: arms raise forward (fwd), swing out (side) and bend at the elbow; legs swing at the hip and bend at the knee. */
export interface DetectivePose {
  armL: { fwd: number; side: number; elbow: number };
  armR: { fwd: number; side: number; elbow: number };
  legL: { hip: number; knee: number };
  legR: { hip: number; knee: number };
  /** Forward lean of the body, head nod (positive looks down) and head turn (positive to his left). */
  lean: number;
  pitch: number;
  yaw: number;
  /** How far the body rises on each step, in metres. */
  bob: number;
}

/** Seconds standing still before he opens the notebook. */
export const NOTEBOOK_AFTER = 1.2;
/** Seconds of one idle loop: write, look up and about, write again. */
export const IDLE_LOOP = 7;

/**
 * Where his joints want to be. `stride` is the distance walked so far (it drives the steps), `idle` the seconds since he
 * last moved, `run` whether he is running.
 */
export function detectivePose(moving: boolean, stride: number, idle: number, run = false): DetectivePose {
  if (moving) {
    const s = Math.sin(stride * 3.2);
    const amp = run ? 0.75 : 0.5;
    // the knee bends as the leg comes forward through its swing, and stays nearly straight when planted
    const knee = (phase: number) => 0.15 + (run ? 1.0 : 0.6) * Math.max(0, Math.sin(stride * 3.2 + phase));
    return {
      legL: { hip: -s * amp, knee: knee(-Math.PI / 2) },
      legR: { hip: s * amp, knee: knee(Math.PI / 2) },
      // the notebook hand swings less, the pen hand freely, each opposite its leg
      armL: { fwd: s * amp * 0.5, side: 0.1, elbow: 0.55 },
      armR: { fwd: -s * amp * 0.9, side: 0.08, elbow: 0.3 + (run ? 0.6 : 0) },
      lean: run ? 0.14 : 0.05,
      pitch: 0.04,
      yaw: 0,
      bob: Math.abs(Math.cos(stride * 3.2)) * (run ? 0.05 : 0.03),
    };
  }
  const standing: DetectivePose = {
    legL: { hip: 0, knee: 0.04 },
    legR: { hip: 0, knee: 0.04 },
    armL: { fwd: 0.12, side: 0.1, elbow: 0.45 },
    armR: { fwd: 0.05, side: 0.08, elbow: 0.2 },
    lean: 0,
    pitch: 0.05,
    yaw: 0,
    bob: 0,
  };
  if (idle < NOTEBOOK_AFTER) return standing;
  // the notebook comes up in front of his chest; he writes, then looks up and glances left and right, then writes again
  const u = ((idle - NOTEBOOK_AFTER) % IDLE_LOOP) / IDLE_LOOP;
  const looking = u > 0.55 && u < 0.9;
  const glance = looking ? Math.sin(((u - 0.55) / 0.35) * Math.PI * 2) * 0.55 : 0;
  const scribble = looking ? 0 : Math.sin(idle * 9) * 0.05;
  return {
    ...standing,
    armL: { fwd: 0.55, side: -0.45, elbow: 1.55 },
    armR: { fwd: 0.6 + scribble, side: -0.55, elbow: 1.45 + scribble },
    pitch: looking ? 0.02 : 0.45,
    yaw: glance,
  };
}

interface Arm {
  shoulder: THREE.Group;
  elbow: THREE.Group;
  hand: THREE.Group;
}
interface Leg {
  hip: THREE.Group;
  knee: THREE.Group;
}

const HIP = 0.9;
const SKIN = 0x9a6234;
const HAIR = 0x1c1614;
const COAT = 0x4c4650;
const SHIRT = 0xe8e2dc;
const TIE = 0x2a2530;
const TROUSERS = 0x35353d;
const SHOES = 0x3a2418;

export class Detective {
  readonly root = new THREE.Group();
  /** He faces +z inside `body`; the town turns `root` to his heading, which faces -z. */
  private readonly body = new THREE.Group();
  private readonly hips = new THREE.Group();
  private readonly torso = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly armL: Arm;
  private readonly armR: Arm;
  private readonly legL: Leg;
  private readonly legR: Leg;
  /** The coat's skirt, which flares a little as he walks. */
  private readonly coatTail: THREE.Mesh;
  private pose: DetectivePose = detectivePose(false, 0, 0);
  private idle = 0;

  constructor() {
    const mat = (c: number) => new THREE.MeshLambertMaterial({ color: c, flatShading: true });
    const skin = mat(SKIN);
    const hair = mat(HAIR);
    const coat = mat(COAT);
    const coatDark = mat(0x37323b);
    // the open collar and coat skirt are seen from inside too
    const coatOpen = mat(COAT);
    coatOpen.side = THREE.DoubleSide;
    const shirt = mat(SHIRT);
    const tie = mat(TIE);
    const trousers = mat(TROUSERS);
    const shoes = mat(SHOES);
    const dark = mat(0x120e0c);
    const white = mat(0xf2eee6);
    const stubble = mat(0x5e3c26);
    const lip = mat(0x6e4026);
    const button = mat(0x6a5a48);

    const put = (parent: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => {
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.set(x, y, z);
      mesh.scale.set(sx, sy, sz);
      parent.add(mesh);
      return mesh;
    };
    const ball = (r: number, w = 10, h = 7) => new THREE.SphereGeometry(r, w, h);
    const limb = (parent: THREE.Object3D, top: number, bottom: number, len: number, m: THREE.Material, y = 0) => put(parent, new THREE.CylinderGeometry(top, bottom, len, 8), m, 0, y - len / 2);

    this.root.add(this.body);
    this.body.rotation.y = Math.PI;
    this.body.scale.setScalar(1.04);
    this.body.add(this.hips);
    this.hips.position.y = HIP;

    // legs: dark trousers, a knee joint, polished brown shoes
    const leg = (x: number): Leg => {
      const hip = new THREE.Group();
      hip.position.x = x;
      limb(hip, 0.088, 0.07, 0.45, trousers, 0.01);
      const knee = new THREE.Group();
      knee.position.y = -0.44;
      put(knee, ball(0.068, 8, 6), trousers);
      limb(knee, 0.066, 0.052, 0.4, trousers);
      put(knee, ball(0.062, 8, 5), shoes, 0, -0.41, 0.05, 0.95, 0.6, 2.0);
      hip.add(knee);
      this.hips.add(hip);
      return { hip, knee };
    };
    this.legL = leg(0.1);
    this.legR = leg(-0.1);

    // body: a chest narrowing to the waist, the trench coat over it
    this.hips.add(this.torso);
    put(this.torso, ball(0.18, 10, 6), coat, 0, 0.02, 0, 1.1, 0.55, 0.78);
    put(this.torso, new THREE.CylinderGeometry(0.19, 0.165, 0.5, 10), coat, 0, 0.28, 0, 1, 1, 0.68);
    put(this.torso, ball(0.19, 10, 6), coat, 0, 0.5, 0, 1.18, 0.42, 0.7);
    // the open front: white shirt and dark tie in a V down to the belt
    const front = 0.117;
    put(this.torso, new THREE.BoxGeometry(0.13, 0.3, 0.01), shirt, 0, 0.44, front);
    put(this.torso, new THREE.BoxGeometry(0.04, 0.27, 0.012), tie, 0, 0.41, front + 0.006);
    put(this.torso, new THREE.BoxGeometry(0.05, 0.04, 0.014), tie, 0, 0.55, front + 0.006);
    // lapels folding back on each side of the V, and the coat's double row of buttons below it
    for (const side of [-1, 1]) {
      put(this.torso, new THREE.BoxGeometry(0.075, 0.3, 0.02), coatDark, side * 0.08, 0.44, front + 0.004).rotation.z = side * -0.28;
      for (const y of [0.18, 0.28]) put(this.torso, new THREE.CylinderGeometry(0.012, 0.012, 0.01, 6), button, side * 0.06, y, front + 0.008).rotation.x = Math.PI / 2;
    }
    // the belt tied at the waist
    put(this.torso, new THREE.CylinderGeometry(0.172, 0.172, 0.045, 10), coatDark, 0, 0.1, 0, 1.02, 1, 0.72);
    // the turned-up collar standing round the back and sides of the neck
    put(this.torso, new THREE.CylinderGeometry(0.115, 0.1, 0.08, 10, 1, true, Math.PI * 0.62, Math.PI * 1.76), coatOpen, 0, 0.62, -0.01);
    for (const side of [-1, 1]) put(this.torso, new THREE.BoxGeometry(0.06, 0.075, 0.016), coat, side * 0.095, 0.615, 0.07).rotation.set(-0.2, side * 0.8, 0);
    // epaulettes on the shoulders
    for (const side of [-1, 1]) put(this.torso, new THREE.BoxGeometry(0.09, 0.012, 0.05), coatDark, side * 0.16, 0.58, 0).rotation.z = side * -0.25;
    // the coat's skirt down to the knees, open at the front
    this.coatTail = put(this.hips, new THREE.CylinderGeometry(0.2, 0.27, 0.56, 12, 1, true, Math.PI * 0.14, Math.PI * 1.72), coatOpen, 0, -0.27, 0, 1, 1, 0.78);

    // neck and head
    put(this.torso, new THREE.CylinderGeometry(0.05, 0.057, 0.12, 8), skin, 0, 0.63);
    this.head.position.y = 0.63;
    this.head.scale.setScalar(1.1);
    this.torso.add(this.head);
    put(this.head, ball(0.105, 12, 9), skin, 0, 0.17, 0, 0.92, 1.16, 1.0);
    // a square jaw with a short beard along it
    put(this.head, ball(0.088, 10, 6), stubble, 0, 0.11, 0.012, 0.98, 0.56, 0.84);
    for (const x of [-0.1, 0.1]) put(this.head, ball(0.024, 6, 4), skin, x, 0.17, -0.005, 0.6, 1, 1);
    put(this.head, new THREE.ConeGeometry(0.021, 0.055, 5), skin, 0, 0.165, 0.112).rotation.x = Math.PI / 2;
    // eyes with whites, and heavy brows drawn a little together: he is thinking
    for (const x of [-0.037, 0.037]) {
      put(this.head, ball(0.013, 6, 4), white, x, 0.19, 0.091, 1.25, 0.75, 0.6);
      put(this.head, ball(0.0085, 6, 4), dark, x, 0.19, 0.098);
      put(this.head, new THREE.BoxGeometry(0.05, 0.015, 0.014), hair, x, 0.219, 0.098).rotation.z = x > 0 ? 0.18 : -0.18;
    }
    put(this.head, new THREE.BoxGeometry(0.04, 0.009, 0.01), lip, 0, 0.115, 0.1);
    // the thick moustache, drooping a little at the ends
    put(this.head, new THREE.BoxGeometry(0.07, 0.022, 0.022), hair, 0, 0.137, 0.104);
    for (const side of [-1, 1]) put(this.head, new THREE.BoxGeometry(0.022, 0.03, 0.02), hair, side * 0.037, 0.125, 0.1).rotation.z = side * 0.4;
    // wavy black hair: a cap over the crown, fuller on top, a wave falling over the brow, short at the sides
    const crown = put(this.head, new THREE.SphereGeometry(0.118, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), hair, 0, 0.19, -0.012, 1.0, 1.05, 1.06);
    crown.rotation.x = -0.45;
    put(this.head, ball(0.1, 10, 6), hair, 0, 0.15, -0.04, 0.96, 0.95, 0.85);
    const waves: [number, number, number, number][] = [
      [-0.06, 0.28, 0.04, 0.05],
      [0.0, 0.295, 0.03, 0.055],
      [0.06, 0.28, 0.02, 0.05],
      [-0.03, 0.28, -0.05, 0.055],
      [0.04, 0.275, -0.06, 0.05],
      [0.085, 0.25, 0.05, 0.04],
    ];
    for (const [x, y, z, r] of waves) put(this.head, new THREE.IcosahedronGeometry(r, 0), hair, x, y, z, 1.2, 0.75, 1);
    put(this.head, new THREE.IcosahedronGeometry(0.035, 0), hair, -0.045, 0.245, 0.095, 1.3, 0.7, 0.6).rotation.z = 0.5;
    for (const x of [-0.094, 0.094]) put(this.head, new THREE.BoxGeometry(0.012, 0.05, 0.026), hair, x, 0.165, 0.03);

    // arms in the coat's long sleeves, with the shirt cuff showing at the wrist
    const arm = (x: number): Arm => {
      const shoulder = new THREE.Group();
      shoulder.position.set(x, 0.52, 0);
      put(shoulder, ball(0.064, 8, 6), coat);
      limb(shoulder, 0.06, 0.052, 0.29, coat);
      const elbow = new THREE.Group();
      elbow.position.y = -0.28;
      put(elbow, ball(0.05, 6, 5), coat);
      limb(elbow, 0.05, 0.046, 0.24, coat);
      put(elbow, new THREE.CylinderGeometry(0.04, 0.04, 0.025, 8), shirt, 0, -0.245);
      const hand = new THREE.Group();
      hand.position.y = -0.28;
      put(hand, ball(0.04, 8, 6), skin, 0, -0.005, 0, 0.75, 1.15, 0.6);
      elbow.add(hand);
      shoulder.add(elbow);
      this.torso.add(shoulder);
      return { shoulder, elbow, hand };
    };
    // facing +z, his left hand is on the +x side
    this.armL = arm(0.225);
    this.armR = arm(-0.225);
    // a notebook in his left hand, open with a pen in his right; a watch on the left wrist
    const book = new THREE.Group();
    put(book, new THREE.BoxGeometry(0.13, 0.17, 0.02), mat(0x5a3a24), 0, 0, 0);
    put(book, new THREE.BoxGeometry(0.12, 0.16, 0.012), mat(0xf0e8d4), 0, 0, 0.012);
    book.position.set(0, -0.07, 0.05);
    book.rotation.x = -0.25;
    this.armL.hand.add(book);
    const pen = put(this.armR.hand, new THREE.CylinderGeometry(0.006, 0.004, 0.12, 5), mat(0x1a2a4a), 0, -0.04, 0.03);
    pen.rotation.x = 1.2;
    put(this.armL.elbow, new THREE.CylinderGeometry(0.044, 0.044, 0.02, 8), mat(0x8a7a5a), 0, -0.225);

    // a soft shadow under him
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.45, 18), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.02;
    this.root.add(shadow);
    this.apply(this.pose);
  }

  /** Moves him on by dt seconds: walking or running if `moving`, else standing and, after a moment, writing in his notebook. */
  update(dt: number, moving: boolean, stride: number, run = false) {
    this.idle = moving ? 0 : this.idle + dt;
    const want = detectivePose(moving, stride, this.idle, run);
    const k = Math.min(1, dt * (moving ? 14 : 6));
    const mix = (a: number, b: number) => a + (b - a) * k;
    const p = this.pose;
    this.pose = {
      armL: { fwd: mix(p.armL.fwd, want.armL.fwd), side: mix(p.armL.side, want.armL.side), elbow: mix(p.armL.elbow, want.armL.elbow) },
      armR: { fwd: mix(p.armR.fwd, want.armR.fwd), side: mix(p.armR.side, want.armR.side), elbow: mix(p.armR.elbow, want.armR.elbow) },
      legL: { hip: mix(p.legL.hip, want.legL.hip), knee: mix(p.legL.knee, want.legL.knee) },
      legR: { hip: mix(p.legR.hip, want.legR.hip), knee: mix(p.legR.knee, want.legR.knee) },
      lean: mix(p.lean, want.lean),
      pitch: mix(p.pitch, want.pitch),
      yaw: mix(p.yaw, want.yaw),
      bob: mix(p.bob, want.bob),
    };
    this.apply(this.pose);
  }

  /** Seconds he has stood still. */
  get stillFor() {
    return this.idle;
  }

  private apply(p: DetectivePose) {
    const setArm = (a: Arm, s: { fwd: number; side: number; elbow: number }, left: boolean) => {
      a.shoulder.rotation.set(-s.fwd, 0, left ? s.side : -s.side);
      a.elbow.rotation.x = -s.elbow;
    };
    setArm(this.armL, p.armL, true);
    setArm(this.armR, p.armR, false);
    for (const [leg, s] of [
      [this.legL, p.legL],
      [this.legR, p.legR],
    ] as const) {
      leg.hip.rotation.x = -s.hip;
      leg.knee.rotation.x = s.knee;
    }
    this.hips.position.y = HIP + p.bob;
    this.torso.rotation.x = p.lean;
    this.head.rotation.set(p.pitch, p.yaw, 0);
    // the coat's skirt flares out with the wider of the two legs' swing
    this.coatTail.scale.x = 1 + 0.25 * Math.max(Math.abs(p.legL.hip), Math.abs(p.legR.hip));
  }

  dispose() {
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose?.();
      (m.material as THREE.Material | undefined)?.dispose?.();
    });
  }
}
