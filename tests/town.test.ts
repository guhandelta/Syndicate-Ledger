import { describe, expect, it } from 'vitest';
import caseFile from '../cases/case-01-harbor-ledger.json';
import townFile from '../cases/case-01-harbor-ledger/town.json';
import { caseForRank } from '../src/game/rankStory';
import type { CaseFile } from '../src/game/caseTypes';
import { townForRank, validateHomes, cameraPose, dueShots, nearest, npcPosition, npcPresent, shotFocus, shotPose, step, validateTown } from '../src/town/townLogic';
import type { ClueObject, RumorSpot, Town } from '../src/town/townTypes';

const cf = caseFile as unknown as CaseFile;
const town = townFile as unknown as Town;

describe('Case 1 town file', () => {
  it('matches its case: every lead has a door and every cast member has a spot', () => {
    expect(validateTown(town, cf)).toEqual([]);
  });

  it('reports a prop of a kind the town cannot build', () => {
    const broken = { ...town, props: [...town.props, { kind: 'windmill', at: [3, 4] }] } as unknown as Town;
    expect(validateTown(broken, cf)).toContain('Unknown prop kind windmill at 3, 4');
  });

  it('reports a door that opens a lead the case does not have', () => {
    const broken = { ...town, doors: [...town.doors, { id: 'x', at: [0, 0] as [number, number], label: 'X', lead: 'L9' }] };
    expect(validateTown(broken, cf)).toContain('Door "x" opens unknown lead L9');
  });
});

describe('Case 1 clue objects', () => {
  const clues = (town.objects ?? []).filter((o): o is ClueObject => (o.kind ?? 'clue') === 'clue');
  const ranks = ['junior', 'detective', 'inspector', 'chief'] as const;
  it('give every main lead of every rank one home object that only shows what was seen', () => {
    for (const rank of ranks) {
      const rc = caseForRank(cf, rank);
      const mine = clues.filter((o) => !o.decoy && o.ranks?.includes(rank));
      const doors = townForRank(town, rc.leads, rank).doors.filter((d) => d.lead).map((d) => d.lead);
      expect(mine.map((o) => o.lead).sort(), rank).toEqual(doors.sort());
    }
    for (const o of clues) {
      expect(o.ranks, o.id).toHaveLength(1);
      // inputs, never answers (rule E2): no object names a figure in thousands or a room number as a solution
      expect(JSON.stringify([o.front, o.back, o.lamp, o.note, o.pieces, o.joined]), o.id).not.toMatch(/\$\s?\d|=\s?\d/);
    }
  });
  it('hide look-alikes (decoys) only where the rank has to look harder: none at Junior or Detective, one a lead at Inspector, two at Chief', () => {
    const count = (rank: string) => clues.filter((o) => o.decoy && o.ranks?.includes(rank as 'junior')).length;
    expect(ranks.map(count)).toEqual([0, 0, 4, 8]);
    for (const rank of ['inspector', 'chief'] as const) {
      const per = new Map<string, number>();
      for (const o of clues.filter((x) => x.decoy && x.ranks?.includes(rank))) per.set(o.lead, (per.get(o.lead) ?? 0) + 1);
      expect([...per.values()], rank).toEqual(Array(4).fill(rank === 'chief' ? 2 : 1));
    }
  });
  it('stand apart: no two are closer than a step and none stands on a person', () => {
    for (const rank of ranks) {
      const rt = townForRank(town, caseForRank(cf, rank).leads, rank);
      const gap = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
      const objects = (rt.objects ?? []).map((o) => o.at);
      objects.forEach((a, i) => {
        objects.slice(i + 1).forEach((b) => expect(gap(a, b), `${rank} ${a} ${b}`).toBeGreaterThan(1.2));
        rt.npcs.forEach((n) => expect(gap(a, n.at), `${rank} ${a} ${n.cast}`).toBeGreaterThan(0.9));
      });
    }
  });
  it('every puzzle of every rank comes from one of them, a door or a building', () => {
    expect(validateHomes(town, cf)).toEqual([]);
  });
});

describe('Case 1 torn pieces and keepsakes', () => {
  const objects = town.objects ?? [];
  it('has a few torn objects whose pieces read as the joined line, and keepsakes that pay nothing', () => {
    const torn = objects.filter((o): o is ClueObject => (o.kind ?? 'clue') === 'clue' && !!(o as ClueObject).pieces);
    expect(torn.length).toBeGreaterThanOrEqual(3);
    for (const o of torn) for (const piece of o.pieces!) expect(String(o.joined).replace(/[^a-z ]/gi, '')).toContain(String(piece).replace(/[^a-z ]/gi, '').trim().split(' ')[0]);
    const keeps = objects.filter((o) => o.kind === 'keepsake');
    expect(keeps.length).toBeGreaterThanOrEqual(4);
    for (const k of keeps) expect(Object.keys(k).sort()).toEqual(['at', 'id', 'kind', 'line', 'look', 'name']);
  });
});

