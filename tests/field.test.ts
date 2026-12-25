import { describe, expect, it } from 'vitest';
import { carryMatters, generateDecode, verifyDecode } from '../src/engine/decode';
import { burnRig, crossingMinutes, escortMinutes, FIELD_VARIANTS, fieldLines, informantWorlds, safeRuleHolds, shortName, solveField, sweepPlacements, type FuseData, type InformantsData, type SweepData } from '../src/engine/field';
import { buildRank, dressDecode } from '../src/game/buildRank';
import type { CaseFile, Lead } from '../src/game/caseTypes';
import type { DecodePuzzle } from '../src/engine/decode';

const CAST = ['Silas Crane', '"Tip" Callahan', 'Sgt. Devaraj Kumar', 'Kane Hollis', 'Vex Lorne'];

describe('the field-work puzzles', () => {
  it('are the five new decode variants', () => {
    expect(FIELD_VARIANTS).toEqual(['safe', 'informants', 'crossing', 'fuse', 'sweep']);
  });

  it('every one verifies at every level, with and without the story\'s people', () => {
    for (const variant of FIELD_VARIANTS) for (let level = 1; level <= 4; level++) for (let seed = 1; seed <= 12; seed++) {
      const p = generateDecode({ variant, level, seed, names: seed % 2 ? CAST : undefined });
      expect(verifyDecode(p), `${variant} ${level} ${seed}`).toBe(true);
    }
  });
});

describe('the safe lock', () => {
  it('keeps every rule, and only one code does', () => {
    for (let level = 1; level <= 4; level++) for (let seed = 1; seed <= 10; seed++) {
      const p = generateDecode({ variant: 'safe', level, seed });
      if (p.data.variant !== 'safe') throw new Error('x');
      const code = [...p.answer].map(Number);
      expect(new Set(code).size).toBe(code.length);
      expect(p.data.rules.every((r) => safeRuleHolds(r, code))).toBe(true);
      expect(p.data.rules.length).toBeGreaterThanOrEqual(4);
      // every rule after the two carried ones does work: drop it and more than one code fits
      for (let x = 2; x < p.data.rules.length; x++) expect(solveField({ ...p.data, rules: p.data.rules.filter((_, y) => y !== x) })).toBe('');
    }
  });
  it('gets longer with level, and divisibility shows up from Inspector', () => {
    expect([1, 2, 3, 4].map((level) => generateDecode({ variant: 'safe', level, seed: 3 }).answer.length)).toEqual([4, 4, 5, 6]);
    const kinds = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const p = generateDecode({ variant: 'safe', level: 4, seed });
      if (p.data.variant === 'safe') p.data.rules.forEach((r) => kinds.add(r.kind));
    }
    expect(kinds.has('divides')).toBe(true);
  });
  it('takes two carried numbers, and both matter', () => {
    const p = generateDecode({ variant: 'safe', level: 2, seed: 3, carry: [4, 7] });
    expect(p.answer[0]).toBe('4');
    expect(p.answer.at(-1)).toBe('1');
    expect(p.exhibits[0].lines.join(' ')).toContain('‹1›');
    expect(verifyDecode(p)).toBe(true);
    expect(carryMatters(p)).toBe(true);
    expect(verifyDecode({ ...p, carry: [5, 7] })).toBe(false);
  });
  it('gives no answer for a length it cannot hold', () => {
    expect(solveField({ variant: 'safe', length: 2, rules: [] })).toBe('');
  });
});

