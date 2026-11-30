import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { harbor, makeProp } from '../src/town/harbor';
import {
  footprint,
  MAX_BOATS,
  MAX_RISE,
  ride,
  SEA_LEVEL,
  seaGeometry,
  seaHeight,
  seaMaterial,
  seaSlope,
  setBoats,
  WAVES,
  waveGlsl,
  waveScale,
} from '../src/town/sea';

const WL = -11;

describe('the waves', () => {
  it('stay low against the quay and grow toward the open sea', () => {
    expect(waveScale(-3)).toBe(0.5);
    expect(waveScale(0)).toBe(0.5);
    expect(waveScale(25)).toBeCloseTo(1.25);
    expect(waveScale(50)).toBe(2);
    expect(waveScale(500)).toBe(2);
    let near = 0;
    let far = 0;
    for (let t = 0; t < 30; t += 0.37)
      for (let x = -60; x < 60; x += 3.1) {
        near = Math.max(near, Math.abs(seaHeight(x, WL - 0.5, t, WL)));
        far = Math.max(far, Math.abs(seaHeight(x, WL - 80, t, WL)));
      }
    // never over the quay (its top is 0.55 above calm water) and well clear of it
    expect(near).toBeLessThan(0.3);
    expect(far).toBeGreaterThan(near * 2);
    expect(far).toBeLessThanOrEqual(MAX_RISE);
  });

  it('roll in toward the quay and move with time', () => {
    for (const w of WAVES) expect(Math.hypot(...w.dir)).toBeCloseTo(1);
    expect(WAVES[0].dir[1]).toBeGreaterThan(0.9);
    expect(seaHeight(3, -20, 1, WL)).not.toBeCloseTo(seaHeight(3, -20, 2, WL));
  });

  it('slope the way the height changes', () => {
    const e = 1e-4;
    for (const [x, z, t] of [[2, -12, 0.5], [-30, -40, 3], [10, -70, 7], [0, -9, 1]]) {
      const [dx, dz] = seaSlope(x, z, t, WL);
      expect(dx).toBeCloseTo((seaHeight(x + e, z, t, WL) - seaHeight(x - e, z, t, WL)) / (2 * e), 4);
      expect(dz).toBeCloseTo((seaHeight(x, z + e, t, WL) - seaHeight(x, z - e, t, WL)) / (2 * e), 4);
    }
  });

  it('lift a boat from all four ends, so a long hull rides out the chop', () => {
    const at: [number, number] = [5, -30];
    const small = ride(at, [1, 0], 0.01, 0.01, 4, WL);
    expect(small.rise).toBeCloseTo(seaHeight(5, -30, 4, WL), 3);
    let skiff = 0;
    let ship = 0;
    for (let t = 0; t < 20; t += 0.3) {
      const s = ride(at, [1, 0], 4.2, 1.45, t, WL);
      const b = ride(at, [1, 0], 25, 7.6, t, WL);
      skiff = Math.max(skiff, Math.abs(s.pitch) + Math.abs(s.roll));
      ship = Math.max(ship, Math.abs(b.pitch) + Math.abs(b.roll));
      expect(Math.abs(s.pitch)).toBeLessThan(0.25);
    }
    expect(ship).toBeLessThan(skiff);
    // the bow up when the water under it is higher than under the stern
    const r = ride(at, [0, 1], 4, 1.5, 2, WL);
    const fore = seaHeight(5, -28, 2, WL);
    const aft = seaHeight(5, -32, 2, WL);
    expect(Math.sign(r.pitch)).toBe(Math.sign(fore - aft));
    // the port side (left of the bow) up when it is higher than starboard
    const port = seaHeight(4.25, -30, 2, WL);
    const star = seaHeight(5.75, -30, 2, WL);
    expect(Math.sign(r.roll)).toBe(Math.sign(port - star));
  });
});

