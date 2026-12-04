import { describe, expect, it } from 'vitest';
import type { CaseFile } from '../src/game/caseTypes';
import { buildingOpen, cameraPose, objectKind, rumorFor, dueShots, forward, hourOfDay, inHours, homeName, homeOf, isJoined, nearest, pieceOrder, swapPieces, npcPosition, payoffSpot, validateHomes, npcSpot, shotFocus, shotPose, step, townForRank, validateTown } from '../src/town/townLogic';
import type { CameraSettings, ClueObject, KeepsakeObject, Payoff, RumorSpot, Shot, ToyObject, Town } from '../src/town/townTypes';

const cameras: CameraSettings = {
  wide: { position: [1, 2, 3], target: [4, 5, 6] },
  angled: { height: 10, back: 6 },
  behind: { height: 3, back: 5, lookAhead: 4 },
  talk: { distance: 2, height: 1.6, side: 1 },
};

const baseTown = (): Town => ({
  name: 't',
  bounds: [-10, -10, 10, 10],
  waterline: -8,
  start: { at: [0, 5], heading: 0 },
  buildings: [{ id: 'hall', name: 'Hall', at: [0, 0], size: [4, 4], height: 3, color: '#ffffff', roof: '#000000', doorSide: 'south' }],
  doors: [
    { id: 'd1', at: [5, 5], label: 'One', lead: 'L1' },
    { id: 'd2', at: [-5, 5], label: 'Two', lead: 'L2' },
    { id: 'acc', at: [0, 8], label: 'Accuse', goto: 'accuse' },
  ],
  npcs: [
    { cast: 'a', at: [3, 5] },
    { cast: 'b', at: [-3, 5], untilEvent: 'gone' },
  ],
  props: [],
  cameras,
  moments: { enter: 'wide', explore: 'angled', talk: 'talk' },
  shots: [],
});

const cf = (): CaseFile =>
  ({
    cast: [
      { id: 'a', name: 'Ann' },
      { id: 'b', name: 'Bob' },
    ],
    leads: [
      { id: 'L1', opensAfter: [] },
      { id: 'L2', opensAfter: ['L1'] },
    ],
    events: [{ id: 'gone' }, { id: 'later' }],
  }) as unknown as CaseFile;

const shot = (over: Partial<Shot> = {}): Shot => ({
  id: 's',
  when: { leadOpens: 'L2' },
  focus: { door: 'd1' },
  distance: 5,
  height: 3,
  seconds: 4,
  caption: 'cap',
  ...over,
});

describe('movement edge cases', () => {
  it('pushes out of a box from every side when the centre is inside it', () => {
    const t = baseTown();
    const ends = [
      step(t, [-1.9, 0], 0, 0), // nearest the left wall
      step(t, [1.9, 0], 0, 0), // right
      step(t, [0, -1.9], 0, 0), // top
      step(t, [0, 1.9], 0, 0), // bottom
    ];
    expect(ends[0][0]).toBeLessThan(-2);
    expect(ends[1][0]).toBeGreaterThan(2);
    expect(ends[2][1]).toBeLessThan(-2);
    expect(ends[3][1]).toBeGreaterThan(2);
  });

  it('leaves a person standing exactly on top of you by pushing you away', () => {
    const t = baseTown();
    const [x, z] = step(t, [5, 5], 0, 0, [[5, 5]]);
    expect(Math.hypot(x - 5, z - 5)).toBeGreaterThan(0.9);
  });

  it('points forward by heading', () => {
    const [x, z] = forward(0);
    expect(x).toBeCloseTo(0);
    expect(z).toBeCloseTo(-1);
  });
});