describe('the informants', () => {
  const d: InformantsData = {
    variant: 'informants',
    names: ['Kane Hollis', 'Vex Lorne', '"Tip" Callahan'],
    // Kane: Vex did it. Vex: I did not do it. Tip: Kane is crooked. One is crooked.
    lines: [[{ kind: 'did', who: 1 }], [{ kind: 'didnt', who: 1 }], [{ kind: 'is', who: 0, type: 'crooked' }]],
    crookedCount: 1,
    twoFaced: false,
  };
  it('finds the one culprit every fitting sorting points at', () => {
    // if Kane is crooked, Vex and Tip are straight: Vex did not do it, Tip is right; culprit is Kane or Tip
    expect(new Set(informantWorlds(d).map((w) => w.culprit)).size).toBeGreaterThan(1);
    expect(solveField(d)).toBe('');
    // Kane: Vex did it. Vex: I did it. Tip: Kane is crooked. Only Tip can be the crooked one, so Vex did it
    expect(solveField({ ...d, lines: [[{ kind: 'did', who: 1 }], [{ kind: 'did', who: 1 }], [{ kind: 'is', who: 0, type: 'crooked' }]] })).toBe('VEX');
  });
  it('words a line about the speaker as "I", and drops quote marks from names', () => {
    const lines = fieldLines({ ...d, lines: [[{ kind: 'did', who: 0 }], [{ kind: 'same', who: 2 }], [{ kind: 'is', who: 1, type: 'straight' }]] });
    expect(lines).toEqual(['Kane Hollis: "I did it."', 'Vex Lorne: "Tip Callahan and I are the same kind."', 'Tip Callahan: "Vex Lorne is straight with you."']);
  });
  it('answers with a short name the player can type', () => {
    expect(CAST.map(shortName)).toEqual(['SILAS', 'TIP', 'DEVARAJ', 'KANE', 'VEX']);
    expect(shortName('Officer')).toBe('OFFICER');
    // two people with one short name, or a name with no letters, are never both used
    const p = generateDecode({ variant: 'informants', level: 4, seed: 2, names: ['Kane Hollis', 'Kane Rao', '""', ...CAST] });
    if (p.data.variant !== 'informants') throw new Error('x');
    expect(new Set(p.data.names.map(shortName)).size).toBe(5);
    for (let level = 1; level <= 4; level++) for (let seed = 1; seed <= 10; seed++) {
      const p = generateDecode({ variant: 'informants', level, seed, names: CAST });
      expect(CAST.map(shortName)).toContain(p.answer);
    }
  });
  it('has a two-faced informant from Inspector up', () => {
    expect(generateDecode({ variant: 'informants', level: 2, seed: 1 }).exhibits[1].lines.join(' ')).not.toContain('two-faced');
    expect(generateDecode({ variant: 'informants', level: 3, seed: 1 }).exhibits[1].lines.join(' ')).toContain('two-faced');
  });
});

describe('the gangway crossing', () => {
  it('knows the classic answers', () => {
    expect(crossingMinutes([1, 2, 5, 10])).toBe(17);
    expect(escortMinutes([1, 2, 5, 10])).toBe(19);
    expect(crossingMinutes([1, 2, 3])).toBe(6);
  });
  it('from Inspector up, sending the fastest back each time is a trap', () => {
    for (let level = 3; level <= 4; level++) for (let seed = 1; seed <= 15; seed++) {
      const p = generateDecode({ variant: 'crossing', level, seed });
      if (p.data.variant !== 'crossing') throw new Error('x');
      expect(Number(p.answer)).toBeLessThan(escortMinutes(p.data.crew.map((c) => c.minutes)));
    }
  });
  it('takes two carried crossing times, and both matter', () => {
    const p = generateDecode({ variant: 'crossing', level: 3, seed: 3, carry: [2, 1] });
    expect(verifyDecode(p)).toBe(true);
    expect(carryMatters(p)).toBe(true);
  });
  it('gives no answer for a crew too small or a time of 0', () => {
    expect(solveField({ variant: 'crossing', crew: [{ name: 'A', minutes: 1 }, { name: 'B', minutes: 2 }] })).toBe('');
    expect(solveField({ variant: 'crossing', crew: [{ name: 'A', minutes: 0 }, { name: 'B', minutes: 2 }, { name: 'C', minutes: 3 }] })).toBe('');
  });
});

