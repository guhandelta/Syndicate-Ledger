import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import townFile from '../cases/case-01-harbor-ledger/town.json';
import {
  bake,
  bakeStill,
  farProp,
  farPropEligible,
  sameLook,
  sameShape,
  shareParts,
  SHARED_KINDS,
  circling,
  craneSwing,
  flutter,
  Gull,
  halfBeam,
  hullGeometry,
  lineHeight,
  makeProp,
  perching,
  placeProp,
  propPicture,
  propSeed,
  propSolids,
  seeded,
  sheerAt,
  SKIN_MEAN,
  SKINS,
  skinUvs,
  widthAt,
  type HullShape,
} from '../src/town/harbor';
import { PROP_KINDS, type Prop, type PropKind, type Town } from '../src/town/townTypes';

const town = townFile as unknown as Town;
const size = (o: THREE.Object3D) => new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3());
const meshes = (o: THREE.Object3D) => {
  let n = 0;
  o.traverse((c) => (n += (c as THREE.Mesh).isMesh ? 1 : 0));
  return n;
};

/** How big each prop is, roughly, in metres: width (x), height, depth (z). */
const SIZES: Record<PropKind, [number, number, number]> = {
  lamp: [0.7, 4.6, 0.7],
  bollard: [1.8, 1.1, 1.8],
  crate: [1.0, 0.9, 0.7],
  barrels: [1.5, 0.95, 1.4],
  stall: [3.5, 2.9, 2.2],
  cart: [2.8, 2.1, 1.3],
  bench: [1.9, 1.0, 0.8],
  nets: [2.5, 2.3, 0.3],
  laundry: [5.8, 2.7, 0.6],
  teasign: [1.3, 1.7, 1.0],
  // the flock is spread round its loop, high over the water
  gulls: [20, 6, 20],
  gull: [0.8, 0.5, 0.8],
  skiff: [4.3, 1.1, 1.6],
  trawler: [10.3, 8, 3.6],
  cargo: [13.3, 8.5, 4.4],
  crane: [7.5, 12, 10],
  lighthouse: [20, 25, 19],
  camera: [0.4, 3.7, 0.7],
};