describe('people on paths', () => {
  it('stands still without a path or with a zero-length path', () => {
    expect(npcPosition({ cast: 'a', at: [1, 1] }, 5)).toEqual({ at: [1, 1], moving: false });
    expect(npcPosition({ cast: 'a', at: [1, 1], path: [[1, 1]] }, 5)).toEqual({ at: [1, 1], moving: false });
  });

  it('pauses at each end and walks between', () => {
    const npc = { cast: 'a', at: [0, 0] as [number, number], path: [[10, 0], [10, 10]] as [number, number][] };
    expect(npcPosition(npc, 1).moving).toBe(false); // paused at the start
    expect(npcPosition(npc, 5).moving).toBe(true); // heading out
    expect(npcPosition(npc, 3 + 11 / 1.1).at[1]).toBeCloseTo(1); // on the second leg
    const leg = 20 / 1.1;
    expect(npcPosition(npc, 3 + leg + 1)).toEqual({ at: [10, 10], moving: false }); // paused at the far end
    expect(npcPosition(npc, 3 + leg + 3 + 2).moving).toBe(true); // walking back
    expect(npcPosition(npc, -1).moving).toBe(true);
    // end of the walk back, before the next cycle
    const cycle = 2 * (leg + 3);
    const back = npcPosition(npc, cycle - 0.0001);
    expect(back.at[0]).toBeCloseTo(0, 0);
  });

  it('copes with a path that doubles back on a repeated point', () => {
    const npc = { cast: 'a', at: [0, 0] as [number, number], path: [[0, 0], [4, 0]] as [number, number][] };
    expect(npcPosition(npc, 5).moving).toBe(true);
    expect(npcPosition(npc, 3)).toEqual({ at: [0, 0], moving: true }); // sets off exactly at the end of the pause
  });
});

describe('the town by the clock', () => {
  it('counts the hour of the day and ranges that run past midnight', () => {
    expect(hourOfDay(34)).toBe(10);
    expect(hourOfDay(-2)).toBe(22);
    expect(inHours(9, [[9, 19]])).toBe(true);
    expect(inHours(19, [[9, 19]])).toBe(false);
    expect(inHours(23, [[22, 6]])).toBe(true);
    expect(inHours(3, [[22, 6]])).toBe(true);
    expect(inHours(12, [[22, 6]])).toBe(false);
    expect(inHours(12 + 24, [[22, 6], [10, 14]])).toBe(true);
  });

  it('opens and shuts shops, and is always open with no hours or no clock', () => {
    const hall = baseTown().buildings[0];
    expect(buildingOpen(hall, 3)).toBe(true);
    expect(buildingOpen({ ...hall, hours: [[9, 19]] }, 12)).toBe(true);
    expect(buildingOpen({ ...hall, hours: [[9, 19]] }, 20)).toBe(false);
    expect(buildingOpen({ ...hall, hours: [[9, 19]] }, undefined)).toBe(true);
  });

  it('puts people where their day says, or away', () => {
    const npc = { cast: 'a', at: [1, 1] as [number, number], schedule: [{ hours: [[22, 6]] as [number, number][], away: true as const }, { hours: [[6, 10]] as [number, number][], at: [4, 4] as [number, number], path: [[5, 4]] as [number, number][] }] };
    expect(npcSpot(npc, undefined)).toBe(npc);
    expect(npcSpot(npc, 12)).toBe(npc);
    expect(npcSpot(npc, 23)).toBeNull();
    expect(npcSpot(npc, 8 + 24)).toEqual({ ...npc, at: [4, 4], path: [[5, 4]] });
    expect(npcSpot({ cast: 'b', at: [2, 2] }, 3)).toEqual({ cast: 'b', at: [2, 2] });
  });
});

describe('nearest', () => {
  it('prefers the closest of doors and people, and ignores far ones', () => {
    const t = baseTown();
    const a = t.npcs[0];
    const b = t.npcs[1];
    expect(nearest(t, [50, 50], [])).toBeNull();
    expect(nearest(t, [5, 5], [])).toMatchObject({ kind: 'door' });
    expect(nearest(t, [5, 4], [{ npc: a, at: [5, 4.5] }])).toMatchObject({ kind: 'npc' });
    expect(nearest(t, [5, 4], [{ npc: a, at: [5, 5.5] }])).toMatchObject({ kind: 'door' });
    expect(nearest(t, [5, 4], [{ npc: a, at: [5, 4.5] }, { npc: b, at: [5, 4.2] }])).toMatchObject({ kind: 'npc', npc: b });
    expect(nearest(t, [5, 4], [{ npc: a, at: [5, 4.2] }, { npc: b, at: [5, 4.5] }])).toMatchObject({ kind: 'npc', npc: a });
    expect(nearest(t, [0, 6.5], [])).toMatchObject({ kind: 'door' });
    expect(nearest({ ...t, doors: [{ id: 'x', at: [0, 5.5], label: 'x', goto: 'board' }, { id: 'y', at: [0, 5.1], label: 'y', goto: 'board' }] }, [0, 5], [])).toMatchObject({ door: { id: 'y' } });
  });
});

