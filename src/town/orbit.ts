import type { CameraSettings, Town, Vec2 } from './townTypes';
import { forward, type CameraPose, type Pose } from './townLogic';

/**
 * The third-person follow camera: drag the mouse to swing it around the detective, roll the wheel to move it in and out.
 * Pure maths only; TownScene feeds it the mouse and the clock and puts the camera where it says.
 */

/** Where the camera turns about: the detective's chest. */
export const PIVOT_Y = 1.5;
/** How far the camera turns for each pixel the mouse is dragged (radians). */
export const YAW_PER_PX = 0.006;
export const PITCH_PER_PX = 0.004;
/** How low and how high the camera may swing (radians above level). */
export const MIN_PITCH = -0.12;
export const MAX_PITCH = 1.15;
/** How far in and out the wheel goes, as a share of the case's usual distance. */
export const MIN_ZOOM = 0.45;
export const MAX_ZOOM = 1.8;
/** Zoom change for each wheel pixel. */
export const ZOOM_PER_WHEEL = 0.0012;
/** Seconds after the last drag before the camera starts to drift back behind the detective. */
export const SETTLE_AFTER = 0.8;
/** How fast walking forward turns the detective toward the camera's view, and how fast it swings back behind (per second). */
export const STEER_RATE = 7;
export const RETURN_RATE = 2.2;
/** How close the camera stays to a wall it would otherwise go through (metres). */
export const WALL_GAP = 0.3;
/** The lowest the camera goes, so it never dips under the street. */
export const MIN_HEIGHT = 0.35;

export interface Orbit {
  /** Turn of the camera's view away from the detective's facing (radians, -π..π; positive looks to their right). */
  yaw: number;
  /** Angle above level that the camera looks down from (radians). */
  pitch: number;
  /** Share of the case's usual follow distance. */
  zoom: number;
  /** Seconds since the mouse last moved the camera. */
  idle: number;
}

/** What the player is doing with the keys this frame, as far as the camera cares. */
export type Walk = 'forward' | 'back' | 'still';

