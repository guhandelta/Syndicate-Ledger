import { describe, expect, it } from 'vitest';
import {
  angledPose,
  baseDistance,
  basePitch,
  dragOrbit,
  hidesPlayer,
  keepOutOfWalls,
  MAX_PITCH,
  MAX_ZOOM,
  MIN_HEIGHT,
  MIN_PITCH,
  MIN_ZOOM,
  newOrbit,
  orbitFromAngled,
  orbitPose,
  PIVOT_Y,
  segmentHit,
  SETTLE_AFTER,
  settleOrbit,
  townSolids,
  WALL_GAP,
  YAW_PER_PX,
  zoomOrbit,
  zoomStep,
  type Orbit,
  type Solid,
} from '../src/town/orbit';
import { cameraPose } from '../src/town/townLogic';
import type { CameraSettings, Town } from '../src/town/townTypes';

const cameras: CameraSettings = {
  wide: { position: [0, 30, 34], target: [0, 0, -2] },
  angled: { height: 10.5, back: 13 },
  behind: { height: 2.7, back: 5, lookAhead: 4 },
  talk: { distance: 1.5, height: 1.75, side: 1.5 },
};
const behind = cameras.behind;
const close = (a: number[], b: number[], digits = 6) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], digits));
const box = (min: [number, number, number], max: [number, number, number]): Solid => ({ min, max });