describe('cameras', () => {
  const player = { x: 0, z: 0, heading: 0 };
  it('has a pose for every kind of view', () => {
    expect(cameraPose('wide', cameras, player)).toEqual({ position: [1, 2, 3], target: [4, 5, 6] });
    expect(cameraPose('angled', cameras, player).position).toEqual([0, 10, 6]);
    expect(cameraPose('behind', cameras, player).position[2]).toBeCloseTo(5);
    expect(cameraPose('talk', cameras, player, [0, -3]).target).toEqual([0.55, 1.35, -3]);
    // talking while standing exactly on the other person must not divide by zero
    expect(cameraPose('talk', cameras, player, [0, 0]).target).toEqual([0, 1.35, 0]);
    // asking for a talk view with nobody to look at falls back to the angled view
    expect(cameraPose('talk', cameras, player)).toEqual(cameraPose('angled', cameras, player));
  });
});

describe('story shots', () => {
  const facts = { solved: ['L1'], open: ['L2'], firedEvents: ['gone'] };
  it('picks due shots by each kind of trigger and skips seen or trigger-less ones', () => {
    const t = baseTown();
    t.shots = [
      shot({ id: 'open', when: { leadOpens: 'L2' } }),
      shot({ id: 'solved', when: { leadSolved: 'L1' } }),
      shot({ id: 'event', when: { event: 'gone' } }),
      shot({ id: 'none', when: {} }),
      shot({ id: 'notyet', when: { leadSolved: 'L2' } }),
    ];
    expect(dueShots(t, facts, []).map((s) => s.id)).toEqual(['open', 'solved', 'event']);
    expect(dueShots(t, facts, ['open']).map((s) => s.id)).toEqual(['solved', 'event']);
    expect(dueShots({ ...t, shots: undefined }, facts, [])).toEqual([]);
  });

  it('finds what a shot looks at', () => {
    const t = baseTown();
    expect(shotFocus(shot({ focus: { door: 'd1' } }), t)).toEqual([5, 5]);
    expect(shotFocus(shot({ focus: { building: 'hall' } }), t)).toEqual([0, 0]);
    expect(shotFocus(shot({ focus: { npc: 'a' } }), t)).toEqual([3, 5]);
    expect(shotFocus(shot({ focus: { npc: 'a' } }), t, [9, 9])).toEqual([9, 9]);
  });

  it('places the camera, with defaults for angle and orbit and a higher look at buildings', () => {
    expect(shotPose(shot(), [0, 0]).position[2]).toBeCloseTo(5);
    expect(shotPose(shot({ angle: 90 }), [0, 0]).position[0]).toBeCloseTo(5);
    expect(shotPose(shot({ orbit: 90 }), [0, 0], 1).position[0]).toBeCloseTo(5);
    expect(shotPose(shot({ focus: { building: 'hall' } }), [0, 0]).target[1]).toBe(2);
    expect(shotPose(shot(), [0, 0]).target[1]).toBe(1.2);
  });
});

describe('a town for a rank story', () => {
  const leads = [{ id: 'J1' }, { id: 'L2' }] as CaseFile['leads'];
  it('points doors at the story\'s leads and drops doors it has no lead for', () => {
    const t = baseTown();
    t.doors[0].leadFor = { junior: 'J1' };
    t.doors.push({ id: 'extra', at: [1, 1], label: 'Extra', leadFor: { junior: 'J9' } });
    const junior = townForRank(t, leads, 'junior');
    expect(junior.doors.map((d) => d.lead ?? d.goto)).toEqual(['J1', 'L2', 'accuse']);
    expect(townForRank(t, leads, 'chief').doors.map((d) => d.lead ?? d.goto)).toEqual(['L2', 'accuse']);
  });
  it('keeps a person out of the towns of ranks they are not listed for', () => {
    const t = baseTown();
    t.npcs[0].ranks = ['chief'];
    expect(townForRank(t, leads, 'junior').npcs.map((n) => n.cast)).not.toContain(t.npcs[0].cast);
    expect(townForRank(t, leads, 'chief').npcs.map((n) => n.cast)).toContain(t.npcs[0].cast);
    expect(townForRank(t, leads, 'chief').npcs).toHaveLength(t.npcs.length);
  });
  it('checks a rank-limited person is listed for a rank and is not the focus of a shot', () => {
    const t = baseTown();
    t.npcs[0].ranks = [];
    expect(validateTown(t, cf())).toContain(`${t.npcs[0].cast} is listed for no rank`);
    t.npcs[0].ranks = ['chief'];
    t.shots = [{ id: 's', when: { event: cf().events[0].id }, focus: { npc: t.npcs[0].cast }, seconds: 3, distance: 3, height: 2, caption: 'c' }];
    expect(validateTown(t, cf()).join()).toContain("who is not in every rank's town");
  });
  it('keeps an unseen person out of the town and does not ask for a figure for them', () => {
    const c = cf();
    (c.cast[1] as { unseen?: boolean }).unseen = true;
    const t = baseTown();
    t.doors[1].lead = 'L2';
    expect(validateTown(t, c)).toContain('Bob is unseen but stands in the town');
    t.npcs = t.npcs.filter((n) => n.cast !== 'b');
    expect(validateTown(t, c)).toEqual([]);
  });
  it('checks that a rank story has a door for each of its leads', () => {
    const c = {
      ...cf(),
      rankStories: { junior: { part: {}, leads: [{ id: 'J1', opensAfter: [] }, { id: 'J2', opensAfter: [] }] } },
    } as unknown as CaseFile;
    const t = baseTown();
    t.doors[0].leadFor = { junior: 'J1' };
    t.doors[1].lead = 'L2';
    expect(validateTown(t, c)).toEqual(['junior story: lead J2 has no door in the town']);
    t.doors[1].leadFor = { junior: 'J2' };
    expect(validateTown(t, c)).toEqual([]);
  });
});

