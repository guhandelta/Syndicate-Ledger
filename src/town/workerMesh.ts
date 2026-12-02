import * as THREE from 'three';
import type { FaceShape, NoseKind, Outfit } from './workerActions';
import type { PhysiqueSpec } from './workers';

/**
 * Unified seamless SkinnedMesh + 13-bone Skeleton builder for Port Calder's shop workers.
 * Replaces detached balls/cylinders with continuous, anatomically-proportioned welded meshes
 * whose shoulders, elbows, waist, hips, knees, and neck deform smoothly during trade animations.
 */

export const BONE = {
  hips: 0,
  torso: 1,
  head: 2,
  shoulderL: 3,
  elbowL: 4,
  handL: 5,
  shoulderR: 6,
  elbowR: 7,
  handR: 8,
  hipL: 9,
  kneeL: 10,
  hipR: 11,
  kneeR: 12,
} as const;

export const HIP_Y = 0.86;
export const NECK_Y = 0.62;
export const SHOULDER_Y = 0.50;
export const UPPER_ARM_LEN = 0.27;
export const FOREARM_LEN = 0.26;
export const THIGH_LEN = 0.42;

export interface RingSlice {
  x: number;
  y: number;
  z: number;
  rx: number;
  rz: number;
  /** UV vertical coordinate in atlas space (0..1). */
  v: number;
  /** Primary and secondary bone indices + primary weight (0..1). */
  b0: number;
  b1: number;
  w0: number;
  /** Optional forward projection (e.g. belly, bust, shoe toe). */
  fwdBias?: number;
  /** Optional pleat ripple amplitude for draped skirts. */
  pleat?: number;
}

interface MeshBuilder {
  pos: number[];
  uv: number[];
  skinIdx: number[];
  skinWgt: number[];
  index: number[];
}

function newBuilder(): MeshBuilder {
  return { pos: [], uv: [], skinIdx: [], skinWgt: [], index: [] };
}

/**
 * Appends a closed, smoothly-skinned anatomical tube through `rings`.
 * Angle `a = 0` points straight forward (+Z), mapped to the center of `[uMin, uMax]` so front details
 * (face, buttons, apron, zari pallu) align seamlessly with the painted texture atlas.
 */
function addSkinnedTube(
  b: MeshBuilder,
  rings: RingSlice[],
  uMin: number,
  uMax: number,
  sides = 16,
  capTop = true,
  capBottom = true,
) {
  const baseVertex = b.pos.length / 3;
  const cols = sides + 1; // duplicate seam column for clean UV wrap

  for (let r = 0; r < rings.length; r++) {
    const s = rings[r];
    for (let i = 0; i <= sides; i++) {
      const frac = i / sides; // 0..1 around the tube; 0.5 is straight forward (+Z)
      const a = (frac - 0.5) * Math.PI * 2;
      const sinA = Math.sin(a);
      const cosA = Math.cos(a);
      let rx = s.rx;
      let rz = s.rz;
      if (s.pleat) {
        const ripple = 1 + s.pleat * Math.sin(a * 10);
        rx *= ripple;
        rz *= ripple;
      }
      const vx = s.x + sinA * rx;
      let vz = s.z + cosA * rz;
      if (s.fwdBias && cosA > 0) vz += s.fwdBias * cosA * cosA;

      b.pos.push(vx, s.y, vz);
      b.uv.push(uMin + frac * (uMax - uMin), s.v);
      b.skinIdx.push(s.b0, s.b1, 0, 0);
      b.skinWgt.push(s.w0, 1 - s.w0, 0, 0);
    }
  }

  for (let r = 0; r < rings.length - 1; r++) {
    for (let i = 0; i < sides; i++) {
      const v00 = baseVertex + r * cols + i;
      const v01 = v00 + 1;
      const v10 = v00 + cols;
      const v11 = v10 + 1;
      b.index.push(v00, v01, v10, v01, v11, v10);
    }
  }

  const addCap = (ringIdx: number, flip: boolean) => {
    const s = rings[ringIdx];
    const centerIdx = b.pos.length / 3;
    b.pos.push(s.x, s.y, s.z);
    b.uv.push((uMin + uMax) * 0.5, s.v);
    b.skinIdx.push(s.b0, s.b1, 0, 0);
    b.skinWgt.push(s.w0, 1 - s.w0, 0, 0);
    const ringBase = baseVertex + ringIdx * cols;
    for (let i = 0; i < sides; i++) {
      const a = ringBase + i;
      const c = ringBase + i + 1;
      if (flip) b.index.push(centerIdx, c, a);
      else b.index.push(centerIdx, a, c);
    }
  };

  if (capBottom) addCap(0, true);
  if (capTop) addCap(rings.length - 1, false);
}

