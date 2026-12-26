import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { boneNamed, ClipRig, hasClips, RUN_FULL } from '../src/town/clipRig';
import type { Activity, Pose } from '../src/town/figure3d';
import { GlbFigure } from '../src/town/glbFigure';

const still: Pose = {
  spine: [0, 0, 0],
  neck: [0, 0, 0],
  armL: [0, 0, 0],
  armR: [0, 0, 0],
  legL: 0,
  legR: 0,
  kneeL: 0,
  kneeR: 0,
  drop: 0,
};
const standing: Activity = { t: 0, walk: 0, stride: 0, mood: null, look: null };

/** A skeleton named the way Mixamo names it (as the loader writes it, without the colon), in a T pose, facing +z. */
function skeleton(prefix = 'mixamorig', feet = true) {
  const bones: Record<string, THREE.Bone> = {};
  const bone = (name: string, parent: THREE.Object3D | null, at: [number, number, number]) => {
    const b = new THREE.Bone();
    b.name = `${prefix}${name}`;
    b.position.set(...at);
    parent?.add(b);
    bones[name] = b;
    return b;
  };
  const hips = bone('Hips', null, [0, 0.9, 0]);
  const spine = bone('Spine', hips, [0, 0.1, 0]);
  const spine1 = bone('Spine1', spine, [0, 0.15, 0]);
  const neck = bone('Neck', spine1, [0, 0.3, 0]);
  bone('Head', neck, [0, 0.1, 0]);
  for (const [side, x] of [
    ['Left', 1],
    ['Right', -1],
  ] as const) {
    const arm = bone(`${side}Arm`, spine1, [0.15 * x, 0.25, 0]);
    const fore = bone(`${side}ForeArm`, arm, [0.28 * x, 0, 0]);
    bone(`${side}Hand`, fore, [0.25 * x, 0, 0]);
    const up = bone(`${side}UpLeg`, hips, [0.1 * x, -0.05, 0]);
    const leg = bone(`${side}Leg`, up, [0, -0.42, 0]);
    if (feet) bone(`${side}Foot`, leg, [0, -0.4, 0]);
  }
  const model = new THREE.Group();
  model.add(hips);
  return { model, bones };
}

/** A walk on the spot: the legs swing in turn, and the foot in front is the one lower down, so it slides back on the ground. */
function stepping(name: string, duration: number, swing: number, prefix = 'mixamorig'): THREE.AnimationClip {
  const times = Array.from({ length: 21 }, (_, i) => (i / 20) * duration);
  const leg = (sign: number) =>
    times.flatMap((t) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -sign * swing * Math.cos((t / duration) * Math.PI * 2)).toArray());
  const lift = (sign: number) => times.flatMap((t) => [sign * 0.1, -0.05 + Math.max(0, -sign * Math.sin((t / duration) * Math.PI * 2)) * 0.05, 0]);
  return new THREE.AnimationClip(name, duration, [
    new THREE.QuaternionKeyframeTrack(`${prefix}LeftUpLeg.quaternion`, times, leg(1)),
    new THREE.QuaternionKeyframeTrack(`${prefix}RightUpLeg.quaternion`, times, leg(-1)),
    new THREE.VectorKeyframeTrack(`${prefix}LeftUpLeg.position`, times, lift(1)),
    new THREE.VectorKeyframeTrack(`${prefix}RightUpLeg.position`, times, lift(-1)),
    new THREE.VectorKeyframeTrack(`${prefix}Hips.position`, [0, duration], [0, 0.88, 0, 0, 0.88, 0]),
    // tracks the game does not play: a bone the model lacks, and a scale
    new THREE.VectorKeyframeTrack(`${prefix}Tail.position`, [0, duration], [0, 0, 0, 0, 0, 0]),
    new THREE.VectorKeyframeTrack(`${prefix}Hips.scale`, [0, duration], [1, 1, 1, 1, 1, 1]),
  ]);
}

const clips = () => [stepping('Walking', 1, 0.35), stepping('Running', 0.6, 0.7)];