describe('validating a town', () => {
  const ok = () => {
    const t = baseTown();
    t.doors[1].lead = 'L2';
    return t;
  };
  it('accepts a good town', () => {
    expect(validateTown(ok(), cf())).toEqual([]);
  });

  it('finds bad spots, doors, people and cast', () => {
    const t = ok();
    t.start.at = [0, 0]; // inside the hall
    t.doors[0] = { id: 'd1', at: [50, 50], label: 'x', lead: 'L9', goto: 'board' };
    t.doors[2] = { id: 'acc', at: [0, 8], label: 'x' };
    t.npcs = [{ cast: 'zzz', at: [0, -9.5], untilEvent: 'nope', path: [[0, 0]] }];
    const e = validateTown(t, cf());
    expect(e).toEqual(
      expect.arrayContaining([
        'The start point is inside Hall',
        'Door "d1" is off the walkable ground',
        'Door "d1" needs exactly one of lead or goto',
        'Door "d1" opens unknown lead L9',
        'Door "acc" needs exactly one of lead or goto',
        'Lead L1 has no door in the town',
        'No door leads to the accusation',
        'Unknown cast member zzz',
        'zzz leaves on unknown event nope',
        'Ann is not in the town',
        'Bob is not in the town',
      ]),
    );
  });

  it("checks shop hours and people's schedules", () => {
    const t = ok();
    t.buildings[0].hours = [[9, 19], [5, 5], [-1, 25]];
    t.npcs[0].schedule = [
      { hours: [[22, 6]] }, // neither at nor away
      { hours: [[8, 9]], at: [0, 0], away: true }, // both
      { hours: [], at: [3, 5] },
      { hours: [[1, 2]], away: true, path: [[3, 5]] },
      { hours: [[2, 3]], at: [50, 50] },
    ];
    t.shots = [shot({ id: 'sched', when: { leadSolved: 'L1' }, focus: { npc: 'a' } })];
    const e = validateTown(t, cf());
    expect(e).toEqual(
      expect.arrayContaining([
        "Building hall's hours: 5 to 5 is empty",
        "Building hall's hours: -1 to 25 is not within 0 to 24",
        "a's schedule, place 1 needs exactly one of at and away",
        "a's schedule, place 2 needs exactly one of at and away",
        "a's schedule, place 2's spot is inside Hall",
        "a's schedule, place 3 lists no hours",
        "a's schedule, place 4 is away but has a path",
        "a's schedule, place 5's spot is off the walkable ground",
        'Shot "sched" looks at a, who may be away at that hour',
      ]),
    );
  });

  it('checks every shot', () => {
    const t = ok();
    t.npcs[1].untilEvent = 'gone';
    t.shots = [
      shot({ id: 'twice' }),
      shot({ id: 'twice', when: {}, focus: {} }),
      shot({ id: 'badlead', when: { leadOpens: 'L9', leadSolved: 'L8' }, focus: { door: 'zz', building: 'zz' } }),
      shot({ id: 'startopen', when: { leadOpens: 'L1' }, focus: { building: 'zz' } }),
      shot({ id: 'badevent', when: { event: 'zz' }, focus: { npc: 'ghost' } }),
      shot({ id: 'gone', when: { event: 'later' }, focus: { npc: 'b' }, seconds: 1, distance: 1, height: 0, caption: '' }),
      shot({ id: 'fine', when: { leadSolved: 'L1' }, focus: { npc: 'a' } }),
      shot({ id: 'longshot', seconds: 9 }),
      shot({ id: 'nodoor', focus: { door: 'zz' } }),
    ];
    const e = validateTown(t, cf());
    expect(e).toEqual(
      expect.arrayContaining([
        'Shot "twice" is listed twice',
        'Shot "twice" needs exactly one trigger',
        'Shot "twice" needs exactly one thing to look at',
        'Shot "badlead" needs exactly one trigger',
        'Shot "badlead" waits on unknown lead L9',
        'Shot "badlead" waits on unknown lead L8',
        'Shot "startopen" waits for L1 to open, but it is open from the start',
        'Shot "startopen" looks at unknown building zz',
        'Shot "badevent" waits on unknown event zz',
        'Shot "badevent" looks at ghost, who is not in the town',
        'Shot "gone" looks at b, who may have left town by then',
        'Shot "gone" must last 2 to 8 seconds',
        'Shot "gone" has the camera too close or too low',
        'Shot "gone" has no caption',
        'Shot "longshot" must last 2 to 8 seconds',
        'Shot "nodoor" looks at unknown door zz',
      ]),
    );
    expect(e.some((m) => m.includes('"fine"'))).toBe(false);
  });

  it('accepts a town without shots', () => {
    const t = ok();
    delete t.shots;
    expect(validateTown(t, cf())).toEqual([]);
  });
});