describe('harbor props', () => {
  it('builds every kind about the size the art draws it', () => {
    for (const kind of PROP_KINDS) {
      const made = makeProp(kind, 2);
      const s = size(made.root);
      const [w, h, d] = SIZES[kind];
      expect(s.x, `${kind} width`).toBeLessThanOrEqual(w);
      expect(s.y, `${kind} height`).toBeLessThanOrEqual(h);
      expect(s.z, `${kind} depth`).toBeLessThanOrEqual(d);
      expect(s.x + s.y + s.z, `${kind} is not empty`).toBeGreaterThan((w + h + d) / 4);
    }
  });

  it('merges what stays still into a few meshes per prop', () => {
    expect(meshes(makeProp('lamp').root)).toBeLessThanOrEqual(3);
    expect(meshes(makeProp('bollard').root)).toBeLessThanOrEqual(3);
    expect(meshes(makeProp('stall').root)).toBeLessThanOrEqual(16);
    expect(meshes(makeProp('lighthouse').root)).toBeLessThanOrEqual(20);
    // a group holding a mover nested in a still group keeps the mover, moved up to the root at the same place
    const root = new THREE.Group();
    const still = new THREE.Group();
    still.position.x = 2;
    const mover = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
    mover.userData.moves = true;
    still.add(mover, new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial()));
    root.add(still);
    bake(root);
    expect(root.children).toContain(mover);
    expect(mover.position.x).toBe(2);
    expect(root.children).toHaveLength(2);
    // a plain piece built without picture coordinates gets empty ones, so it merges with pieces that have them
    const bare = new THREE.BufferGeometry();
    bare.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3));
    bare.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    const mat = new THREE.MeshBasicMaterial();
    const two = new THREE.Group();
    two.add(new THREE.Mesh(bare, mat), new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat));
    bake(two);
    expect(two.children).toHaveLength(1);
    expect((two.children[0] as THREE.Mesh).geometry.attributes.uv.count).toBe(9);
  });

  it('gives a street lamp a lantern that the town lights at night', () => {
    const made = makeProp('lamp');
    expect(made.lantern!.y).toBeGreaterThan(3.5);
    expect(made.lantern!.mat.emissive.getHex()).toBe(0xffb45a);
  });

  it('lights the lighthouse lamp and windows, and the cabins of the boats and the crane', () => {
    const lh = makeProp('lighthouse');
    expect(lh.windows.length).toBe(2);
    expect(lh.beamAt![1]).toBeGreaterThan(15);
    for (const kind of ['cargo', 'crane'] as const) expect(makeProp(kind).cabins).toHaveLength(1);
    // the trawler's wheelhouse windows, and the lamp by its door
    expect(makeProp('trawler').cabins).toHaveLength(2);
  });

  it('wears skins cut from the art, each loaded once per prop and brightened to keep its colour', () => {
    const used = new Set<string>();
    for (const kind of PROP_KINDS) {
      const made = makeProp(kind);
      const urls = made.skins.map((s) => s.url);
      for (const s of made.skins) {
        expect(s.url, kind).toMatch(/skin-/);
        expect(s.mat.userData.tile, kind).toBeTruthy();
        used.add(s.url);
      }
      expect(new Set(made.skins.map((s) => s.mat)).size, kind).toBe(urls.length);
    }
    // every skin is worn somewhere
    expect(used.size).toBe(Object.keys(SKINS).length);
    // a rusty iron part keeps its colour from the art on average once the skin (averaging SKIN_MEAN) is laid on
    const iron = makeProp('bollard').skins.find((s) => s.url.includes('skin-iron'))!.mat;
    expect(iron.color.clone().multiplyScalar(SKIN_MEAN).getHex()).toBe(0x3a3530);
    // nail heads and bolts stay plain
    expect(makeProp('crate', 0).skins.every((s) => s.mat.color.getHex() !== 0x4a4a4c)).toBe(true);
  });

  it('lays a skin along each piece from the side it faces', () => {
    // a plank 2 m long along x: its front face runs the picture along x, its end face along z (the longer way there)
    const plank = new THREE.BoxGeometry(2, 0.1, 0.4).toNonIndexed();
    skinUvs(plank, [1, 0.1]);
    const uv = plank.attributes.uv;
    const pos = plank.attributes.position;
    const n = plank.attributes.normal;
    for (let i = 0; i < pos.count; i++) {
      if (n.getZ(i) > 0.9) {
        expect(uv.getX(i)).toBeCloseTo(pos.getX(i));
        expect(uv.getY(i)).toBeCloseTo(pos.getY(i) / 0.1);
      }
      if (n.getX(i) > 0.9) expect(uv.getX(i)).toBeCloseTo(pos.getZ(i));
      if (n.getY(i) > 0.9) expect(uv.getY(i)).toBeCloseTo(pos.getZ(i) / 0.1);
    }
    // a post stands up: its sides run the picture up the post
    const post = new THREE.BoxGeometry(0.1, 2, 0.1).toNonIndexed();
    skinUvs(post, [1, 0.1]);
    for (let i = 0; i < post.attributes.position.count; i++)
      if (post.attributes.normal.getZ(i) > 0.9) expect(post.attributes.uv.getX(i)).toBeCloseTo(post.attributes.position.getY(i));
  });

  it('wears the pictures cut from the art', () => {
    expect(propPicture('tea-sign')).toMatch(/tea-sign/);
    expect(makeProp('teasign').pictures.map((p) => p.url)).toHaveLength(2);
    expect(makeProp('laundry').pictures).toHaveLength(5);
    expect(makeProp('nets').pictures).toHaveLength(1);
    expect(makeProp('trawler').pictures).toHaveLength(2);
    for (const kind of PROP_KINDS) for (const p of makeProp(kind).pictures) expect(p.url, kind).toBeTruthy();
  });

  it('stacks two or three crates, by seed, the top one full of fish', () => {
    const heights = new Set([0, 1, 2, 3, 4, 5, 6, 7].map((s) => Math.round(size(makeProp('crate', s).root).y * 10)));
    expect(heights.size).toBe(2);
  });
});