const world = (b: THREE.Object3D) => b.getWorldPosition(new THREE.Vector3());

describe('a model with its own moves', () => {
  it('finds bones by their plain names, whatever the prefix', () => {
    const { model, bones } = skeleton();
    expect(boneNamed(model, 'Head')).toBe(bones.Head);
    expect(boneNamed(model, 'Tail')).toBeNull();
    const other = skeleton('Armature_').model;
    expect(boneNamed(other, 'LeftArm')?.name).toBe('Armature_LeftArm');
    const colon = skeleton('mixamorig:').model;
    expect(boneNamed(colon, 'Spine1')?.name).toBe('mixamorig:Spine1');
  });

  it('plays the clips only for a skinned model that has a walk', () => {
    const skinned = new THREE.SkinnedMesh();
    expect(hasClips(skinned, clips())).toBe(true);
    expect(hasClips(skinned, [stepping('Running', 1, 0.5)])).toBe(false);
    expect(hasClips(skinned, undefined)).toBe(false);
    expect(hasClips(new THREE.Mesh(), clips())).toBe(false);
  });

  it('needs every body part the game moves', () => {
    const { model, bones } = skeleton();
    bones.Neck.name = 'mixamorigCollar';
    expect(() => new ClipRig(model, clips())).toThrow('no Neck bone');
  });

  it('brings the arms down from the T pose to hang at the sides, a little out from the body', () => {
    const { model, bones } = skeleton();
    new ClipRig(model, clips());
    model.updateMatrixWorld(true);
    for (const [side, x] of [
      ['Left', 1],
      ['Right', -1],
    ] as const) {
      const arm = world(bones[`${side}Arm`]);
      const hand = world(bones[`${side}Hand`]);
      expect(hand.y).toBeLessThan(arm.y - 0.45);
      expect((hand.x - arm.x) * x).toBeGreaterThan(0.03);
    }
  });

  it('measures how far one loop of each clip walks, from the foot on the ground', () => {
    const { model } = skeleton();
    const rig = new ClipRig(model, clips());
    expect(rig.pace.walk).toBeGreaterThan(0.3);
    expect(rig.pace.run).toBeGreaterThan(0.3);
    // a clip whose feet never move, or a model with no feet, gets an ordinary step
    expect(new ClipRig(skeleton().model, [stepping('Walking', 1, 0)]).pace.walk).toBe(1.4);
    const noFeet = new ClipRig(skeleton('mixamorig', false).model, clips());
    expect(noFeet.pace).toEqual({ walk: 1.4, run: 1.4 });
  });

  it('stands at rest, walks in step with the ground, and runs when fast', () => {
    const { model, bones } = skeleton();
    const rig = new ClipRig(model, clips());
    const rest = bones.LeftUpLeg.quaternion.clone();
    rig.update(0.05, standing, still);
    expect(bones.LeftUpLeg.quaternion.angleTo(rest)).toBeCloseTo(0);

    // walking: the leg's turn repeats every loop of ground covered, wherever it starts (no time passes, so no run)
    const at = (stride: number) => {
      rig.update(0, { ...standing, walk: 1, stride }, still);
      return bones.LeftUpLeg.quaternion.clone();
    };
    const a = at(0.2);
    const b = at(0.2 + rig.pace.walk);
    expect(a.angleTo(b)).toBeCloseTo(0, 2);
    expect(a.angleTo(at(0.2 + rig.pace.walk / 2))).toBeGreaterThan(0.2);

    // going fast for a while hands over to the run, so the legs swing further
    let stride = 0;
    let widest = 0;
    for (let i = 0; i < 80; i++) {
      stride += RUN_FULL * 1.2 * 0.05;
      rig.update(0.05, { ...standing, walk: 1, stride }, still);
      widest = Math.max(widest, bones.LeftUpLeg.quaternion.angleTo(rest));
    }
    expect(widest).toBeGreaterThan(0.5);
  });

  it("puts the game's look and lean on top of the clips", () => {
    const { model, bones } = skeleton();
    const rig = new ClipRig(model, [stepping('Walking', 1, 0.35)]);
    expect(rig.pace.run).toBe(0);
    rig.update(0.05, standing, still);
    const ahead = new THREE.Vector3(0, 0, 1).applyQuaternion(bones.Head.getWorldQuaternion(new THREE.Quaternion()));
    rig.update(0.05, standing, {
      ...still,
      neck: [0, 0.8, 0],
      spine: [0.1, 0, 0],
    });
    model.updateMatrixWorld(true);
    const turned = new THREE.Vector3(0, 0, 1).applyQuaternion(bones.Head.getWorldQuaternion(new THREE.Quaternion()));
    // y turns the head toward the person's left (+x when facing +z)
    expect(turned.x).toBeGreaterThan(ahead.x + 0.3);
    // and nothing builds up from one moment to the next
    for (let i = 0; i < 5; i++) rig.update(0.05, standing, still);
    model.updateMatrixWorld(true);
    expect(new THREE.Vector3(0, 0, 1).applyQuaternion(bones.Head.getWorldQuaternion(new THREE.Quaternion())).x).toBeCloseTo(ahead.x);
    // with no run, going fast still walks
    rig.update(0.05, { ...standing, walk: 1, stride: 20 }, still);
  });
});