describe('clue objects', () => {
  const obj = (over: Partial<ClueObject> = {}): ClueObject => ({ id: 'box', name: 'Box', look: 'cashbox', at: [5, 3], lead: 'L1', front: 'f', back: 'b', note: 'n', ...over });
  const withObject = (o = obj()) => {
    const t = baseTown();
    t.doors[1].lead = 'L2';
    t.objects = [o];
    return t;
  };

  it('is found within reach, and a nearer door wins', () => {
    const t = withObject();
    const near = nearest(t, [5, 4], []);
    expect(near).toMatchObject({ kind: 'object' });
    t.doors[0].at = [5, 3.5];
    expect(nearest(t, [5, 4], [])).toMatchObject({ kind: 'door' });
    expect(nearest(withObject(), [-8, -8], [])).toBeNull();
    const two = withObject();
    two.objects!.push(obj({ id: 'far', at: [5, 4.5] }), obj({ id: 'near', at: [5, 3.9] }));
    expect(nearest(two, [5, 4], [])).toMatchObject({ kind: 'object', object: { id: 'near' } });
  });

  it('stays in a rank\'s town only while its lead has a door there and its rank is listed', () => {
    const leads = [{ id: 'L1' }, { id: 'L2' }] as CaseFile['leads'];
    const t = withObject(obj({ ranks: ['detective'] }));
    expect(townForRank(t, leads, 'detective').objects).toHaveLength(1);
    expect(townForRank(t, leads, 'chief').objects).toHaveLength(0);
    const open = withObject();
    open.doors[0].leadFor = { junior: 'J1' };
    expect(townForRank(open, leads, 'junior').objects).toHaveLength(0);
    expect(townForRank(open, leads, 'chief').objects).toHaveLength(1);
    expect(townForRank(baseTown(), leads, 'chief').objects).toEqual([]);
  });

  it('is checked: ground, look, lead, door, ranks, text and repeated ids', () => {
    const c = cf();
    expect(validateTown(withObject(), c)).toEqual([]);
    const bad = (o: Partial<ClueObject>) => validateTown(withObject(obj(o)), c);
    expect(bad({ at: [0, 0] })).toContain('Object "box" is inside Hall');
    expect(bad({ look: 'vase' as ClueObject['look'] })).toContain('Object "box" has unknown look vase');
    expect(bad({ lead: 'L9' })).toContain('Object "box" belongs to unknown lead L9');
    expect(bad({ ranks: [] })).toContain('Object "box" is listed for no rank');
    expect(bad({ note: '' })).toContain('Object "box" needs a front, a back and a note');
    const lone = withObject(obj({ lead: 'L2' }));
    lone.doors[1].lead = undefined;
    lone.doors[1].goto = 'board';
    expect(validateTown(lone, c).join()).toContain('Object "box" belongs to lead L2, which has no door in the town');
    const twice = withObject();
    twice.objects!.push(obj());
    expect(validateTown(twice, c)).toContain('Object "box" is listed twice');
  });
});

