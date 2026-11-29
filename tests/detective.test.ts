import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Detective, detectivePose, IDLE_LOOP, NOTEBOOK_AFTER } from '../src/town/detective';

describe('player detective', () => {
  it('swings arms against legs when walking, wider and leaning more when running', () => {
    const walk = detectivePose(true, 0.4, 0);
    expect(Math.sign(walk.legL.hip)).toBe(-Math.sign(walk.legR.hip));
    expect(Math.sign(walk.armL.fwd)).toBe(-Math.sign(walk.legL.hip));
    expect(Math.sign(walk.armR.fwd)).toBe(-Math.sign(walk.legR.hip));
    const run = detectivePose(true, 0.4, 0, true);
    expect(Math.abs(run.legL.hip)).toBeGreaterThan(Math.abs(walk.legL.hip));
    expect(run.lean).toBeGreaterThan(walk.lean);
    expect(run.armR.elbow).toBeGreaterThan(walk.armR.elbow);
  });

  it('bends the knee of the leg swinging forward', () => {
    // just past stride 0, the right leg is coming forward and the left is planted
    const p = detectivePose(true, 0.05, 0);
    expect(p.legR.knee).toBeGreaterThan(p.legL.knee);
  });

  it('stands still, then opens his notebook, writes and looks about', () => {
    const stand = detectivePose(false, 0, NOTEBOOK_AFTER / 2);
    expect(stand.armL.fwd).toBeLessThan(0.3);
    const write = detectivePose(false, 0, NOTEBOOK_AFTER + 0.1 * IDLE_LOOP);
    expect(write.armL.fwd).toBeGreaterThan(0.5);
    expect(write.pitch).toBeGreaterThan(0.3);
    expect(write.yaw).toBe(0);
    const look = detectivePose(false, 0, NOTEBOOK_AFTER + 0.62 * IDLE_LOOP);
    expect(look.pitch).toBeLessThan(0.1);
    expect(look.yaw).not.toBe(0);
    // the loop repeats
    expect(detectivePose(false, 0, NOTEBOOK_AFTER + 1.1 * IDLE_LOOP).pitch).toBeCloseTo(write.pitch, 1);
  });

  it('builds the figure, eases into each pose and lets it go', () => {
    const d = new Detective();
    expect(d.root.children.length).toBeGreaterThan(1);
    const box = new THREE.Box3().setFromObject(d.root);
    expect(box.max.y).toBeGreaterThan(1.7);
    expect(box.max.y).toBeLessThan(2.0);
    for (let i = 0; i < 20; i++) d.update(0.05, true, i * 0.1, i > 10);
    expect(d.stillFor).toBe(0);
    for (let i = 0; i < 40; i++) d.update(0.1, false, 2);
    expect(d.stillFor).toBeCloseTo(4, 5);
    d.dispose();
  });
});
