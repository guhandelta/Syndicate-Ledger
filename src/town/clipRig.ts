import * as THREE from 'three';
import type { Activity, Pose } from './figure3d';

/**
 * Plays the moves a finished 3D model brings with it (a Mixamo-style skeleton with a walk and a run), in place of the
 * moves the game makes up for models that come without a skeleton.
 *
 * - Standing: the model's own rest pose, with the arms brought down to hang at the sides (tools rig in a T or A pose).
 * - Walking and running: the model's walk and run clips, kept in step with the ground: each clip's time comes from
 *   the metres walked, so the planted foot never slides, whatever the pace. The run takes over above jogging pace.
 * - Over all of it: the game's own lean, breathing and looking around (the spine, neck and head of the game's pose),
 *   so a model with clips still turns its head to whoever it talks to and shows its mood in how it stands.
 */

/**
 * The game's body parts, found on the model's skeleton by name. Any prefix is ignored: "mixamorig:Hips" loads as
 * "mixamorigHips" (the loader drops the colon), and other tools write "Armature_Hips".
 */
const NAMES = {
  hips: 'Hips',
  spine: 'Spine1',
  neck: 'Neck',
  head: 'Head',
  armL: 'LeftArm',
  foreL: 'LeftForeArm',
  armR: 'RightArm',
  foreR: 'RightForeArm',
  legL: 'LeftUpLeg',
  shinL: 'LeftLeg',
  legR: 'RightUpLeg',
  shinR: 'RightLeg',
} as const;
export type ClipBone = keyof typeof NAMES;

/** Metres a second at which the run starts to take over from the walk, and has fully taken over. */
export const RUN_FROM = 2.2;
export const RUN_FULL = 3.2;

/** Where the arms hang at rest: down, a little out from the body and a touch forward (x is outward, z forward). */
const HANG = new THREE.Vector3(0.17, -1, 0.04).normalize();

const plain = (name: string) => name.replace(/^.*[:_]/, '').replace(/^mixamorig\d*/, '');

/** Finds a bone by its plain name, wherever it is in the model. */
export function boneNamed(root: THREE.Object3D, name: string): THREE.Bone | null {
  let found: THREE.Bone | null = null;
  root.traverse((o) => {
    if (!found && (o as THREE.Bone).isBone && plain(o.name) === name) found = o as THREE.Bone;
  });
  return found;
}

/** True when a loaded model has its own skeleton and a walk to play. */
export function hasClips(source: THREE.Object3D, clips: THREE.AnimationClip[] | undefined): boolean {
  return Boolean((source as THREE.SkinnedMesh).isSkinnedMesh && clips?.some((c) => /walk/i.test(c.name)));
}

/** The rotation, in the bone's own frame, that turns the bone in the model's frame by q. */
function inFrame(q: THREE.Quaternion, frame: THREE.Quaternion): THREE.Quaternion {
  return frame.clone().invert().multiply(q).multiply(frame);
}

/** One clip, read straight from its tracks: where each bone it moves is, and how it is turned, at any time. */
class Moves {
  private readonly tracks: {
    bone: THREE.Object3D;
    quaternion: boolean;
    read: THREE.Interpolant;
  }[] = [];
  readonly duration: number;

  constructor(model: THREE.Object3D, clip: THREE.AnimationClip) {
    this.duration = clip.duration;
    for (const track of clip.tracks) {
      const { nodeName, propertyName } = THREE.PropertyBinding.parseTrackName(track.name);
      const bone = model.getObjectByName(nodeName);
      if (!bone || (propertyName !== 'quaternion' && propertyName !== 'position')) continue;
      this.tracks.push({
        bone,
        quaternion: propertyName === 'quaternion',
        read: (track as unknown as { createInterpolant(): THREE.Interpolant }).createInterpolant(),
      });
    }
  }

  /** Every bone the clip moves, with its place and turn at time t. */
  *at(t: number): Generator<[THREE.Object3D, boolean, ArrayLike<number>]> {
    for (const { bone, quaternion, read } of this.tracks) yield [bone, quaternion, read.evaluate(t)];
  }
}

/** A bone's place and turn, to blend. */
interface Hold {
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
}