describe('toys and rumor spots', () => {
  const toy = (over: Partial<ToyObject> = {}): ToyObject => ({ kind: 'toy', id: 'bell', name: 'Bell', look: 'bell', cue: 'bell', at: [5, 3], line: 'Ding.', ...over });
  const spot = (over: Partial<RumorSpot> = {}): RumorSpot => ({ kind: 'rumor', id: 'talk', name: 'Talkers', event: 'e1', at: [-5, 3], scene: 'Two people talk.', ...over });
  const withObjects = (...o: (ToyObject | RumorSpot)[]) => {
    const t = baseTown();
    t.doors[1].lead = 'L2';
    t.objects = o;
    return t;
  };
  const c = () => ({ ...cf(), events: [{ id: 'gone' }, { id: 'e1', rumor: 'Something is coming.' }, { id: 'e2', ifFlag: 'f', rumor: 'Hidden.' }] }) as unknown as CaseFile;

  it('names its kind, a clue object when it says none', () => {
    expect(objectKind(toy())).toBe('toy');
    expect(objectKind(spot())).toBe('rumor');
    expect(objectKind({ id: 'x', name: 'X', look: 'tag', at: [0, 0], lead: 'L1', front: 'f', back: 'b', note: 'n' })).toBe('clue');
  });

  it('is found within reach like a clue object', () => {
    expect(nearest(withObjects(toy()), [5, 4], [])).toMatchObject({ kind: 'object', object: { id: 'bell' } });
  });

  it('is in every rank\'s town without needing a door, unless limited to ranks', () => {
    const leads = [{ id: 'L1' }, { id: 'L2' }] as CaseFile['leads'];
    const t = withObjects(toy(), spot({ ranks: ['detective'] }));
    expect(townForRank(t, leads, 'junior').objects!.map((o) => o.id)).toEqual(['bell']);
    expect(townForRank(t, leads, 'detective').objects!.map((o) => o.id)).toEqual(['bell', 'talk']);
  });

  it('talks of the rank story\'s own event, and is left out where the story has none', () => {
    const leads = [{ id: 'L1' }, { id: 'L2' }] as CaseFile['leads'];
    const t = withObjects(spot({ eventFor: { chief: 'e9' } }));
    const events = (r: 'detective' | 'chief', ids?: string[]) => (townForRank(t, leads, r, ids).objects![0] as RumorSpot | undefined)?.event;
    expect(events('detective', ['e1'])).toBe('e1');
    expect(events('chief', ['e9'])).toBe('e9');
    expect(townForRank(t, leads, 'chief', ['e1']).objects).toEqual([]);
    expect(events('chief')).toBe('e9');
  });

  it('says only what the case board would say: nothing with no clock, after the event, or when the rank hides it', () => {
    const k = c();
    const on = { clock: 'normal', events: 'rumors' };
    expect(rumorFor(k, [], on, 'e1')).toBe('Something is coming.');
    expect(rumorFor(k, ['e1'], on, 'e1')).toBeNull();
    expect(rumorFor(k, [], { clock: 'off', events: 'hints' }, 'e1')).toBeNull();
    expect(rumorFor(k, [], on, 'e2')).toBe('Hidden.');
    expect(rumorFor(k, [], { clock: 'normal', events: 'some-hidden' }, 'e2')).toBeNull();
    expect(rumorFor(k, [], on, 'nope')).toBeNull();
  });

  it('is checked: look, sound, line, event and scene', () => {
    expect(validateTown(withObjects(toy(), spot()), c())).toEqual([]);
    const bad = (o: ToyObject | RumorSpot) => validateTown(withObjects(o), c());
    expect(bad(toy({ look: 'drum' as ToyObject['look'] }))).toContain('Object "bell" has unknown look drum');
    expect(bad(toy({ cue: 'boom' as ToyObject['cue'] }))).toContain('Object "bell" makes unknown sound boom');
    expect(bad(toy({ line: '' }))).toContain('Object "bell" needs a line');
    expect(bad(spot({ event: 'zzz' }))).toContain('Object "talk" carries the rumor of unknown event zzz');
    expect(bad(spot({ eventFor: { chief: 'yyy' } }))).toContain('Object "talk" carries the rumor of unknown event yyy');
    const own = { ...c(), rankStories: { chief: { events: [{ id: 'chiefOnly' }] } } } as unknown as CaseFile;
    expect(validateTown(withObjects(spot({ eventFor: { chief: 'chiefOnly' } })), own)).toEqual([]);
    expect(bad(spot({ scene: '' }))).toContain('Object "talk" needs a scene');
    expect(bad({ ...toy(), kind: 'pet' } as unknown as ToyObject)).toContain('Object "bell" has unknown kind pet');
  });
});