describe('the fire fuse', () => {
  const base: FuseData = {
    variant: 'fuse',
    lit: 23 * 60 + 40,
    fuses: [{ name: 'A', minutes: 60 }, { name: 'B', minutes: 60 }],
    steps: [{ after: null, light: [{ fuse: 0, ends: 2 }, { fuse: 1, ends: 1 }] }, { after: 0, light: [{ fuse: 1, ends: 1 }] }],
    last: 1,
  };
  it('burns the classic 45-minute rig, and the clock wraps past midnight', () => {
    expect(burnRig(base)).toEqual([30, 45]);
    expect(solveField(base)).toBe('0025');
  });
  it('gives no answer for a rig that lights a lit end, never lights a fuse, or burns a part-minute', () => {
    expect(solveField({ ...base, steps: [{ after: null, light: [{ fuse: 0, ends: 2 }, { fuse: 0, ends: 1 }] }] })).toBe('');
    expect(solveField({ ...base, fuses: [...base.fuses, { name: 'C', minutes: 20 }] })).toBe('');
    expect(solveField({ ...base, fuses: [{ name: 'A', minutes: 61 }, base.fuses[1]] })).toBe('');
    expect(solveField({ ...base, steps: [base.steps[0], { after: 0, light: [{ fuse: 1, ends: 2 }] }] })).toBe('');
  });
});

describe('the crate sweep', () => {
  it('finds the one placement the tags allow', () => {
    const d: SweepData = { variant: 'sweep', rows: 2, cols: 3, tags: [1, null, 1, 1, 1, 1], total: 1 };
    expect(solveField(d)).toBe('A2');
    expect(sweepPlacements({ variant: 'sweep', rows: 1, cols: 3, tags: [null, 1, null], total: 1 }).length).toBe(2);
    expect(solveField({ variant: 'sweep', rows: 1, cols: 3, tags: [null, 1, null], total: 1 })).toBe('');
  });
  it('leaves crates shut that the player must reason about', () => {
    for (let level = 1; level <= 4; level++) {
      const p = generateDecode({ variant: 'sweep', level, seed: 4 });
      if (p.data.variant !== 'sweep') throw new Error('x');
      const shut = p.data.tags.filter((t) => t === null).length;
      expect(shut).toBeGreaterThan(p.data.total);
    }
  });
});

describe('a field-work lead in a case', () => {
  const lead = (variant: 'informants' | 'crossing', extra: object): Lead =>
    ({ id: 'F1', type: 'decode', decode: { variant, ...extra }, cost: 2, opensAfter: [], title: 'F1', intro: '', columns: [], rows: [], speakers: [], liars: { junior: [], detective: [], inspector: [], chief: [] }, fact: '' }) as unknown as Lead;
  const caseWith = (l: Lead) =>
    ({ id: 'field-test', clock: { days: 1, hoursPerDay: 12 }, unit: '$#', events: [], offers: [], endings: [], cast: CAST.map((name, i) => ({ id: `p${i}`, name })), leads: [l] }) as unknown as CaseFile;

  it('draws its people from the cast and is worded as the story moment', () => {
    const cf = caseWith(lead('informants', { people: ['p0', 'p1', 'p2', 'p3', 'p4'], scene: { titles: ['What the dockside said'], question: 'Who leaked the duty roster? Type the name.' } }));
    for (const preset of ['junior', 'detective', 'inspector', 'chief'] as const) {
      const p = buildRank(cf, preset)[`F1:${preset}`] as DecodePuzzle;
      expect(p.exhibits[0].title).toBe('What the dockside said');
      expect(p.question).toBe('Who leaked the duty roster? Type the name.');
      expect(CAST.map(shortName)).toContain(p.answer);
      expect(verifyDecode(p)).toBe(true);
    }
  });
  it('a crossing names the crew from the cast', () => {
    const cf = caseWith(lead('crossing', { people: ['p0', 'p3', 'p4'] }));
    const p = buildRank(cf, 'junior')['F1:junior'] as DecodePuzzle;
    expect(p.exhibits[0].lines.every((l) => /^(Silas Crane|Kane Hollis|Vex Lorne) crosses/.test(l))).toBe(true);
  });
  it('dressing changes nothing without a scene', () => {
    const p = generateDecode({ variant: 'fuse', level: 2, seed: 1 });
    expect(dressDecode(p)).toBe(p);
    expect(dressDecode(p, { titles: ['Burnt rig'] }).question).toBe(p.question);
  });
});