/** Appends a sculpted head mesh deformed per FaceShape and NoseKind, mapped to the top-left face atlas quadrant. */
function addSculptedHead(
  b: MeshBuilder,
  shape: FaceShape,
  nose: NoseKind,
  headCenterY: number,
  headScale: number,
) {
  const presets: Record<FaceShape, { w: number; h: number; d: number; jaw: number; cheek: number; chin: number }> = {
    oval: { w: 0.94, h: 1.15, d: 1.0, jaw: 0.87, cheek: 1.03, chin: 0.82 },
    round: { w: 1.06, h: 1.08, d: 1.04, jaw: 0.97, cheek: 1.08, chin: 0.93 },
    square: { w: 1.01, h: 1.12, d: 1.0, jaw: 1.07, cheek: 1.02, chin: 0.98 },
    long: { w: 0.88, h: 1.23, d: 0.98, jaw: 0.86, cheek: 0.98, chin: 0.84 },
    angular: { w: 0.95, h: 1.15, d: 1.02, jaw: 0.94, cheek: 1.08, chin: 0.78 },
    heart: { w: 0.98, h: 1.12, d: 0.98, jaw: 0.82, cheek: 1.09, chin: 0.75 },
  };
  const noseProj: Record<NoseKind, { z: number; w: number; y: number }> = {
    straight: { z: 0.017, w: 0.016, y: -0.008 },
    broad: { z: 0.015, w: 0.024, y: -0.012 },
    button: { z: 0.013, w: 0.018, y: -0.006 },
    aquiline: { z: 0.021, w: 0.015, y: -0.004 },
    long: { z: 0.019, w: 0.016, y: -0.014 },
  };
  const f = presets[shape];
  const n = noseProj[nose];

  const latSegs = 16;
  const lonSegs = 22;
  const radius = 0.106 * headScale;
  const baseVertex = b.pos.length / 3;
  const cols = lonSegs + 1;

  for (let iy = 0; iy <= latSegs; iy++) {
    const vFrac = iy / latSegs; // 0 = crown (+Y), 1 = chin/neck (-Y)
    const phi = vFrac * Math.PI;
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);

    for (let ix = 0; ix <= lonSegs; ix++) {
      const uFrac = ix / lonSegs; // 0.5 = straight front (+Z)
      const theta = (uFrac - 0.5) * Math.PI * 2;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);

      let x = sinPhi * sinT * radius * f.w;
      let y = cosPhi * radius * f.h;
      let z = sinPhi * cosT * radius * f.d;

      const ny = cosPhi; // +1 crown, -1 chin
      if (ny < 0) {
        const low = -ny;
        x *= 1 - (1 - f.jaw) * low * 0.72;
        if (z > 0) z *= 1 + (f.chin - 0.88) * low * 0.35;
        if (low > 0.65) {
          const chinT = (low - 0.65) / 0.35;
          x *= 1 - (1 - f.chin) * chinT * 0.52;
        }
      } else if (ny < 0.35 && z > 0) {
        x *= 1 + (f.cheek - 1) * (1 - Math.abs(ny - 0.12) / 0.35);
      }

      // Subtle sculpted 3D nose ridge integrated directly into the face mesh (no floating cone!)
      if (cosT > 0.72) {
        const dx = x / n.w;
        const dy = (y - n.y * headScale) / (0.026 * headScale);
        const noseBump = Math.exp(-(dx * dx * 1.1 + dy * dy * 1.2));
        z += n.z * headScale * noseBump;
      }

      // Subtle brow ridge & back-of-cranium fullness
      if (ny > 0.18 && ny < 0.42 && cosT > 0.55) z += 0.005 * headScale;
      if (ny > 0.05 && z < 0) z *= 1.07;

      // Blend bottom of head slightly into torso/neck bone so nodding stays seamless
      const wHead = ny < -0.78 ? 0.75 : 1.0;

      b.pos.push(x, headCenterY + y, z);
      // Map to top-left quadrant of 512x512 atlas: u in [0.004, 0.496], v in [0.504, 0.996]
      b.uv.push(0.004 + uFrac * 0.492, 0.996 - vFrac * 0.492);
      b.skinIdx.push(BONE.head, BONE.torso, 0, 0);
      b.skinWgt.push(wHead, 1 - wHead, 0, 0);
    }
  }

  for (let iy = 0; iy < latSegs; iy++) {
    for (let ix = 0; ix < lonSegs; ix++) {
      const v00 = baseVertex + iy * cols + ix;
      const v01 = v00 + 1;
      const v10 = v00 + cols;
      const v11 = v10 + 1;
      b.index.push(v00, v10, v01, v01, v10, v11);
    }
  }
}