describe('payoffs', () => {
  const pay = (over: Partial<Payoff> = {}): Payoff => ({ id: 'p1', door: 'd1', look: 'seal', caption: 'Sealed.', ...over });
  const withPayoffs = (...p: Payoff[]) => ({ ...baseTown(), payoffs: p });
  const leads = [{ id: 'L1' }, { id: 'L2' }] as unknown as CaseFile['leads'];

  it('stands beside its door', () => {
    expect(payoffSpot([5, 5])).toEqual([6.4, 5.6]);
    expect(payoffSpot([5, 5], [-1, 0])).toEqual([4, 5]);
  });

  it('is resolved per rank: lead and spot filled in, and dropped with no lead or a different rank', () => {
    const t = withPayoffs(pay(), pay({ id: 'p2', door: 'd2', offset: [-1, 0], ranks: ['chief'] }), pay({ id: 'p3', door: 'acc' }));
    const got = townForRank(t, leads, 'detective').payoffs!;
    expect(got.map((p) => p.id)).toEqual(['p1']);
    expect(got[0]).toMatchObject({ lead: 'L1', at: [6.4, 5.6] });
    expect(townForRank(t, leads, 'chief').payoffs!.map((p) => p.id)).toEqual(['p1', 'p2']);
    expect(townForRank(baseTown(), leads, 'detective').payoffs).toEqual([]);
  });

  it('is checked: door, look, ranks, caption and free ground', () => {
    const bad = (...p: Payoff[]) => validateTown(withPayoffs(...p), cf());
    expect(bad(pay())).toEqual([]);
    expect(bad(pay(), pay())).toContain('Payoff "p1" is listed twice');
    expect(bad(pay({ door: 'zz' }))).toContain('Payoff "p1" stands beside unknown door zz');
    expect(bad(pay({ door: 'acc' }))).toContain('Payoff "p1" stands beside door acc, which opens no lead');
    expect(bad(pay({ look: 'flag' as Payoff['look'] }))).toContain('Payoff "p1" has unknown look flag');
    expect(bad(pay({ ranks: [] }))).toContain('Payoff "p1" is listed for no rank');
    expect(bad(pay({ caption: '' }))).toContain('Payoff "p1" needs a caption');
    expect(bad(pay({ offset: [-5, 5] })).join()).toContain('Payoff "p1"');
  });
});

describe('where a puzzle comes from', () => {
  const lead = (id: string, over: Record<string, unknown> = {}) => ({ id, opensAfter: [], ...over }) as unknown as CaseFile['leads'][number];
  const obj = (over: Partial<ClueObject> = {}): ClueObject => ({ id: 'box', name: 'The box', look: 'cashbox', at: [5, 3], lead: 'L1', front: 'f', back: 'b', note: 'n', ...over });
  const world = (...o: ClueObject[]) => ({ ...baseTown(), objects: o });

  it('is the lead\'s own home, or the home of the lead a step belongs to', () => {
    const leads = [lead('L1', { home: 'box' }), lead('L1a', { stageOf: 'L1' }), lead('L1b', { stageOf: 'L1', home: 'hall' }), lead('L9', { stageOf: 'none' }), lead('L2')];
    expect(leads.map((l) => homeOf(leads, l))).toEqual(['box', 'box', 'hall', undefined, undefined]);
  });

  it('names an object (never a decoy), a door or a building', () => {
    const t = world(obj(), obj({ id: 'fake', name: 'A fake', decoy: true }));
    expect(homeName(t, 'box')).toBe('The box');
    expect(homeName(t, 'fake')).toBeUndefined();
    expect(homeName(t, 'd1')).toBe('One');
    expect(homeName(t, 'hall')).toBe('Hall');
    expect(homeName(t, 'nowhere')).toBeUndefined();
    expect(homeName(baseTown(), 'd2')).toBe('Two');
  });

  it('is checked for every puzzle in every rank', () => {
    const t = world(obj());
    const c = (leads: CaseFile['leads']) => ({ ...cf(), leads }) as CaseFile;
    expect(validateHomes(t, c([lead('L1', { home: 'box' }), lead('L1a', { stageOf: 'L1' })]))).toEqual([]);
    expect(validateHomes(t, c([lead('L1')])).slice(0, 2)).toEqual(['junior: puzzle L1 names no home', 'detective: puzzle L1 names no home']);
    expect(validateHomes(t, c([lead('L1', { home: 'zzz' })]))[0]).toBe('junior: puzzle L1 comes from zzz, which is not in that rank\'s town');
    expect(validateHomes(world(obj({ decoy: true })), c([lead('L1', { home: 'box' })]))[0]).toContain('comes from box');
  });
});