export class ClipRig {
  readonly bones = {} as Record<ClipBone, THREE.Bone>;
  /** Metres covered by one loop of each clip, measured from the planted foot. */
  readonly pace: { walk: number; run: number };
  private readonly walk: Moves;
  private readonly run: Moves | null;
  /** Every moved bone's rest (arms down), and two spares to blend the walk and the run into. */
  private readonly rest = new Map<THREE.Object3D, Hold>();
  private readonly walked = new Map<THREE.Object3D, Hold>();
  /** Each spine, neck and head bone's rest rotation in the model's frame, to turn it the way the game's pose means. */
  private readonly frames = new Map<THREE.Bone, THREE.Quaternion>();
  private lastStride: number | null = null;
  private speed = 0;
  private running = 0;

  /**
   * @param model the model's skeleton root (the object holding its bones), at its rest pose
   * @param clips the model's clips: one named like "walk" is needed, one named like "run" is used when there
   */
  constructor(
    private readonly model: THREE.Object3D,
    clips: THREE.AnimationClip[],
  ) {
    for (const [key, name] of Object.entries(NAMES) as [ClipBone, string][]) {
      const bone = boneNamed(model, name);
      if (!bone) throw new Error(`the model has no ${name} bone`);
      this.bones[key] = bone;
    }
    model.updateMatrixWorld(true);
    this.hangArms();
    model.updateMatrixWorld(true);
    const into = model.getWorldQuaternion(new THREE.Quaternion()).invert();
    for (const key of ['spine', 'neck', 'head'] as const) {
      const bone = this.bones[key];
      this.frames.set(bone, into.clone().multiply(bone.getWorldQuaternion(new THREE.Quaternion())));
    }
    const walkClip = clips.find((c) => /walk/i.test(c.name))!;
    const runClip = clips.find((c) => /run/i.test(c.name));
    this.walk = new Moves(model, walkClip);
    this.run = runClip ? new Moves(model, runClip) : null;
    // every bone a clip moves, and the ones the game's pose turns (so its turns never build up where no clip resets them)
    const moved = [this.walk, this.run].flatMap((moves) => [...(moves?.at(0) ?? [])].map(([bone]) => bone));
    for (const bone of [...moved, this.bones.spine, this.bones.neck, this.bones.head]) {
      if (this.rest.has(bone)) continue;
      this.rest.set(bone, {
        position: bone.position.clone(),
        quaternion: bone.quaternion.clone(),
      });
      this.walked.set(bone, {
        position: new THREE.Vector3(),
        quaternion: new THREE.Quaternion(),
      });
    }
    this.pace = {
      walk: this.measure(this.walk),
      run: this.run ? this.measure(this.run) : 0,
    };
    this.pose(0, 0, 0);
  }

  /** Brings the arms down from the pose the model was rigged in, so they hang at the sides. */
  private hangArms() {
    const parentQ = new THREE.Quaternion();
    const boneQ = new THREE.Quaternion();
    for (const [arm, fore] of [
      [this.bones.armL, this.bones.foreL],
      [this.bones.armR, this.bones.foreR],
    ] as const) {
      const from = fore.getWorldPosition(new THREE.Vector3()).sub(arm.getWorldPosition(new THREE.Vector3())).normalize();
      const to = HANG.clone();
      if (from.x < 0) to.x = -to.x;
      const turn = new THREE.Quaternion().setFromUnitVectors(from, to);
      arm.parent!.getWorldQuaternion(parentQ);
      arm.getWorldQuaternion(boneQ);
      arm.quaternion.copy(parentQ.clone().invert().multiply(turn).multiply(boneQ));
      arm.updateMatrixWorld(true);
    }
  }