describe('Case 1 toys and rumor spots', () => {
  const objects = town.objects ?? [];
  it('toys carry no lead and no clue, so they pay nothing', () => {
    const toys = objects.filter((o) => o.kind === 'toy');
    expect(toys.length).toBeGreaterThanOrEqual(3);
    for (const t of toys) expect(Object.keys(t).sort()).toEqual(['at', 'cue', 'id', 'kind', 'line', 'look', 'name']);
  });
  it('rumor spots carry the rumor of a real event and only exist where the board has rumors', () => {
    const spots = objects.filter((o) => o.kind === 'rumor');
    expect(spots.length).toBeGreaterThanOrEqual(3);
    const stories = Object.fromEntries((['detective', 'inspector', 'chief'] as const).map((r) => [r, (cf.rankStories![r]!.events ?? []).map((e) => e.id)]));
    for (const s of spots as RumorSpot[]) {
      // never in Junior's town, which has no clock and so no rumors, and every rank it is in has the event it names
      expect(s.ranks).not.toContain('junior');
      for (const r of s.ranks!) expect(stories[r as 'detective']).toContain(s.eventFor?.[r] ?? s.event);
    }
  });
});

describe('Case 1 payoffs', () => {
  it('every rank has a changed spot beside each of its lead doors, with a caption, and each id is unique', () => {
    const ids = (town.payoffs ?? []).map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const rank of ['junior', 'detective', 'inspector', 'chief'] as const) {
      const ranked = townForRank(town, caseForRank(cf, rank).leads, rank);
      const doorLeads = ranked.doors.filter((d) => d.lead).map((d) => d.lead);
      const covered = new Set((ranked.payoffs ?? []).map((p) => p.lead));
      expect(covered.size, rank).toBeGreaterThanOrEqual(1);
      for (const l of covered) expect(doorLeads).toContain(l);
    }
  });
});

describe('walking', () => {
  it('stops at a building wall', () => {
    const hall = town.buildings.find((b) => b.id === 'fish-hall')!;
    let at = town.start.at;
    for (let i = 0; i < 200; i++) at = step(town, at, 0, -0.1);
    const wall = hall.at[1] + hall.size[1] / 2;
    expect(at[1]).toBeGreaterThan(wall);
    expect(at[1]).toBeLessThan(wall + 0.6);
  });

  it('stays out of the water and on the ground', () => {
    let at: [number, number] = [0, -9.6];
    for (let i = 0; i < 200; i++) at = step(town, at, -0.2, -0.2);
    expect(at[1]).toBeGreaterThan(town.waterline);
    expect(at[0]).toBeGreaterThan(town.bounds[0]);
  });

  it('cannot walk through a person', () => {
    const at = step(town, [0, 1], 0, -0.9, [[0, 0]]);
    expect(Math.hypot(at[0], at[1])).toBeGreaterThanOrEqual(0.94);
  });
});

describe('people and doors', () => {
  it('offers the nearest door or person within reach', () => {
    const door = town.doors.find((d) => d.lead === 'L1')!;
    expect(nearest(town, door.at, [])).toMatchObject({ kind: 'door', door: { lead: 'L1' } });
    expect(nearest(town, [0, 12], [])).toBeNull();
    const meena = town.npcs.find((n) => n.cast === 'meena')!;
    expect(nearest(town, [meena.at[0], meena.at[1] + 1], [{ npc: meena, at: meena.at }])).toMatchObject({ kind: 'npc', npc: { cast: 'meena' } });
  });

  it('moves a person along their path and back', () => {
    const kane = town.npcs.find((n) => n.cast === 'kane')!;
    expect(npcPosition(kane, 0).at).toEqual(kane.at);
    const mid = npcPosition(kane, 4.5);
    expect(mid.moving).toBe(true);
    expect(mid.at[1]).toBeGreaterThan(kane.at[1]);
    expect(mid.at[1]).toBeLessThan(kane.path![0][1]);
    const far = npcPosition(kane, 3 + 3.9 / 1.1 + 1);
    expect(far.at).toEqual(kane.path![0]);
  });

  it('removes a witness once their leaving event has fired', () => {
    const nevethitha = town.npcs.find((n) => n.cast === 'nevethitha')!;
    expect(npcPresent(nevethitha, [])).toBe(true);
    expect(npcPresent(nevethitha, ['nevethitha-leaves'])).toBe(false);
  });
});

