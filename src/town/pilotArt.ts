import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { ShopFacts } from './shops';
import type { Building, Prop } from './townTypes';

export const PILOT_BUILDING = 'warehouse-9';

type Box = [w: number, h: number, d: number, x: number, y: number, z: number, color: number];

// Bake box positions and colors together so each material needs just one draw.
function boxBatch(boxes: Box[], material: THREE.MeshLambertMaterial): THREE.Mesh {
  const parts = boxes.map(([w, h, d, x, y, z, color]) => {
    const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z);
    const c = new THREE.Color(color);
    const colors = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return g;
  });
  const combined = mergeGeometries(parts)!;
  for (const part of parts) part.dispose();
  return new THREE.Mesh(combined, material);
}

export function warehouseAperture(b: Building, shop: ShopFacts, frontHeight: number) {
  const scale = b.size[0] / shop.width;
  const x = shop.door.x * scale;
  const opening = shop.door.w * scale;
  return { x, opening, left: x - opening / 2, right: x + opening / 2, top: frontHeight - 0.46 };
}

/** Keep the original artwork except where the real recessed bay replaces the printed door. */
export function aperturePanel(w: number, h: number, left: number, right: number, top: number) {
  const rects = [[-w / 2, 0, left, top], [right, 0, w / 2, top], [-w / 2, top, w / 2, h]];
  const pos: number[] = [], uv: number[] = [], indices: number[] = [];
  for (const [x0, y0, x1, y1] of rects) {
    const i = pos.length / 3;
    for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) {
      pos.push(x, y - h / 2, 0);
      uv.push(x / w + 0.5, y / h);
    }
    indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

/** One shallow display bay, not a walkable interior. Local +Z faces the street. */
export function warehouseFront(b: Building, shop: ShopFacts, frontHeight: number) {
  const group = new THREE.Group();
  group.name = 'warehouse-pilot-front';
  const [w, d] = b.size;
  const { x, opening, left, right, top } = warehouseAperture(b, shop, frontHeight);
  const recess = Math.min(1.1, d / 4);
  const wall = 0x9b9389;
  const steel = 0x263a3c;
  const sill = 0x5c5f5d;
  const body = 0x524c46;
  const z = d / 2;
  const boxes: Box[] = [
    [w, frontHeight - 0.08, d - recess, 0, (frontHeight - 0.08) / 2, -recess / 2, body],
    [left + w / 2, frontHeight, 0.20, (left - w / 2) / 2, frontHeight / 2, z - 0.10, wall],
    [w / 2 - right, frontHeight, 0.20, (right + w / 2) / 2, frontHeight / 2, z - 0.10, wall],
    [opening, frontHeight - top, 0.22, x, (frontHeight + top) / 2, z - 0.10, wall],
    [opening, 0.10, recess, x, 0.05, z - recess / 2, sill],
    [opening, 0.07, 0.18, x, top, z - 0.10, steel],
    [opening, 0.14, 0.24, x, top + 0.11, z, steel],
    [opening + 0.12, 0.06, 0.23, x, 0.09, z - 0.02, sill],
    // Raised steel pilasters and the three vertical mullions give the silhouette depth.
    ...[left - 0.075, right + 0.075].map((px): Box => [0.15, top + 0.16, 0.25, px, (top + 0.16) / 2, z - 0.02, steel]),
    ...[left, x, right].map((px): Box => [0.055, top, 0.09, px, top / 2, z - 0.15, steel]),
    [opening, 0.045, 0.09, x, top * 0.66, z - 0.15, steel],
    ...[x - 0.13, x + 0.13].map((px): Box => [0.035, 0.28, 0.07, px, 1.02, z - 0.087, 0xb29a68]),
    // Opaque inner jambs, shelf, and cargo stay visibly behind the glass.
    ...[left, right].map((px): Box => [0.07, top, recess, px, top / 2, z - recess / 2, 0x615747]),
    [opening - 0.43, 0.09, 0.40, x, 0.87, z - recess + 0.24, 0x51473b],
    [0.63, 0.43, 0.34, left + 0.61, 0.32, z - recess + 0.36, 0x876546],
    [0.46, 0.25, 0.31, left + 0.62, 1.04, z - recess + 0.24, 0x785438],
    [0.48, 0.31, 0.32, right - 0.57, 1.065, z - recess + 0.24, 0x96704c],
    [opening - 0.12, top - 0.06, 0.055, x, top / 2, z - recess + 0.06, 0x776049],
    ...[left + 0.19, right - 0.19].map((px): Box => [0.08, top - 0.23, 0.10, px, (top - 0.23) / 2, z - recess + 0.39, 0x342f2b]),
    [opening - 0.43, 0.065, 0.28, x, 1.39, z - recess + 0.24, 0x564838],
    [0.32, 0.23, 0.26, right - 0.54, 1.54, z - recess + 0.27, 0x846a50],
    [0.44, 0.22, 0.24, left + 0.63, 1.53, z - recess + 0.23, 0x716552],
  ];
  group.add(boxBatch(boxes, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })));
  const light = new THREE.MeshLambertMaterial({ color: 0xfbd39f, emissive: 0xffb95d, emissiveIntensity: 0.2, vertexColors: true });
  const glow = boxBatch([
    [0.78, 0.055, 0.10, x, top - 0.17, z - recess + 0.38, 0xffffff],
    [0.20, 0.13, 0.025, left + 0.61, 0.34, z - recess + 0.54, 0xd8c29d],
  ], light);
  group.add(glow);

  const glass = new THREE.MeshBasicMaterial({ color: 0x7cafac, opacity: 0.16, transparent: true, depthWrite: false });
  glass.userData.pilotGlass = true;
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(opening - 0.07, top - 0.11), glass);
  panel.position.set(x, (top + 0.11) / 2, z - 0.18);
  panel.renderOrder = 2;
  group.add(panel);
  if (b.doorSide === 'north') group.rotation.y = Math.PI;
  return { group, light };
}

/** Extra grounding on the existing pilot props; no changes to prop positions or collisions. */
export function pilotDockContact(p: Prop, near: Building) {
  const size = p.kind === 'crate' ? [0.68, 0.48] : p.kind === 'bollard' || p.kind === 'lamp' ? [0.32, 0.32] : null;
  if (!size || (p.y ?? 0) > 0.04 || Math.hypot(p.at[0] - near.at[0], p.at[1] - near.at[1]) > 8) return null;
  const n = 32;
  const rgba = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const r = Math.hypot((2 * x + 1) / n - 1, (2 * y + 1) / n - 1);
      const i = (x + y * n) * 4;
      rgba.set([255, 255, 255, Math.round(95 * (1 - THREE.MathUtils.smoothstep(r, 0.18, 0.93)))], i);
    }
  }
  const map = new THREE.DataTexture(rgba, n, n);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({
    color: 0x120f11, map, transparent: true, depthWrite: false,
  }));
  shade.name = 'pilot-dock-contact';
  shade.rotation.x = -Math.PI / 2;
  shade.position.y = 0.021;
  shade.scale.set(size[0], size[1], 1);
  return shade;
}

/** Brief, eased greeting for Meena's existing rig, not a new animation loader. */
export function meenaGesture(elapsed: number, walk: number) {
  return Math.sin(Math.PI * THREE.MathUtils.clamp(elapsed / 1.5, 0, 1)) * (1 - THREE.MathUtils.clamp(walk, 0, 1));
}