  /**
   * Metres one loop of a clip covers: the clip walks on the spot, so the foot on the ground slides back as fast as the
   * person would walk forward. That speed, times the clip's length, is the ground one loop covers.
   */
  private measure(moves: Moves): number {
    const feet = [boneNamed(this.model, 'LeftFoot'), boneNamed(this.model, 'RightFoot')];
    if (!feet[0] || !feet[1]) return 1.4;
    const steps = 60;
    const dt = moves.duration / steps;
    const at = new THREE.Vector3();
    const into = new THREE.Matrix4().copy(this.model.matrixWorld).invert();
    const sample = (t: number) => {
      for (const [bone, quaternion, v] of moves.at(t)) {
        if (quaternion) bone.quaternion.fromArray(v as number[]);
        else bone.position.fromArray(v as number[]);
      }
      this.model.updateMatrixWorld(true);
      return feet.map((f) => f!.getWorldPosition(at).applyMatrix4(into).toArray());
    };
    const frames = Array.from({ length: steps + 1 }, (_, i) => sample(i * dt));
    // a foot is on the ground when it is within a few centimetres of the lowest any foot goes: in a run both feet
    // are off the ground for part of each step, and those moments say nothing about the pace
    const floor = Math.min(...frames.flatMap((f) => [f[0][1], f[1][1]])) + 0.03;
    let back = 0;
    let n = 0;
    for (let i = 1; i <= steps; i++) {
      for (const foot of [0, 1]) {
        if (frames[i - 1][foot][1] > floor || frames[i][foot][1] > floor) continue;
        back += frames[i - 1][foot][2] - frames[i][foot][2];
        n++;
      }
    }
    const ground = (back / (Math.max(1, n) * dt)) * moves.duration;
    // a clip that hardly moves its feet would make the person shuffle on the spot: an ordinary step instead
    if (ground < 0.1) return 1.4;
    return ground;
  }

  /** Sets every moved bone: the rest pose, blended toward the walk and the run by how far each has taken over. */
  private pose(walkTime: number, runTime: number, walk: number) {
    for (const [bone, hold] of this.rest) {
      const w = this.walked.get(bone)!;
      w.position.copy(hold.position);
      w.quaternion.copy(hold.quaternion);
    }
    if (walk > 0) {
      for (const [bone, quaternion, v] of this.walk.at(walkTime)) {
        const w = this.walked.get(bone)!;
        if (quaternion) w.quaternion.fromArray(v as number[]);
        else w.position.fromArray(v as number[]);
      }
      if (this.run && this.running > 0) {
        const q = new THREE.Quaternion();
        const p = new THREE.Vector3();
        for (const [bone, quaternion, v] of this.run.at(runTime)) {
          const w = this.walked.get(bone)!;
          if (quaternion) w.quaternion.slerp(q.fromArray(v as number[]), this.running);
          else w.position.lerp(p.fromArray(v as number[]), this.running);
        }
      }
    }
    for (const [bone, hold] of this.rest) {
      const w = this.walked.get(bone)!;
      bone.position.copy(hold.position).lerp(w.position, walk);
      bone.quaternion.copy(hold.quaternion).slerp(w.quaternion, walk);
    }
  }

  /** Puts the body in this moment's pose: the clips for the legs and arms, the game's pose for the spine, neck and head. */
  update(dt: number, a: Activity, pose: Pose) {
    if (dt > 0 && this.lastStride !== null) {
      const v = Math.max(0, (a.stride - this.lastStride) / dt);
      this.speed += (v - this.speed) * Math.min(1, dt * 4);
    }
    this.lastStride = a.stride;
    const goal = this.run ? THREE.MathUtils.smoothstep(this.speed, RUN_FROM, RUN_FULL) : 0;
    this.running += (goal - this.running) * Math.min(1, dt * 5);
    // each clip's time comes from the metres walked, so the planted foot keeps its place on the ground
    const loop = (pace: number, moves: Moves) => ((((a.stride / pace) % 1) + 1) % 1) * moves.duration;
    this.pose(loop(this.pace.walk, this.walk), this.run ? loop(this.pace.run, this.run) : 0, a.walk);

    // the game's own pose on top: lean and breathing on the spine (standing only: the clips sway the body as it
    // walks), looking around on the neck and head
    const turn = (bone: THREE.Bone, x: number, y: number, z: number) => {
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
      bone.quaternion.multiply(inFrame(q, this.frames.get(bone)!));
    };
    const still = 1 - a.walk;
    turn(this.bones.spine, pose.spine[0] * still, pose.spine[1] * still, pose.spine[2] * still);
    turn(this.bones.neck, pose.neck[0] * 0.4, pose.neck[1] * 0.5, pose.neck[2] * 0.5);
    turn(this.bones.head, pose.neck[0] * 0.6, pose.neck[1] * 0.5, pose.neck[2] * 0.5);
  }
}