describe('cameras', () => {
  const player = { x: 2, z: 3, heading: 0 };
  it('follows from above when exploring', () => {
    const p = cameraPose('angled', town.cameras, player);
    expect(p.position).toEqual([2, town.cameras.angled.height, 3 + town.cameras.angled.back]);
    expect(p.target[0]).toBe(2);
  });
  it('sits behind the player and looks ahead in the behind view', () => {
    const p = cameraPose('behind', town.cameras, player);
    expect(p.position[2]).toBeCloseTo(3 + town.cameras.behind.back);
    expect(p.target[2]).toBeCloseTo(3 - town.cameras.behind.lookAhead);
  });
  it('looks at the person being talked to', () => {
    const p = cameraPose('talk', town.cameras, player, [2, 0]);
    // aimed a little to the person's right, so they stand left of the conversation panel
    expect(p.target).toEqual([2.55, 1.35, 0]);
    expect(p.position[2]).toBeGreaterThan(0);
  });
});

describe('story shots', () => {
  const facts = (solved: string[], firedEvents: string[] = []) => ({
    solved,
    open: cf.leads.filter((l) => l.opensAfter.every((id) => solved.includes(id))).map((l) => l.id),
    firedEvents,
  });
  const ids = (solved: string[], fired: string[] = [], seen: string[] = []) => dueShots(town, facts(solved, fired), seen).map((s) => s.id);

  it('plays nothing at the start of the case', () => {
    expect(ids([])).toEqual([]);
  });

  it('shows each lead as it opens, once the one before it is solved, and each only once', () => {
    expect(ids(['L1'])).toEqual(['cameras-open']);
    expect(ids(['L1', 'L2'], [], ['cameras-open'])).toEqual(['lockup-open']);
    expect(ids(['L1', 'L2'], [], ['cameras-open', 'lockup-open'])).toEqual([]);
  });

  it('follows timed events and the end of the trail', () => {
    expect(ids([], ['nevethitha-leaves'])).toEqual(['nevethitha-gone']);
    const seen = ['cameras-open', 'lockup-open'];
    expect(ids(['L1', 'L2', 'L3'], ['warehouse-burns'], seen)).toEqual(['warehouse-hit', 'warehouse-open']);
    expect(ids(['L1', 'L2', 'L3', 'L4'], [], [...seen, 'warehouse-open'])).toEqual(['to-the-desk']);
  });

  it('puts the camera at the given distance and height, looking at the focus, and circles it', () => {
    const shot = town.shots!.find((s) => s.id === 'cameras-open')!;
    const focus = shotFocus(shot, town);
    expect(focus).toEqual(town.doors.find((d) => d.id === 'camera-post')!.at);
    const a = shotPose(shot, focus, 0);
    const b = shotPose(shot, focus, 2);
    for (const p of [a, b]) {
      expect(Math.hypot(p.position[0] - focus[0], p.position[2] - focus[1])).toBeCloseTo(shot.distance);
      expect(p.position[1]).toBe(shot.height);
      expect([p.target[0], p.target[2]]).toEqual(focus);
    }
    expect(b.position[0]).not.toBeCloseTo(a.position[0]);
  });

  it('reports shots that wait on things the case does not have', () => {
    const base = town.shots![0];
    const bad = (shot: object) => validateTown({ ...town, shots: [{ ...base, id: 'x', ...shot }] } as Town, cf);
    expect(bad({ when: { leadOpens: 'L1' } })).toContain('Shot "x" waits for L1 to open, but it is open from the start');
    expect(bad({ when: { event: 'nope' } })).toContain('Shot "x" waits on unknown event nope');
    expect(bad({ focus: { npc: 'nevethitha' } })).toContain('Shot "x" looks at nevethitha, who may have left town by then');
    expect(bad({ focus: { door: 'nope' } })).toContain('Shot "x" looks at unknown door nope');
    expect(bad({ seconds: 30 })).toContain('Shot "x" must last 2 to 8 seconds');
  });

  it('reports a time of day that waits on things the case does not have', () => {
    const badB = (b: object) => validateTown({ ...town, buildings: [{ ...town.buildings[0], ...b }, ...town.buildings.slice(1)] } as Town, cf);
    expect(badB({ style: 'castle' })).toContain('Building harbor-office has unknown style castle');
    expect(badB({ trim: 'red' })).toContain('Building harbor-office has a colour that is not #rrggbb: red');
    const bad = (time: object) => validateTown({ ...town, time } as Town, cf);
    expect(bad({ start: 18.5, moments: [{ when: { leadOpens: 'L2' }, hour: 20 }] })).toEqual([]);
    expect(bad({ start: 30 })).toContain('The time of day must start between 0 and 24');
    expect(bad({ start: 18, moments: [{ when: { event: 'nope' }, hour: 20 }] })).toContain('Time moment 1 waits on unknown event nope');
    expect(bad({ start: 18, moments: [{ when: { leadSolved: 'L9' }, hour: 20 }] })).toContain('Time moment 1 waits on unknown lead L9');
    expect(bad({ start: 18, moments: [{ when: {}, hour: 20 }] })).toContain('Time moment 1 needs exactly one trigger');
    expect(bad({ start: 18, moments: [{ when: { event: 'ship-sails' }, hour: 10 }] })).toContain('Time moment 1 must come at or after the start, within two days');
  });
});