describe('hulls', () => {
  const shape: HullShape = { length: 10, beam: 3, keel: 1, freeboard: 1, bowRise: 0.5, transom: 0.8, paint: [0xff0000, 0xffffff, 0x00ff00], edges: [0.1, 0.3] };

  it('is widest amidships, square at the stern and pointed at the bow', () => {
    expect(halfBeam(shape, 0.5)).toBeCloseTo(1.5);
    expect(halfBeam(shape, 0)).toBeCloseTo(1.2);
    expect(halfBeam(shape, 1)).toBeCloseTo(0, 5);
    expect(sheerAt(shape, 1)).toBeGreaterThan(sheerAt(shape, 0.5));
    // narrower toward the keel, full width at the sheer
    expect(widthAt(shape, 0.5, -0.9)).toBeLessThan(widthAt(shape, 0.5, 0));
    expect(widthAt(shape, 0.5, 5)).toBeCloseTo(1.5);
  });

  it('paints each band of the hull its own colour, with no face across a band edge', () => {
    const g = hullGeometry(shape);
    const pos = g.attributes.position;
    const col = g.attributes.color;
    const seen = new Set<string>();
    for (let i = 0; i < pos.count; i += 3) {
      const mid = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
      const want = mid < 0.1 ? 1 : mid < 0.3 ? 2 : 3;
      const key = `${col.getX(i).toFixed(1)},${col.getY(i).toFixed(1)}`;
      seen.add(key);
      expect(key).toBe(want === 1 ? '1.0,0.0' : want === 2 ? '1.0,1.0' : '0.0,1.0');
      expect(Math.max(pos.getY(i), pos.getY(i + 1), pos.getY(i + 2)) <= [0.1, 0.3, 99][want - 1] + 1e-6).toBe(true);
    }
    expect(seen.size).toBe(3);
  });
});