describe('the water surface', () => {
  it('covers the sea from under the quay out to the horizon, with close rows near the quay', () => {
    const g = seaGeometry(-100, 100, WL, 160);
    const pos = g.getAttribute('position');
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (let i = 0; i < pos.count; i++) {
      expect(pos.getY(i)).toBe(0);
      minX = Math.min(minX, pos.getX(i));
      maxX = Math.max(maxX, pos.getX(i));
      minZ = Math.min(minZ, pos.getZ(i));
      maxZ = Math.max(maxZ, pos.getZ(i));
    }
    expect(minX).toBe(-100);
    expect(maxX).toBeGreaterThanOrEqual(100);
    expect(maxZ).toBeGreaterThan(WL);
    expect(minZ).toBeCloseTo(WL - 160);
    const idx = g.getIndex()!;
    expect(idx.count % 3).toBe(0);
    for (let i = 0; i < idx.count; i++) expect(idx.getX(i)).toBeLessThan(pos.count);
    // light enough to move every frame
    expect(pos.count).toBeLessThan(20000);
    // rows close by the quay, far apart out at sea
    const zs = [...new Set(Array.from({ length: pos.count }, (_, i) => Math.round(pos.getZ(i))))].sort((a, b) => b - a);
    expect(zs.length).toBeGreaterThan(30);
  });

  it('writes the same waves into the shader', () => {
    const glsl = waveGlsl();
    expect(glsl).toContain('float seaHeight(vec2 p, float t)');
    for (const w of WAVES) expect(glsl).toContain(`${w.height} * sin(`);
    expect(glsl).toContain('0.5 + 1.5 * s * s');
  });

  it('moves and foams the Phong water through its shader', () => {
    const { mat, uniforms } = seaMaterial(0x3f9fc4, WL);
    expect(mat.flatShading).toBe(true);
    expect(uniforms.uWaterline.value).toBe(WL);
    const lib = THREE.ShaderLib.phong;
    const shader = { uniforms: {} as Record<string, unknown>, vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader } as unknown as THREE.WebGLProgramParametersWithUniforms;
    mat.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
    expect(shader.uniforms.uTime).toBe(uniforms.uTime);
    expect(shader.vertexShader).toContain('float seaHeight(vec2 p, float t)');
    expect(shader.vertexShader).toContain(`transformed.y = ${SEA_LEVEL} + seaH;`);
    expect(shader.vertexShader).not.toContain('#include <begin_vertex>');
    expect(shader.fragmentShader).toContain('uniform vec4 uBoatAt[12]');
    expect(shader.fragmentShader).toContain('diffuseColor.rgb = mix(diffuseColor.rgb, uFoam');
    expect(shader.fragmentShader.match(/#include <color_fragment>/g)).toHaveLength(1);
  });

  it('knows where each boat sits, for the foam round its hull', () => {
    const { uniforms } = seaMaterial(0, WL);
    const boats = Array.from({ length: MAX_BOATS + 3 }, (_, i) => ({ at: [i, -20] as [number, number], bow: [0, 1] as [number, number], length: 4, beam: 2 }));
    setBoats(uniforms, boats.slice(0, 2));
    expect(uniforms.uBoats.value).toBe(2);
    expect(uniforms.uBoatAt.value[1].toArray()).toEqual([1, -20, 0, 1]);
    expect(uniforms.uBoatSize.value[1].toArray()).toEqual([2, 1]);
    setBoats(uniforms, boats);
    expect(uniforms.uBoats.value).toBe(MAX_BOATS);
  });

  it('reads a boat footprint from where the town put it, turned and scaled', () => {
    const outer = new THREE.Group();
    outer.position.set(10, 0, -30);
    const root = new THREE.Group();
    root.rotation.y = Math.PI / 2;
    root.scale.setScalar(2);
    outer.add(root);
    const p = footprint(root, 13, 4);
    expect(p.at).toEqual([10, -30]);
    expect(p.bow[0]).toBeCloseTo(0);
    expect(p.bow[1]).toBeCloseTo(-1);
    expect(p.length).toBeCloseTo(26);
    expect(p.beam).toBeCloseTo(8);
  });
});

describe('boats on the waves', () => {
  it('ride the wave under them, wherever the town puts them', () => {
    harbor.waterline = WL;
    const made = makeProp('skiff', 1);
    expect(made.hull).toEqual({ length: 4.2, beam: 1.45 });
    made.root.position.set(24, 0, -12.5);
    const body = made.root.children[0];
    made.update!(3);
    const want = ride([24, -12.5], [1, 0], 4.2, 1.45, 3, WL);
    expect(body.position.y).toBeCloseTo(SEA_LEVEL + want.rise);
    expect(body.rotation.z).toBeCloseTo(want.pitch);
    expect(body.rotation.x).toBeCloseTo(-want.roll);
  });

  it('keep a scaled-up ship on the water in town units', () => {
    const made = makeProp('cargo', 1);
    made.root.scale.setScalar(2);
    made.root.position.set(0, 0.55, -50);
    made.update!(5);
    const body = made.root.children[0];
    const want = ride([0, -50], [1, 0], 26, 8, 5, WL);
    // world height = root y + scale * body y
    expect(0.55 + 2 * body.position.y).toBeCloseTo(SEA_LEVEL + want.rise);
  });
});