describe('a finished model that brings its own skeleton', () => {
  function rigged() {
    const { model, bones } = skeleton();
    const geo = new THREE.BoxGeometry(0.5, 1.65, 0.3, 6, 30, 3);
    geo.translate(0, 0.825, 0.1);
    const n = geo.getAttribute('position').count;
    const order = ['Hips', 'Spine', 'Spine1', 'Neck', 'Head'].map((k) => bones[k]);
    const index: number[] = [];
    const weight: number[] = [];
    for (let i = 0; i < n; i++) {
      const y = geo.getAttribute('position').getY(i);
      index.push(y > 1.5 ? 4 : y > 1.4 ? 3 : 0, 0, 0, 0);
      weight.push(1, 0, 0, 0);
    }
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(index, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weight, 4));
    const mesh = new THREE.SkinnedMesh(geo, new THREE.MeshStandardMaterial());
    model.add(mesh);
    model.updateMatrixWorld(true);
    mesh.bind(new THREE.Skeleton(order));
    return { mesh, bones };
  }
  const opts = {
    height: 1.74,
    skirt: false,
    face: { x0: -0.08, x1: 0.08, y0: 1.475, y1: 1.69 },
  };

  it('keeps the skeleton, scales the person to height, and plays the clips', () => {
    const { mesh, bones } = rigged();
    const fig = new GlbFigure(mesh, { ...opts, clips: clips() });
    fig.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(fig.root);
    expect(box.max.y - box.min.y).toBeCloseTo(1.74, 1);
    expect(fig.bones.head).toBe(bones.Head);
    // the whole face is on the head bone, so it turns as one
    const skinned = fig.root.getObjectByProperty('isSkinnedMesh', true) as THREE.SkinnedMesh;
    const head = skinned.skeleton.bones.indexOf(bones.Head);
    const pos = skinned.geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i++) if (pos.getY(i) > 1.48) expect(skinned.geometry.getAttribute('skinIndex').getX(i)).toBe(head);
    expect(skinned.geometry.morphAttributes.position).toHaveLength(10);
    fig.setExpression('angry');
    fig.update(0.1, { ...standing, walk: 1, stride: 0.4, mood: 'angry' });
    expect(fig.influences.browDown).toBeGreaterThan(0);
    expect(fig.pose).not.toBeNull();
    fig.dispose();
  });

  it("can keep the tool's own skin on the face", () => {
    const { mesh } = rigged();
    const fig = new GlbFigure(mesh, {
      ...opts,
      clips: clips(),
      rigidHead: false,
    });
    const skinned = fig.root.getObjectByProperty('isSkinnedMesh', true) as THREE.SkinnedMesh;
    const index = skinned.geometry.getAttribute('skinIndex');
    expect(Array.from({ length: index.count }, (_, i) => index.getX(i))).toContain(3);
  });
});