describe('what moves', () => {
  it('rocks the boats in place, each in its own time', () => {
    for (const kind of ['skiff', 'trawler', 'cargo'] as const) {
      const made = makeProp(kind, 1);
      const body = made.root.children[0];
      made.update!(1);
      const a = body.position.y;
      made.update!(2.5);
      expect(body.position.y, kind).not.toBe(a);
      expect(made.root.position.y).toBe(0);
    }
  });

  it("swings the trawler's net with the roll of the boat", () => {
    const made = makeProp('trawler', 1);
    let net: THREE.Object3D | undefined;
    made.root.traverse((o) => {
      if (o.userData.moves && o.children.length === 2) net = o;
    });
    made.update!(1);
    const a = net!.rotation.x;
    made.update!(3);
    expect(net!.rotation.x).not.toBe(a);
  });

  it('slews the crane boom slowly, the hook swinging under it', () => {
    let wide = 0;
    for (let t = 0; t < 60; t += 0.5) {
      const s = craneSwing(t, 0);
      wide = Math.max(wide, Math.abs(s.slew));
      expect(Math.abs(s.swingX)).toBeLessThan(0.15);
      expect(Math.abs(s.swingZ)).toBeLessThan(0.1);
    }
    expect(wide).toBeGreaterThan(0.4);
    const made = makeProp('crane');
    const top = made.root.children.find((c) => c.userData.moves)!;
    made.update!(10);
    expect(top.rotation.y).toBeCloseTo(craneSwing(10, 0).slew);
  });

  it('flies gulls in a loop over the water, beating their wings now and then', () => {
    const a = circling(0, 0, 8);
    const b = circling(1, 0, 8);
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(1);
    expect(a.y).toBeGreaterThan(7);
    const raises = new Set<boolean>();
    for (let t = 0; t < 30; t += 0.3) raises.add(Math.abs(circling(t, 1, 8).raise) > 0.1);
    expect(raises).toEqual(new Set([true, false]));
    const made = makeProp('gulls', 1);
    made.update!(3);
    expect(made.root.children).toHaveLength(3);
    expect(made.root.children[0].position.y).toBeGreaterThan(7);
  });

  it('lets a standing gull look about, then stretch its wings up and call', () => {
    const still = perching(1, 0);
    expect(still.spread).toBe(0);
    const call = perching(8, 0);
    expect(call.spread).toBeGreaterThan(0.5);
    expect(call.raise).toBeGreaterThan(0.5);
    const made = makeProp('gull', 0);
    made.update!(8);
    const gull = new Gull(new (class {
      mat = () => new THREE.MeshLambertMaterial();
      lit = () => new THREE.MeshLambertMaterial();
    })() as never, false);
    gull.pose(0, 0, 0.5);
    expect(gull.wingL.rotation.y).toBeCloseTo(1.5);
    gull.pose(1, 0.6, 0);
    expect(gull.wingL.rotation.z).toBeCloseTo(0.6);
    expect(gull.wingR.rotation.z).toBeCloseTo(-0.6);
  });

  it('blows the washing out from the line, more at the hem than at the pegs', () => {
    expect(flutter(1, 0, 0, 0)).toBeCloseTo(0);
    expect(flutter(1, 0, -1e-9, 0)).toBeCloseTo(0);
    let most = 0;
    for (let t = 0; t < 10; t += 0.4) most = Math.max(most, Math.abs(flutter(t, 0.3, 1, 0)));
    expect(most).toBeGreaterThan(0.03);
    expect(most).toBeLessThan(0.1);
    expect(lineHeight(0)).toBeLessThan(lineHeight(2));
    const made = makeProp('laundry');
    made.update!(2);
    const cloth = made.root.children.find((c) => c.userData.moves) as THREE.Mesh;
    const z = cloth.geometry.attributes.position.getZ(cloth.geometry.attributes.position.count - 1);
    expect(z).not.toBe(0);
  });
});

describe('placing props', () => {
  it('stands each prop at its spot, turned and raised as the town file says', () => {
    const made = placeProp({ kind: 'gull', at: [3, -4], turn: 90, y: 0.8 });
    expect(made.root.position.toArray()).toEqual([3, 0.8, -4]);
    expect(made.root.rotation.y).toBeCloseTo(Math.PI / 2);
    expect(placeProp({ kind: 'bench', at: [1, 1] }).root.position.y).toBe(0);
  });

  it('gives nearby props different seeds', () => {
    expect(propSeed({ kind: 'crate', at: [1, 2] })).not.toBe(propSeed({ kind: 'crate', at: [2, 2] }));
    const r = seeded(3);
    const v = [r(), r(), r()];
    expect(new Set(v).size).toBe(3);
    for (const x of v) expect(x).toBeGreaterThan(0);
    expect(seeded(0)()).toBeGreaterThan(0);
  });

  it('keeps the detective out of the big street props, turned with them', () => {
    expect(propSolids({ kind: 'lamp', at: [0, 0] })).toEqual([]);
    const bench = propSolids({ kind: 'bench', at: [10, 5] });
    expect(bench).toEqual([
      [9.4, 5],
      [10.6, 5],
    ]);
    const turned = propSolids({ kind: 'bench', at: [10, 5], turn: 90 });
    expect(turned[0][0]).toBeCloseTo(10);
    expect(turned[0][1]).toBeCloseTo(5.6);
  });

  it("keeps the town's props clear of its doors, people and the start", () => {
    const spots = [town.start.at, ...town.doors.map((d) => d.at), ...town.npcs.map((n) => n.at)];
    for (const p of town.props as Prop[])
      for (const s of propSolids(p))
        for (const spot of spots) expect(Math.hypot(s[0] - spot[0], s[1] - spot[1]), `${p.kind} at ${p.at}`).toBeGreaterThan(1.2);
  });
});

