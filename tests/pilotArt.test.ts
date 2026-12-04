import { describe, expect, it } from 'vitest';
import { Box3, Mesh, Vector3 } from 'three';
import town from '../cases/case-01-harbor-ledger/town.json';
import warehouse from '../src/town/shops/warehouse.json';
import { aperturePanel, meenaGesture, pilotDockContact, warehouseFront } from '../src/town/pilotArt';
import type { ShopFacts } from '../src/town/shops';
import type { Town } from '../src/town/townTypes';

const data = town as unknown as Town;
const building = data.buildings.find((b) => b.id === 'warehouse-9')!;

describe('Port Calder graphics pilot', () => {
  it('keeps the Warehouse 9 display inside the frontage and adds depth with three batches', () => {
    const art = warehouseFront(building, warehouse as ShopFacts, 2.704);
    const visible = new Box3().setFromObject(art.group);
    expect(art.group.children).toHaveLength(3);
    expect(art.group.children.every((o) => o instanceof Mesh)).toBe(true);
    expect(visible.min.y).toBeCloseTo(0);
    expect(visible.getSize(new Vector3()).x).toBeCloseTo(building.size[0]);
    expect(visible.min.z).toBeCloseTo(-building.size[1] / 2);
    expect(visible.max.z).toBeGreaterThan(building.size[1] / 2);
    expect(art.light.emissiveIntensity).toBeGreaterThan(0);
  });

  it('turns the frontage around for a north-facing door', () => {
    const north = warehouseFront({ ...building, doorSide: 'north' }, warehouse as ShopFacts, 2.704);
    expect(north.group.rotation.y).toBeCloseTo(Math.PI);
    expect(warehouseFront({ ...building, doorSide: 'south' }, warehouse as ShopFacts, 2.704).group.rotation.y).toBe(0);
  });

  it('preserves the artwork UVs and leaves the doorway unfilled at street level', () => {
    const panel = aperturePanel(6.8, 4.12, -1.45, 1.62, 2.24);
    const { position, uv } = panel.attributes;
    expect(panel.index?.count).toBe(18);
    for (let i = 0; i < position.count; i++) {
      expect(uv.getX(i)).toBeCloseTo(position.getX(i) / 6.8 + 0.5);
      expect(uv.getY(i)).toBeCloseTo(position.getY(i) / 4.12 + 0.5);
      if (position.getY(i) < 0) expect(Math.abs(position.getX(i))).toBeGreaterThan(1.44);
    }
    panel.dispose();
  });

  it('gives only nearby grounded props contact shadow geometry, without changing their positions', () => {
    const crate = data.props.find((p) => p.kind === 'crate' && p.at[0] === -7.6)!;
    const decals = pilotDockContact(crate, building);
    expect(decals).toBeInstanceOf(Mesh);
    expect(decals?.material.depthWrite).toBe(false);
    expect(crate.at).toEqual([-7.6, -3.3]);
    expect(pilotDockContact({ ...crate, at: [50, 10] }, building)).toBeNull();
    expect(pilotDockContact({ ...crate, y: 0.5 }, building)).toBeNull();
    expect(pilotDockContact({ ...crate, kind: 'gull' }, building)).toBeNull();
    expect(pilotDockContact({ ...crate, kind: 'bollard' }, building)?.scale.x).toBeCloseTo(0.32);
    expect(pilotDockContact({ ...crate, kind: 'lamp' }, building)?.scale.y).toBeCloseTo(0.32);
  });

  it('eases Meena’s greeting up and down and suppresses it at walking pace', () => {
    expect(meenaGesture(0, 0)).toBe(0);
    expect(meenaGesture(0.75, 0)).toBeCloseTo(1);
    expect(meenaGesture(0.75, 1)).toBe(0);
    expect(meenaGesture(1.5, 0)).toBeCloseTo(0);
    expect(meenaGesture(10, 0)).toBeCloseTo(0);
  });
});
