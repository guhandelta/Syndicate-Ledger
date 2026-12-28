import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import caseJson from '../cases/case-01-harbor-ledger.json';
import townJson from '../cases/case-01-harbor-ledger/town.json';
import type { CaseFile } from '../src/game/caseTypes';
import { BUILDING_MODELS, fitModel, modelUrl } from '../src/town/modelBuilding';
import { validateTown } from '../src/town/townLogic';
import type { Building, Town } from '../src/town/townTypes';

const town = townJson as unknown as Town;
const models = town.buildings.filter((b) => b.model);

describe('buildings drawn from 3D models', () => {
  it('puts the four new shops in Port Calder, each with its packed model, front on the street line', () => {
    expect(models.map((b) => b.model).sort()).toEqual(['anchor-rooms', 'clinic', 'dive-shop', 'pharmacy']);
    expect([...BUILDING_MODELS].sort()).toEqual(['anchor-rooms', 'clinic', 'dive-shop', 'pharmacy']);
    for (const b of models) {
      expect(modelUrl(b.model!), b.id).toBeTypeOf('string');
      expect(b.trade, b.id).toBeUndefined();
      expect(b.at[1] + b.size[1] / 2, b.id).toBeCloseTo(-4, 1);
      expect(b.at[1] - b.size[1] / 2, b.id).toBeGreaterThan(town.waterline + 0.3);
    }
    expect(models.find((b) => b.id === 'anchor-rooms')!.name).toBe('The Anchor Rooms');
  });

  it('fits a model to its footprint: as wide as the building, centred, standing on the ground', () => {
    const picture = new THREE.Texture();
    const box = new THREE.Mesh(new THREE.BoxGeometry(2, 1.5, 1.6), new THREE.MeshStandardMaterial({ map: picture }));
    box.position.set(0.3, 0.2, -0.1);
    const scene = new THREE.Group();
    scene.add(box);
    const b: Building = { id: 'x', name: 'X', at: [0, 0], size: [6, 4.8], height: 4.5, color: '#888888', roof: '#444444', doorSide: 'south', model: 'pharmacy' };
    const mats = fitModel(scene, b);
    expect(mats).toHaveLength(1);
    expect(mats[0]).toBeInstanceOf(THREE.MeshLambertMaterial);
    // the model's colour picture is kept, and lights it at dusk like a shop's sheet
    expect(mats[0].map).toBe(picture);
    expect(mats[0].emissiveMap).toBe(picture);
    expect(picture.colorSpace).toBe(THREE.SRGBColorSpace);
    const holder = scene.userData.holder as THREE.Object3D;
    holder.updateMatrixWorld(true);
    const fitted = new THREE.Box3().setFromObject(holder);
    expect(fitted.max.x - fitted.min.x).toBeCloseTo(6, 5);
    expect((fitted.max.x + fitted.min.x) / 2).toBeCloseTo(0, 5);
    expect((fitted.max.z + fitted.min.z) / 2).toBeCloseTo(0, 5);
    // the plinth under the paving is sunk below the street (an eighth of the model's height for the pharmacy)
    expect(fitted.min.y).toBeLessThan(0);
    expect(fitted.min.y).toBeCloseTo(-0.125 * 4.5, 5);
    // a north-facing building turns the model round
    const north = new THREE.Group();
    north.add(new THREE.Mesh(new THREE.BoxGeometry(2, 1.5, 1.6), new THREE.MeshStandardMaterial()));
    expect(fitModel(north, { ...b, doorSide: 'north', model: 'unknown' })[0].map).toBeNull();
    expect((north.userData.holder as THREE.Object3D).rotation.y).toBeCloseTo(Math.PI);
  });

  it('checks a model building in the town file', () => {
    const cf = caseJson as unknown as CaseFile;
    const b = models[0];
    const withBuilding = (x: Partial<Building>) => validateTown({ ...town, buildings: [{ ...b, ...x }, ...town.buildings.filter((o) => o !== b)] }, cf);
    expect(withBuilding({})).toEqual([]);
    expect(withBuilding({ trade: 'tea' }).join()).toContain('takes no trade or style');
    expect(withBuilding({ model: 'Bad Name' }).join()).toContain('not lowercase-with-dashes');
  });
});