describe('props and buildings drawn together', () => {
  const lambert = (color = 0x808080) => new THREE.MeshLambertMaterial({ color });

  it('tells materials apart by anything that changes how a piece looks', () => {
    expect(sameLook(lambert(), lambert())).toBe(true);
    expect(sameLook(lambert(0x808080), lambert(0x707070))).toBe(false);
    expect(sameLook(lambert(), new THREE.MeshBasicMaterial({ color: 0x808080 }))).toBe(false);
    expect(sameLook(new THREE.MeshLambertMaterial({ emissive: 0x111111 }), new THREE.MeshLambertMaterial({ emissive: 0x222222 }))).toBe(false);
    const waiting = [lambert(), lambert()];
    waiting[0].userData.tex = 'a.webp';
    waiting[1].userData.tex = 'b.webp';
    expect(sameLook(waiting[0], waiting[1])).toBe(false);
    const tiled = [lambert(), lambert()];
    tiled[0].userData.tile = [1, 1];
    tiled[1].userData.tile = [2, 1];
    expect(sameLook(tiled[0], tiled[1])).toBe(false);
    // materials with no colour of their own compare on the rest
    expect(sameLook(new THREE.ShadowMaterial(), new THREE.ShadowMaterial())).toBe(true);
    expect(sameLook(new THREE.ShadowMaterial(), new THREE.MeshDepthMaterial())).toBe(false);
  });

  it('tells shapes apart by their points', () => {
    const box = new THREE.BoxGeometry(1, 1, 1);
    expect(sameShape(box, box)).toBe(true);
    expect(sameShape(box, new THREE.BoxGeometry(1, 1, 1))).toBe(true);
    expect(sameShape(box, new THREE.BoxGeometry(1, 2, 1))).toBe(false);
    expect(sameShape(box, new THREE.BoxGeometry(1, 1, 1, 2))).toBe(false);
    expect(sameShape(box, box.toNonIndexed())).toBe(false);
    const bare = new THREE.BufferGeometry().setAttribute('position', box.attributes.position);
    expect(sameShape(box, bare)).toBe(false);
    expect(sameShape(bare, new THREE.BufferGeometry().setAttribute('position', box.attributes.position.clone()))).toBe(true);
  });

  it('draws every street lamp in one go per part, keeping each lamp where it stood', () => {
    expect(SHARED_KINDS).toEqual(['lamp', 'bollard', 'barrels', 'crate']);
    const lamps = town.props.filter((p) => p.kind === 'lamp').map((p) => placeProp(p).root);
    const parts = lamps[0].children.length;
    const light = new THREE.PointLight();
    lamps[0].add(light);
    const shared = shareParts(lamps);
    expect(shared).toHaveLength(parts);
    for (const m of shared) {
      expect(m).toBeInstanceOf(THREE.InstancedMesh);
      expect((m as THREE.InstancedMesh).count).toBe(lamps.length);
    }
    // the light stays with its lamp; the parts left the copies
    expect(lamps[0].children).toEqual([light]);
    const where = new THREE.Matrix4();
    (shared[0] as THREE.InstancedMesh).getMatrixAt(1, where);
    expect(new THREE.Vector3().setFromMatrixPosition(where).toArray()).toEqual(lamps[1].position.toArray());
  });

  it('merges parts that differ from copy to copy, and leaves alone what moves, is missing or looks different', () => {
    const copy = (h: number, color: number, moves = false) => {
      const g = new THREE.Group();
      const still = new THREE.Mesh(new THREE.BoxGeometry(1, h, 1), lambert());
      const odd = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), lambert(color));
      const mover = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), lambert());
      mover.userData.moves = moves;
      g.add(still, odd, mover);
      return g;
    };
    const a = copy(1, 0x111111, true);
    const b = copy(2, 0x222222);
    b.position.x = 5;
    const c = copy(3, 0x111111);
    c.remove(c.children[2]);
    c.add(new THREE.Group());
    // a piece already without an index merges as well
    (c.children[0] as THREE.Mesh).geometry = (c.children[0] as THREE.Mesh).geometry.toNonIndexed();
    const shared = shareParts([a, b, c]);
    expect(shared).toHaveLength(1);
    expect(shared[0]).not.toBeInstanceOf(THREE.InstancedMesh);
    expect(shared[0].geometry.attributes.position.count).toBe(36 * 3);
    expect(a.children).toHaveLength(2);
    // one copy alone is drawn as it is
    expect(shareParts([copy(1, 0)])).toEqual([]);
  });

  it('merges a building’s pieces painted alike, keeping the named and moving ones', () => {
    const house = new THREE.Group();
    const wall = (color: number) => new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), lambert(color));
    const sign = wall(0x111111);
    sign.name = 'closed-sign';
    const flag = wall(0x222222);
    flag.userData.moves = true;
    const glass = wall(0x333333);
    glass.renderOrder = 2;
    const porch = new THREE.Group();
    const mixed = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), [lambert(), lambert()]);
    porch.add(wall(0x808080), mixed);
    house.add(wall(0x808080), wall(0x808080), wall(0x404040), sign, flag, glass, porch);
    bakeStill(house);
    expect(house.children).toContain(sign);
    expect(house.children).toContain(flag);
    expect(house.children).toContain(glass);
    expect(house.children).toContain(mixed);
    // the three alike walls (one in the porch) in one piece, the darker wall in another
    const keptWhole: THREE.Object3D[] = [sign, flag, glass, mixed];
    const merged = house.children.filter((c) => !keptWhole.includes(c));
    expect(merged).toHaveLength(2);
    expect((merged[0] as THREE.Mesh).geometry.attributes.position.count).toBe(36 * 3);
  });
});