describe('follow camera orbit', () => {
  it('starts straight behind, at the case’s usual height and distance', () => {
    const o = newOrbit(behind);
    expect(o).toEqual({ yaw: 0, pitch: basePitch(behind), zoom: 1, idle: SETTLE_AFTER });
    expect(basePitch(behind)).toBeCloseTo(Math.atan2(1.2, 5));
    expect(baseDistance(behind)).toBeCloseTo(Math.hypot(1.2, 5));
    // with no swing it sits exactly where the old behind camera did
    const player = { x: 3, z: -2, heading: 0.7 };
    const p = orbitPose(behind, player, o);
    const old = cameraPose('behind', cameras, player);
    close(p.position, old.position);
    expect(p.target[1]).toBe(1.3);
    // it looks a little less far ahead, as the pitch tips it down
    close(p.target, [3 + Math.sin(0.7) * 4 * Math.cos(o.pitch), 1.3, -2 - Math.cos(0.7) * 4 * Math.cos(o.pitch)]);
  });

  it('keeps a usual pitch inside the limits', () => {
    expect(newOrbit({ height: 40, back: 1, lookAhead: 0 }).pitch).toBe(MAX_PITCH);
    expect(newOrbit({ height: 0, back: 1, lookAhead: 0 }).pitch).toBe(MIN_PITCH);
  });

  it('drags like mouse-look: right turns the view right, up looks from lower down, and wraps all the way round', () => {
    const o = newOrbit(behind);
    const r = dragOrbit(o, 100, 0);
    expect(r.yaw).toBeCloseTo(100 * YAW_PER_PX);
    expect(r.idle).toBe(0);
    // the view now faces to the detective's right (east, when they face north)
    const p = orbitPose(behind, { x: 0, z: 0, heading: 0 }, r);
    expect(p.target[0]).toBeGreaterThan(0);
    expect(p.position[0]).toBeLessThan(0);
    // a full turn and a bit comes back near where it started
    const round = dragOrbit(o, (2 * Math.PI + 0.1) / YAW_PER_PX, 0);
    expect(round.yaw).toBeCloseTo(0.1);
    expect(dragOrbit(o, 0, -1e5).pitch).toBe(MIN_PITCH);
    expect(dragOrbit(o, 0, 1e5).pitch).toBe(MAX_PITCH);
  });

  it('zooms in and out within limits', () => {
    expect(zoomStep(1, 100)).toBeGreaterThan(1);
    expect(zoomStep(1, -100)).toBeLessThan(1);
    expect(zoomStep(1, 1e5)).toBe(MAX_ZOOM);
    expect(zoomStep(1, -1e5)).toBe(MIN_ZOOM);
    const o = zoomOrbit(newOrbit(behind), 1e5);
    expect(o.zoom).toBe(MAX_ZOOM);
    const near = orbitPose(behind, { x: 0, z: 0, heading: 0 }, zoomOrbit(newOrbit(behind), -1e5));
    const far = orbitPose(behind, { x: 0, z: 0, heading: 0 }, o);
    expect(far.position[2]).toBeGreaterThan(near.position[2]);
  });

  it('never dips under the street when it looks up from low down and far out', () => {
    const o: Orbit = { yaw: 0, pitch: MIN_PITCH, zoom: MAX_ZOOM, idle: 0 };
    expect(orbitPose({ ...behind, back: 10 }, { x: 0, z: 0, heading: 0 }, o).position[1]).toBe(MIN_HEIGHT);
    const mid: Orbit = { yaw: 0, pitch: MIN_PITCH, zoom: 1, idle: 0 };
    expect(orbitPose(behind, { x: 0, z: 0, heading: 0 }, mid).position[1]).toBeCloseTo(PIVOT_Y + Math.sin(MIN_PITCH) * baseDistance(behind));
  });

  it('walking forward turns the detective toward the view while the camera holds still', () => {
    const o: Orbit = { yaw: 1, pitch: 0.5, zoom: 1, idle: 0 };
    const { orbit, turn } = settleOrbit(o, behind, 0.1, 'forward');
    expect(turn).toBeGreaterThan(0);
    // the camera's own direction (heading + yaw) does not change
    expect(orbit.yaw + turn).toBeCloseTo(1);
    expect(orbit.pitch).toBe(0.5);
    expect(orbit.idle).toBeCloseTo(0.1);
    // after a while the detective faces where the camera looks
    let s = o;
    let heading = 0;
    for (let i = 0; i < 60; i++) {
      const r = settleOrbit(s, behind, 0.05, 'forward');
      s = r.orbit;
      heading += r.turn;
    }
    expect(heading).toBeCloseTo(1, 3);
    expect(s.yaw).toBeCloseTo(0, 3);
  });

  it('walking back swings the camera behind once the mouse has rested', () => {
    const fresh: Orbit = { yaw: 1, pitch: 1, zoom: 1.4, idle: 0 };
    // the mouse just moved: it stays put
    const still = settleOrbit(fresh, behind, 0.1, 'back');
    expect(still.turn).toBe(0);
    expect(still.orbit).toEqual({ ...fresh, idle: 0.1 });
    // rested: it eases back toward behind and the usual tilt, but keeps the zoom
    const rested = settleOrbit({ ...fresh, idle: SETTLE_AFTER }, behind, 0.1, 'back');
    expect(rested.turn).toBe(0);
    expect(rested.orbit.yaw).toBeLessThan(1);
    expect(rested.orbit.yaw).toBeGreaterThan(0);
    expect(rested.orbit.pitch).toBeLessThan(1);
    expect(rested.orbit.pitch).toBeGreaterThan(basePitch(behind));
    expect(rested.orbit.zoom).toBe(1.4);
  });

  it('standing still leaves the camera where the player put it', () => {
    const o: Orbit = { yaw: 2, pitch: 0.9, zoom: 0.6, idle: 5 };
    expect(settleOrbit(o, behind, 0.2, 'still')).toEqual({ orbit: { ...o, idle: 5.2 }, turn: 0 });
  });

  it('the over-the-town camera zooms too', () => {
    const player = { x: 2, z: 4, heading: 1 };
    expect(angledPose(cameras.angled, player, 1)).toEqual(cameraPose('angled', cameras, player));
    expect(angledPose(cameras.angled, player, 0.5)).toEqual({ position: [2, 5.25, 10.5], target: [2, 0.8, 4] });
  });

  it('switching from the over-the-town camera keeps the view looking north from up high', () => {
    const o = orbitFromAngled(cameras, 0.8, 1);
    expect(o.yaw).toBeCloseTo(-0.8);
    expect(o.pitch).toBeCloseTo(Math.atan2(9, 13));
    // as far out as the follow camera goes
    expect(o.zoom).toBe(MAX_ZOOM);
    expect(o.idle).toBe(0);
    const p = orbitPose(behind, { x: 0, z: 0, heading: 0.8 }, o);
    // south of the detective, looking north
    expect(p.position[0]).toBeCloseTo(0);
    expect(p.position[2]).toBeGreaterThan(0);
    expect(p.target[2]).toBeLessThan(0);
    // zoomed right in, a low steep view clamps to the limits
    const steep = orbitFromAngled({ ...cameras, angled: { height: 100, back: 0.1 } }, 0, MIN_ZOOM);
    expect(steep.pitch).toBe(MAX_PITCH);
    const short = orbitFromAngled({ ...cameras, angled: { height: 1.5, back: 0.2 } }, 0, 1);
    expect(short.zoom).toBe(MIN_ZOOM);
    expect(short.pitch).toBe(0);
  });
});