/** A solid box the camera must stay out of. */
export interface Solid {
  min: [number, number, number];
  max: [number, number, number];
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** The case's usual follow camera, as an angle and a distance about the pivot. */
export function basePitch(c: CameraSettings['behind']): number {
  return Math.atan2(c.height - PIVOT_Y, c.back);
}
export function baseDistance(c: CameraSettings['behind']): number {
  return Math.hypot(c.height - PIVOT_Y, c.back);
}

/** Straight behind the detective, at the case's usual height and distance. */
export function newOrbit(c: CameraSettings['behind']): Orbit {
  return { yaw: 0, pitch: clamp(basePitch(c), MIN_PITCH, MAX_PITCH), zoom: 1, idle: SETTLE_AFTER };
}

/** A mouse drag, like mouse-look in a third-person game: right turns the view right, up tips it to look from lower down. */
export function dragOrbit(o: Orbit, dxPx: number, dyPx: number): Orbit {
  return {
    ...o,
    yaw: wrap(o.yaw + dxPx * YAW_PER_PX),
    pitch: clamp(o.pitch + dyPx * PITCH_PER_PX, MIN_PITCH, MAX_PITCH),
    idle: 0,
  };
}

/** A wheel roll on a zoom share: down (positive) moves out, up moves in, within the limits. */
export function zoomStep(zoom: number, deltaY: number): number {
  return clamp(zoom * Math.exp(deltaY * ZOOM_PER_WHEEL), MIN_ZOOM, MAX_ZOOM);
}

/** A wheel roll on the follow camera. */
export function zoomOrbit(o: Orbit, deltaY: number): Orbit {
  return { ...o, zoom: zoomStep(o.zoom, deltaY) };
}

/**
 * One frame of the camera following on its own. Walking forward turns the detective toward where the camera looks
 * (so W walks into the screen) while the camera holds still; walking back, once the mouse has rested, swings the camera
 * back behind them. Standing still leaves it where the player put it. `turn` is how far to turn the detective.
 */
export function settleOrbit(o: Orbit, c: CameraSettings['behind'], dt: number, walk: Walk): { orbit: Orbit; turn: number } {
  const idle = o.idle + dt;
  if (walk === 'forward') {
    const turn = o.yaw * (1 - Math.exp(-dt * STEER_RATE));
    return { orbit: { ...o, yaw: o.yaw - turn, idle }, turn };
  }
  if (walk === 'back' && idle >= SETTLE_AFTER) {
    const k = 1 - Math.exp(-dt * RETURN_RATE);
    const pitch = o.pitch + (basePitch(c) - o.pitch) * k;
    return { orbit: { ...o, yaw: o.yaw * (1 - k), pitch, idle }, turn: 0 };
  }
  return { orbit: { ...o, idle }, turn: 0 };
}

/** Where the follow camera sits and looks, before walls are taken into account. */
export function orbitPose(c: CameraSettings['behind'], player: Pose, o: Orbit): CameraPose {
  const [fx, fz] = forward(player.heading + o.yaw);
  const d = baseDistance(c) * o.zoom;
  const flat = Math.cos(o.pitch) * d;
  const ahead = c.lookAhead * Math.max(0, Math.cos(o.pitch));
  return {
    position: [player.x - fx * flat, Math.max(MIN_HEIGHT, PIVOT_Y + Math.sin(o.pitch) * d), player.z - fz * flat],
    target: [player.x + fx * ahead, 1.3, player.z + fz * ahead],
  };
}

/** The over-the-town camera, moved in or out by the wheel. */
export function angledPose(c: CameraSettings['angled'], player: Pose, zoom: number): CameraPose {
  return { position: [player.x, c.height * zoom, player.z + c.back * zoom], target: [player.x, 0.8, player.z] };
}

/**
 * The follow camera that picks up where the over-the-town camera was, so the first drag does not spin the view:
 * it looks the same way (north), from as high as it may.
 */
export function orbitFromAngled(c: CameraSettings, heading: number, zoom: number): Orbit {
  const lift = c.angled.height * zoom - PIVOT_Y;
  const back = c.angled.back * zoom;
  return {
    yaw: wrap(-heading),
    pitch: clamp(Math.atan2(lift, back), MIN_PITCH, MAX_PITCH),
    zoom: clamp(Math.hypot(lift, back) / baseDistance(c.behind), MIN_ZOOM, MAX_ZOOM),
    idle: 0,
  };
}

/** The town's solid shapes: every building, and the clock tower above the one it stands on. */
export function townSolids(town: Town): Solid[] {
  const solids: Solid[] = town.buildings.map((b) => ({
    min: [b.at[0] - b.size[0] / 2, 0, b.at[1] - b.size[1] / 2],
    max: [b.at[0] + b.size[0] / 2, b.height, b.at[1] + b.size[1] / 2],
  }));
  const on = town.tower && town.buildings.find((b) => b.id === town.tower!.on);
  if (on) {
    // matches the shaft, cap and spire TownScene builds
    const x = on.at[0];
    const z = on.at[1] - on.size[1] / 2 + 1.4;
    solids.push({ min: [x - 1.4, 0, z - 1.4], max: [x + 1.4, on.height + 12.5, z + 1.4] });
  }
  return solids;
}

/** Where along the segment a→b (0..1) it first enters the box grown by `grow`; null if it misses. */
export function segmentHit(a: [number, number, number], b: [number, number, number], s: Solid, grow = 0): number | null {
  let t0 = 0;
  let t1 = 1;
  for (let i = 0; i < 3; i++) {
    const d = b[i] - a[i];
    const lo = s.min[i] - grow;
    const hi = s.max[i] + grow;
    if (Math.abs(d) < 1e-9) {
      if (a[i] < lo || a[i] > hi) return null;
      continue;
    }
    let ta = (lo - a[i]) / d;
    let tb = (hi - a[i]) / d;
    if (ta > tb) [ta, tb] = [tb, ta];
    t0 = Math.max(t0, ta);
    t1 = Math.min(t1, tb);
    if (t0 > t1) return null;
  }
  return t0;
}

/**
 * Pulls the camera in along its line to the detective so it never goes into a wall or roof: it stops just short of the
 * first solid between them. A pivot already inside a solid (it should never be) leaves the camera where it is.
 */
export function keepOutOfWalls(pivot: [number, number, number], cam: [number, number, number], solids: Solid[]): [number, number, number] {
  const len = Math.hypot(cam[0] - pivot[0], cam[1] - pivot[1], cam[2] - pivot[2]);
  if (len < 1e-6) return cam;
  let first = 1;
  for (const s of solids) {
    const t = segmentHit(pivot, cam, s, WALL_GAP);
    if (t !== null && t > 0 && t < first) first = t;
  }
  if (first >= 1) return cam;
  return [pivot[0] + (cam[0] - pivot[0]) * first, pivot[1] + (cam[1] - pivot[1]) * first, pivot[2] + (cam[2] - pivot[2]) * first];
}

/** True when a solid stands between the camera and the detective, so it should fade. */
export function hidesPlayer(cam: [number, number, number], player: Vec2, s: Solid): boolean {
  const t = segmentHit(cam, [player[0], PIVOT_Y, player[1]], s);
  return t !== null && t < 1;
}