describe('distant props', () => {
  const plain = (kind: 'bench' | 'lamp' | 'crate' | 'trawler' | 'nets' | 'gulls') => makeProp(kind, 1);

  it('lets only still, unlit props of the town file drop to a box', () => {
    expect(farPropEligible('bench', plain('bench'), false)).toBe(true);
    expect(farPropEligible('bench', plain('bench'), true)).toBe(false);
    expect(farPropEligible('nets', plain('nets'), false)).toBe(true);
    expect(farPropEligible('lamp', plain('lamp'), false)).toBe(false);
    expect(farPropEligible('crate', plain('crate'), false)).toBe(false);
    expect(farPropEligible('trawler', plain('trawler'), false)).toBe(false);
    expect(farPropEligible('gulls', plain('gulls'), false)).toBe(false);
  });

  it('keeps a moving, lit or boat prop as it is', () => {
    const made = plain('bench');
    expect(farPropEligible('bench', { ...made, update: () => {} }, false)).toBe(false);
    expect(farPropEligible('bench', { ...made, hull: { length: 4, beam: 1 } }, false)).toBe(false);
    expect(farPropEligible('bench', { ...made, lantern: { mat: new THREE.MeshLambertMaterial(), y: 3 } }, false)).toBe(false);
    expect(farPropEligible('bench', { ...made, beamAt: [0, 0, 0] }, false)).toBe(false);
    expect(farPropEligible('bench', { ...made, windows: [new THREE.MeshLambertMaterial()] }, false)).toBe(false);
    expect(farPropEligible('bench', { ...made, cabins: [new THREE.MeshLambertMaterial()] }, false)).toBe(false);
  });

  it('draws the prop as one box the size of it, in its average colour, casting a shadow', () => {
    const made = plain('bench');
    const box = new THREE.Box3().setFromObject(made.root);
    const size = box.getSize(new THREE.Vector3());
    const far = farProp(made);
    const geo = far.geometry as THREE.BoxGeometry;
    expect(geo.parameters.width).toBeCloseTo(size.x);
    expect(geo.parameters.height).toBeCloseTo(size.y);
    expect(geo.parameters.depth).toBeCloseTo(size.z);
    expect(far.castShadow).toBe(true);
    const colour = (far.material as THREE.MeshLambertMaterial).color;
    expect(colour.getHex()).not.toBe(0);
  });
});