describe('follow camera and walls', () => {
  const town = (extra: Partial<Town> = {}): Town =>
    ({
      buildings: [
        { id: 'hall', name: 'Hall', at: [0, -10], size: [4, 6], height: 5, color: '#fff', roof: '#000', doorSide: 'south' },
        { id: 'shed', name: 'Shed', at: [10, 0], size: [2, 2], height: 2, color: '#fff', roof: '#000', doorSide: 'north' },
      ],
      ...extra,
    }) as Town;

  it('knows every building as a solid box, and the clock tower above the one it stands on', () => {
    expect(townSolids(town())).toEqual([box([-2, 0, -13], [2, 5, -7]), box([9, 0, -1], [11, 2, 1])]);
    const withTower = townSolids(town({ tower: { on: 'hall' } }));
    expect(withTower).toHaveLength(3);
    expect(withTower[2]).toEqual(box([-1.4, 0, -13 + 1.4 - 1.4], [1.4, 17.5, -13 + 1.4 + 1.4]));
    // a tower on a building that is not there adds nothing
    expect(townSolids(town({ tower: { on: 'gone' } }))).toHaveLength(2);
  });

  it('finds where a line first enters a box, from either side, and misses it otherwise', () => {
    const s = box([0, 0, 0], [1, 1, 1]);
    expect(segmentHit([-1, 0.5, 0.5], [2, 0.5, 0.5], s)).toBeCloseTo(1 / 3);
    expect(segmentHit([2, 0.5, 0.5], [-1, 0.5, 0.5], s)).toBeCloseTo(1 / 3);
    // grown boxes are hit sooner
    expect(segmentHit([-1, 0.5, 0.5], [2, 0.5, 0.5], s, 0.5)).toBeCloseTo(0.5 / 3);
    // flat along an axis, outside the box on it
    expect(segmentHit([-1, 2, 0.5], [2, 2, 0.5], s)).toBeNull();
    // passes beside it
    expect(segmentHit([-1, -1, 0.5], [0.5, 3, 0.5], box([2, 0, 0], [3, 1, 1]))).toBeNull();
    // stops short of it
    expect(segmentHit([-3, 0.5, 0.5], [-1, 0.5, 0.5], s)).toBeNull();
    // starts inside
    expect(segmentHit([0.5, 0.5, 0.5], [3, 0.5, 0.5], s)).toBe(0);
  });

  it('pulls the camera in short of the first wall between it and the detective', () => {
    const solids = townSolids(town());
    const pivot: [number, number, number] = [0, PIVOT_Y, -2];
    // camera swung round to the north, into the hall
    const cam: [number, number, number] = [0, 2.7, -12];
    const kept = keepOutOfWalls(pivot, cam, solids);
    // just south of the hall's south wall (z -7), by the gap
    expect(kept[2]).toBeCloseTo(-7 + WALL_GAP);
    expect(kept[0]).toBeCloseTo(0);
    expect(kept[1]).toBeGreaterThan(PIVOT_Y);
    expect(kept[1]).toBeLessThan(2.7);
    expect(segmentHit(pivot, kept, solids[0])).toBeNull();
    // high enough to look over the roof, it may stay
    const over: [number, number, number] = [0, 30, -12];
    expect(keepOutOfWalls([0, PIVOT_Y, -2], over, solids)).toEqual(over);
    // nothing in the way: it stays
    const open: [number, number, number] = [0, 2.7, 3];
    expect(keepOutOfWalls(pivot, open, solids)).toEqual(open);
    // the camera on the pivot: nothing to do
    expect(keepOutOfWalls(pivot, [...pivot], solids)).toEqual(pivot);
  });

  it('stops at the nearer of two walls, and ignores a solid the detective is somehow inside', () => {
    const near = box([-1, 0, 4], [1, 5, 5]);
    const far = box([-1, 0, 8], [1, 5, 9]);
    const pivot: [number, number, number] = [0, PIVOT_Y, 0];
    const cam: [number, number, number] = [0, PIVOT_Y, 10];
    expect(keepOutOfWalls(pivot, cam, [far, near])[2]).toBeCloseTo(4 - WALL_GAP);
    expect(keepOutOfWalls(pivot, cam, [near, far])[2]).toBeCloseTo(4 - WALL_GAP);
    const around = box([-1, 0, -1], [1, 5, 1]);
    expect(keepOutOfWalls(pivot, cam, [around])).toEqual(cam);
  });

  it('says when a building stands between the camera and the detective', () => {
    const hall = townSolids(town())[0];
    expect(hidesPlayer([0, 2.7, -15], [0, -2], hall)).toBe(true);
    expect(hidesPlayer([0, 2.7, 3], [0, -2], hall)).toBe(false);
    // a detective inside the grown edge, past the wall: the line ends before it
    expect(hidesPlayer([0, 2.7, 3], [0, -6.9], hall)).toBe(false);
  });
});
