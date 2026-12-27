import * as THREE from 'three';
import type { Building } from './townTypes';

/**
 * Buildings made as finished 3D models: Guha's .glb from an image-to-3D tool, packed by scripts/pack-buildings.mjs into
 * src/town/buildings/<model>.glb. A building with `model` in town.json is drawn from it instead of a shop sheet.
 */
const files = import.meta.glob<string>('./buildings/*.glb', { eager: true, query: '?url', import: 'default' });

export const BUILDING_MODELS = Object.keys(files).map((f) => f.slice('./buildings/'.length, -'.glb'.length));

export function modelUrl(model: string): string | undefined {
  return files[`./buildings/${model}.glb`];
}

/**
 * How far each model's stone plinth sits below the street, as a share of the model's height: the paving round the
 * building is level with the street, so the plinth under it goes into the ground. Measured as the height of the widest
 * flat faces near the bottom of each model.
 */
const SINK: Record<string, number> = { 'anchor-rooms': 0.14, pharmacy: 0.125, clinic: 0.105, 'dive-shop': 0.095 };

/**
 * Fits a loaded model to its building: as wide as the building (x), centred on its footprint, its front facing the
 * building's door side (the models face +z, which is south), standing on the ground. Returns the model's
 * Lambert materials, the same plain shading the rest of the town uses, so it fades and glows like the other shops.
 */
export function fitModel(model: THREE.Object3D, b: Building): THREE.MeshLambertMaterial[] {
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const k = b.size[0] / size.x;
  const sink = (SINK[String(b.model)] ?? 0.04) * size.y * k;
  model.scale.setScalar(k);
  model.position.set(-((box.min.x + box.max.x) / 2) * k, -box.min.y * k - sink, -((box.min.z + box.max.z) / 2) * k);
  const holder = new THREE.Group();
  holder.add(model);
  if (b.doorSide === 'north') holder.rotation.y = Math.PI;
  const made: THREE.MeshLambertMaterial[] = [];
  model.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const from = mesh.material as THREE.MeshStandardMaterial;
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, map: from.map ?? null, emissiveMap: from.map ?? null, emissive: 0xffd9a0, emissiveIntensity: 0 });
    if (mat.map) {
      mat.map.colorSpace = THREE.SRGBColorSpace;
      mat.map.anisotropy = 8;
    }
    from.dispose();
    mesh.material = mat;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    made.push(mat);
  });
  model.userData.holder = holder;
  return made;
}