export interface BuiltSkinnedWorker {
  mesh: THREE.SkinnedMesh;
  skirtMesh: THREE.SkinnedMesh | null;
  bones: THREE.Bone[];
  skeleton: THREE.Skeleton;
  material: THREE.MeshLambertMaterial;
}

/**
 * Constructs a single seamless, smooth-shaded SkinnedMesh human figure + optional draped saree skirt
 * bound to a 13-bone Skeleton.
 */
export function buildSkinnedWorker(
  o: Outfit,
  p: PhysiqueSpec,
  atlas: THREE.Texture | null,
  fallbackColor: number,
  longSleeves: boolean,
): BuiltSkinnedWorker {
  const woman = !!o.skirt;
  const shX = 0.195 * p.shoulders;
  const hipX = 0.098 * p.hips;

  // 1. Build 13-bone Skeleton
  const bones: THREE.Bone[] = Array.from({ length: 13 }, () => new THREE.Bone());
  bones[BONE.hips].position.set(0, HIP_Y, 0);
  bones[BONE.torso].position.set(0, 0, 0);
  bones[BONE.head].position.set(0, NECK_Y, 0);

  bones[BONE.shoulderL].position.set(shX, SHOULDER_Y, 0);
  bones[BONE.elbowL].position.set(0, -UPPER_ARM_LEN, 0);
  bones[BONE.handL].position.set(0, -FOREARM_LEN, 0);

  bones[BONE.shoulderR].position.set(-shX, SHOULDER_Y, 0);
  bones[BONE.elbowR].position.set(0, -UPPER_ARM_LEN, 0);
  bones[BONE.handR].position.set(0, -FOREARM_LEN, 0);

  bones[BONE.hipL].position.set(hipX, 0, 0);
  bones[BONE.kneeL].position.set(0, -THIGH_LEN, 0);
  bones[BONE.hipR].position.set(-hipX, 0, 0);
  bones[BONE.kneeR].position.set(0, -THIGH_LEN, 0);

  bones[BONE.hips].add(bones[BONE.torso], bones[BONE.hipL], bones[BONE.hipR]);
  bones[BONE.torso].add(bones[BONE.head], bones[BONE.shoulderL], bones[BONE.shoulderR]);
  bones[BONE.shoulderL].add(bones[BONE.elbowL]);
  bones[BONE.elbowL].add(bones[BONE.handL]);
  bones[BONE.shoulderR].add(bones[BONE.elbowR]);
  bones[BONE.elbowR].add(bones[BONE.handR]);
  bones[BONE.hipL].add(bones[BONE.kneeL]);
  bones[BONE.hipR].add(bones[BONE.kneeR]);

  const b = newBuilder();

  // 2. Continuous sculpted Torso + Trapezius + Neck (with natural S-curve z-posture)
  const zD = 0.68 * p.depth;
  const bust = woman ? 0.024 * p.chest : 0;
  const torsoRings: RingSlice[] = [
    { x: 0, y: HIP_Y - 0.08, z: 0.005, rx: 0.145 * p.hips, rz: 0.13 * p.hips * zD, v: 0.51, b0: BONE.hips, b1: BONE.torso, w0: 1.0 },
    { x: 0, y: HIP_Y + 0.02, z: 0.01, rx: 0.175 * p.hips, rz: 0.165 * p.hips * zD, v: 0.53, b0: BONE.hips, b1: BONE.torso, w0: 0.72 },
    { x: 0, y: HIP_Y + 0.10, z: 0.002, rx: 0.155 * p.waist, rz: 0.145 * p.waist * zD, v: 0.59, b0: BONE.torso, b1: BONE.hips, w0: 0.65, fwdBias: p.belly * 0.75 },
    { x: 0, y: HIP_Y + 0.19, z: -0.008, rx: 0.148 * p.waist, rz: 0.142 * p.waist * zD, v: 0.67, b0: BONE.torso, b1: BONE.hips, w0: 0.92, fwdBias: p.belly },
    { x: 0, y: HIP_Y + 0.30, z: -0.004, rx: 0.168 * p.chest, rz: 0.162 * p.chest * zD, v: 0.76, b0: BONE.torso, b1: BONE.hips, w0: 1.0, fwdBias: p.belly * 0.35 + bust * 0.4 },
    { x: 0, y: HIP_Y + 0.41, z: 0.004, rx: 0.186 * p.chest, rz: 0.168 * p.chest * zD, v: 0.86, b0: BONE.torso, b1: BONE.hips, w0: 1.0, fwdBias: bust },
    { x: 0, y: HIP_Y + 0.50, z: 0.0, rx: 0.196 * p.shoulders, rz: 0.142 * p.chest * zD, v: 0.93, b0: BONE.torso, b1: BONE.hips, w0: 1.0 },
    { x: 0, y: HIP_Y + 0.56, z: 0.004, rx: 0.125 * p.shoulders, rz: 0.095 * p.depth, v: 0.97, b0: BONE.torso, b1: BONE.head, w0: 0.92 },
    { x: 0, y: HIP_Y + 0.595, z: 0.008, rx: 0.062 * p.neck, rz: 0.06 * p.neck, v: 0.99, b0: BONE.torso, b1: BONE.head, w0: 0.75 },
  ];
  addSkinnedTube(b, torsoRings, 0.51, 0.99, 18, true, true);

  // Seamless neck tube (mapped to Bare Skin bottom-right quadrant)
  const neckRings: RingSlice[] = [
    { x: 0, y: HIP_Y + 0.57, z: 0.006, rx: 0.06 * p.neck, rz: 0.058 * p.neck, v: 0.05, b0: BONE.torso, b1: BONE.head, w0: 0.7 },
    { x: 0, y: HIP_Y + 0.63, z: 0.008, rx: 0.051 * p.neck, rz: 0.051 * p.neck, v: 0.25, b0: BONE.head, b1: BONE.torso, w0: 0.65 },
    { x: 0, y: HIP_Y + 0.70, z: 0.006, rx: 0.055 * p.neck, rz: 0.056 * p.neck, v: 0.45, b0: BONE.head, b1: BONE.torso, w0: 0.95 },
  ];
  addSkinnedTube(b, neckRings, 0.55, 0.95, 12, false, false);

  // 3. Sculpted Head (mapped to top-left painted face quadrant)
  const headCenterY = HIP_Y + NECK_Y + 0.165 * p.headScale;
  addSculptedHead(b, o.faceShape, o.nose, headCenterY, p.headScale);

  // 4. Seamless Skinned Arms (left & right): shoulder cap -> bicep -> elbow -> forearm -> wrist -> hand
  const addArm = (side: 1 | -1, shBone: number, elBone: number, hdBone: number) => {
    const ax = side * shX;
    const sy = HIP_Y + SHOULDER_Y;
    const ey = sy - UPPER_ARM_LEN;
    const wy = ey - FOREARM_LEN;

    // Sleeved portion (upper arm, or full arm for longSleeves)
    const sleeveRings: RingSlice[] = longSleeves
      ? [
          { x: ax, y: wy + 0.01, z: 0, rx: 0.036 * p.arm, rz: 0.036 * p.arm, v: 0.54, b0: elBone, b1: hdBone, w0: 0.9 },
          { x: ax, y: ey - 0.12, z: 0.004, rx: 0.044 * p.arm, rz: 0.044 * p.arm, v: 0.64, b0: elBone, b1: shBone, w0: 0.95 },
          { x: ax, y: ey, z: 0, rx: 0.049 * p.arm, rz: 0.049 * p.arm, v: 0.74, b0: shBone, b1: elBone, w0: 0.52 },
          { x: ax, y: sy - 0.13, z: 0, rx: 0.055 * p.arm, rz: 0.056 * p.arm, v: 0.84, b0: shBone, b1: BONE.torso, w0: 0.92 },
          { x: ax - side * 0.015, y: sy + 0.005, z: 0, rx: 0.062 * p.arm, rz: 0.06 * p.arm, v: 0.92, b0: shBone, b1: BONE.torso, w0: 0.55 },
          { x: ax - side * 0.045, y: sy + 0.035, z: 0, rx: 0.042 * p.arm, rz: 0.042 * p.arm, v: 0.96, b0: BONE.torso, b1: shBone, w0: 0.85 },
        ]
      : [
          { x: ax, y: sy - 0.15, z: 0, rx: 0.056 * p.arm, rz: 0.056 * p.arm, v: 0.76, b0: shBone, b1: elBone, w0: 0.96 },
          { x: ax, y: sy - 0.07, z: 0, rx: 0.058 * p.arm, rz: 0.058 * p.arm, v: 0.85, b0: shBone, b1: BONE.torso, w0: 0.88 },
          { x: ax - side * 0.015, y: sy + 0.005, z: 0, rx: 0.062 * p.arm, rz: 0.06 * p.arm, v: 0.92, b0: shBone, b1: BONE.torso, w0: 0.55 },
          { x: ax - side * 0.045, y: sy + 0.035, z: 0, rx: 0.042 * p.arm, rz: 0.042 * p.arm, v: 0.96, b0: BONE.torso, b1: shBone, w0: 0.85 },
        ];
    addSkinnedTube(b, sleeveRings, 0.54, 0.66, 12, true, true);

    // Bare arm + sculpted hand (bottom-right Bare Skin quadrant)
    const bareRings: RingSlice[] = [
      { x: ax, y: wy - 0.068, z: 0.008, rx: 0.022, rz: 0.015, v: 0.06, b0: hdBone, b1: elBone, w0: 1.0 },
      { x: ax, y: wy - 0.032, z: 0.006, rx: 0.032, rz: 0.022, v: 0.14, b0: hdBone, b1: elBone, w0: 1.0 },
      { x: ax, y: wy + 0.005, z: 0, rx: 0.029 * p.arm, rz: 0.027 * p.arm, v: 0.22, b0: elBone, b1: hdBone, w0: 0.7 },
      ...(longSleeves
        ? []
        : [
            { x: ax, y: ey - 0.13, z: 0.004, rx: 0.04 * p.arm, rz: 0.039 * p.arm, v: 0.3, b0: elBone, b1: shBone, w0: 0.95 },
            { x: ax, y: ey, z: 0, rx: 0.044 * p.arm, rz: 0.044 * p.arm, v: 0.36, b0: shBone, b1: elBone, w0: 0.5 },
            { x: ax, y: sy - 0.14, z: 0, rx: 0.048 * p.arm, rz: 0.048 * p.arm, v: 0.44, b0: shBone, b1: elBone, w0: 1.0 },
          ]),
    ];
    addSkinnedTube(b, bareRings, 0.55, 0.95, 10, true, true);
  };
  addArm(1, BONE.shoulderL, BONE.elbowL, BONE.handL);
  addArm(-1, BONE.shoulderR, BONE.elbowR, BONE.handR);

  // 5. Seamless Skinned Legs + Sculpted Footwear (bottom-left Lower Clothing quadrant)
  const addLeg = (side: 1 | -1, hipBone: number, kneeBone: number) => {
    const lx = side * hipX;
    const ky = HIP_Y - THIGH_LEN;
    const ay = ky - 0.37;
    const legRings: RingSlice[] = [
      { x: lx, y: 0.0, z: 0.04, rx: 0.052, rz: 0.088, v: 0.02, b0: kneeBone, b1: hipBone, w0: 1.0, fwdBias: 0.035 },
      { x: lx, y: 0.045, z: 0.028, rx: 0.048, rz: 0.072, v: 0.04, b0: kneeBone, b1: hipBone, w0: 1.0, fwdBias: 0.025 },
      { x: lx, y: ay, z: 0.0, rx: 0.044 * p.leg, rz: 0.045 * p.leg, v: 0.08, b0: kneeBone, b1: hipBone, w0: 1.0 },
      { x: lx, y: ky - 0.16, z: -0.008, rx: 0.066 * p.leg, rz: 0.068 * p.leg, v: 0.22, b0: kneeBone, b1: hipBone, w0: 0.95 },
      { x: lx, y: ky, z: 0.004, rx: 0.065 * p.leg, rz: 0.067 * p.leg, v: 0.32, b0: hipBone, b1: kneeBone, w0: 0.5 },
      { x: lx, y: HIP_Y - 0.20, z: 0.006, rx: 0.088 * p.leg, rz: 0.092 * p.leg, v: 0.42, b0: hipBone, b1: BONE.hips, w0: 0.92 },
      { x: lx, y: HIP_Y - 0.02, z: 0.0, rx: 0.094 * p.leg, rz: 0.098 * p.leg, v: 0.48, b0: hipBone, b1: BONE.hips, w0: 0.55 },
      { x: lx * 0.72, y: HIP_Y + 0.04, z: 0, rx: 0.078 * p.leg, rz: 0.082 * p.leg, v: 0.49, b0: BONE.hips, b1: hipBone, w0: 0.85 },
    ];
    addSkinnedTube(b, legRings, 0.04, 0.46, 12, true, true);
  };
  addLeg(1, BONE.hipL, BONE.kneeL);
  addLeg(-1, BONE.hipR, BONE.kneeR);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(b.skinIdx, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(b.skinWgt, 4));
  geo.setIndex(b.index);
  geo.computeVertexNormals();

  const material = new THREE.MeshLambertMaterial({
    color: atlas ? 0xffffff : fallbackColor,
    map: atlas,
    emissiveMap: atlas,
    flatShading: false,
  });

  const skeleton = new THREE.Skeleton(bones);
  const mesh = new THREE.SkinnedMesh(geo, material);
  mesh.add(bones[BONE.hips]);
  mesh.bind(skeleton);
  mesh.frustumCulled = false;

  // 6. Optional pleated saree skirt (mapped to bottom-left Lower Clothing quadrant with ornate zari border)
  let skirtMesh: THREE.SkinnedMesh | null = null;
  if (woman) {
    const sb = newBuilder();
    const skirtRings: RingSlice[] = [
      { x: 0, y: 0.05, z: 0, rx: 0.268 * p.hips, rz: 0.222 * p.hips * p.depth, v: 0.02, b0: BONE.hips, b1: BONE.hips, w0: 1.0, pleat: 0.028 },
      { x: 0, y: 0.28, z: 0, rx: 0.242 * p.hips, rz: 0.205 * p.hips * p.depth, v: 0.16, b0: BONE.hips, b1: BONE.hips, w0: 1.0, pleat: 0.024 },
      { x: 0, y: 0.56, z: 0, rx: 0.214 * p.hips, rz: 0.184 * p.hips * p.depth, v: 0.34, b0: BONE.hips, b1: BONE.hips, w0: 1.0, pleat: 0.016 },
      { x: 0, y: HIP_Y + 0.02, z: 0.008, rx: 0.182 * p.hips, rz: 0.155 * p.hips * p.depth, v: 0.48, b0: BONE.hips, b1: BONE.torso, w0: 0.85 },
    ];
    addSkinnedTube(sb, skirtRings, 0.02, 0.48, 22, false, false);
    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.Float32BufferAttribute(sb.pos, 3));
    sGeo.setAttribute('uv', new THREE.Float32BufferAttribute(sb.uv, 2));
    sGeo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(sb.skinIdx, 4));
    sGeo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sb.skinWgt, 4));
    sGeo.setIndex(sb.index);
    sGeo.computeVertexNormals();
    const skirtMat = new THREE.MeshLambertMaterial({
      color: atlas ? 0xffffff : o.bottom,
      map: atlas,
      emissiveMap: atlas,
      side: THREE.DoubleSide,
      flatShading: false,
    });
    skirtMesh = new THREE.SkinnedMesh(sGeo, skirtMat);
    skirtMesh.bind(skeleton);
    skirtMesh.frustumCulled = false;
  }

  return { mesh, skirtMesh, bones, skeleton, material };
}