describe('torn pieces and keepsakes', () => {
  const clue = (over: Partial<ClueObject> = {}): ClueObject => ({ id: 'scrap', name: 'A scrap', look: 'tag', at: [5, 3], lead: 'L1', front: 'f', back: 'b', note: 'n', ...over });
  const keep = (over: Partial<KeepsakeObject> = {}): KeepsakeObject => ({ kind: 'keepsake', id: 'feather', name: 'A feather', look: 'feather', at: [-5, 3], line: 'Soft.', ...over });
  const world = (...o: (ClueObject | KeepsakeObject)[]) => ({ ...baseTown(), objects: o });

  it('lays pieces out shuffled, never already right, and the same every time', () => {
    for (const id of ['a', 'scrap', 'j-gazette-scraps', 'c-berth-book', 'zzz']) {
      for (const n of [2, 3, 4]) {
        const order = pieceOrder(id, n);
        expect([...order].sort()).toEqual(Array.from({ length: n }, (_, i) => i));
        expect(isJoined(order)).toBe(false);
        expect(pieceOrder(id, n)).toEqual(order);
      }
    }
  });

  it('swaps two places and knows when the order reads right', () => {
    expect(swapPieces([2, 0, 1], 0, 1)).toEqual([0, 2, 1]);
    expect(swapPieces(swapPieces([2, 0, 1], 0, 1), 1, 2)).toEqual([0, 1, 2]);
    expect(isJoined([0, 1, 2])).toBe(true);
    expect(isJoined([1, 0, 2])).toBe(false);
  });

  it('keeps a pocketed keepsake out of reach', () => {
    const t = world(keep());
    const at = [-5, 3] as [number, number];
    expect(nearest(t, at, [])).toMatchObject({ kind: 'object' });
    expect(nearest(t, at, [], new Set(['feather']))?.kind).not.toBe('object');
  });

  it('is kept in every rank', () => {
    const t = world(keep(), keep({ id: 'f2', ranks: ['chief'] }));
    expect(townForRank(t, [{ id: 'L1' }, { id: 'L2' }] as unknown as CaseFile['leads'], 'junior').objects!.map((o) => o.id)).toEqual(['feather']);
  });

  it('is checked: keepsake look and line, and pieces with a joined line', () => {
    const bad = (o: ClueObject | KeepsakeObject) => validateTown(world(o), c2());
    expect(validateTown(world(keep(), clue({ pieces: ['a', 'b'], joined: 'ab' })), c2())).toEqual([]);
    expect(bad(keep({ look: 'sock' as KeepsakeObject['look'] }))).toContain('Object "feather" has unknown look sock');
    expect(bad(keep({ line: '' }))).toContain('Object "feather" needs a line');
    expect(bad(clue({ pieces: ['a'], joined: 'a' }))).toContain('Object "scrap" needs 2 to 4 pieces that each say something');
    expect(bad(clue({ pieces: ['a', 'b', 'c', 'd', 'e'], joined: 'x' }))).toContain('Object "scrap" needs 2 to 4 pieces that each say something');
    expect(bad(clue({ pieces: ['a', ''], joined: 'x' }))).toContain('Object "scrap" needs 2 to 4 pieces that each say something');
    expect(bad(clue({ pieces: ['a', 'b'] }))).toContain('Object "scrap" needs both pieces and a joined line, or neither');
    expect(bad(clue({ joined: 'x' }))).toContain('Object "scrap" needs both pieces and a joined line, or neither');
  });
  const c2 = () => ({ ...cf(), events: [{ id: 'gone' }] }) as unknown as CaseFile;
});
