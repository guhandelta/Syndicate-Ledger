import { describe, expect, it } from 'vitest';
import { makeRng } from '../src/engine/rng';
import {
  allowedTotals, auditNight, checkNight, countNights, deduce, disjointPair, everyRecordNeeded, forgeLine, generateNight, limitsFor, lineHolds, linePool, nudge,
  pickLines, randomNight, ruleOf, startsOf, tryNight, witnessGroups, type NightLine, type NightPuzzle,
} from '../src/engine/nightsBooks';
import { describeLine, tillTotal, truthOf } from '../src/game/nightsBooksText';

const isLatin = (g: number[][]) => g.every((row) => new Set(row).size === g.length) && g.every((_, c) => new Set(g.map((row) => row[c])).size === g.length);

// A fixed 4x4 night: rows are hours, columns clerks, values rooms. Prices 1, 2, 4, 8 make every sum tell its rooms.
const NIGHT = [
  [0, 1, 2, 3],
  [1, 0, 3, 2],
  [2, 3, 0, 1],
  [3, 2, 1, 0],
];
const PRICES = [1, 2, 4, 8];

describe('records as rules', () => {
  it('reads smudged totals: a smudged tens digit keeps the units, a smudged units digit keeps the tens', () => {
    expect(allowedTotals({ total: 14 })).toEqual([14]);
    expect(allowedTotals({ total: 14, smudge: 'tens' })).toEqual([4, 14, 24, 34, 44, 54, 64, 74, 84, 94]);
    expect(allowedTotals({ total: 14, smudge: 'units' })).toEqual([10, 11, 12, 13, 14, 15, 16, 17, 18, 19]);
  });

  it('turns each kind of line into a test on its squares', () => {
    const lines: NightLine[] = [
      { rec: 'door', kind: 'in', hour: 1, clerk: 2, room: 3 },
      { rec: 'door', kind: 'not', hour: 1, clerk: 2, room: 0 },
      { rec: 'till', clerk: 0, from: 0, to: 2, total: 7 },
      { rec: 'till', clerk: 0, from: 0, to: 1, total: 13, smudge: 'tens' },
      { rec: 'slip', kind: 'total', hour: 2, clerks: [0, 3], total: 6 },
      { rec: 'slip', kind: 'goods', hour: 2, clerks: [1, 2], rooms: [0, 3] },
    ];
    for (const l of lines) expect(lineHolds(l, NIGHT, PRICES)).toBe(true);
    expect(ruleOf(lines[2], 4, PRICES).cells).toEqual([0, 4, 8]);
    expect(lineHolds({ rec: 'door', kind: 'in', hour: 1, clerk: 2, room: 2 }, NIGHT, PRICES)).toBe(false);
    expect(lineHolds({ rec: 'door', kind: 'not', hour: 1, clerk: 2, room: 3 }, NIGHT, PRICES)).toBe(false);
    expect(lineHolds({ rec: 'slip', kind: 'goods', hour: 2, clerks: [1, 2], rooms: [0, 1] }, NIGHT, PRICES)).toBe(false);
    expect(lineHolds({ rec: 'slip', kind: 'total', hour: 2, clerks: [0, 3], total: 5 }, NIGHT, PRICES)).toBe(false);
  });
});

describe('deductions and counting', () => {
  it('solves, gets stuck, or finds a contradiction', () => {
    const all: NightLine[] = NIGHT.flatMap((row, h) => row.map((room, clerk) => ({ rec: 'door' as const, kind: 'in' as const, hour: h, clerk, room })));
    expect(deduce(4, PRICES, all).status).toBe('solved');
    expect(deduce(4, PRICES, []).status).toBe('stuck');
    expect(deduce(4, PRICES, [all[0], { rec: 'door', kind: 'in', hour: 0, clerk: 1, room: 0 }]).status).toBe('contradiction');
    // a room shut out of a whole row breaks the row rule
    const shut: NightLine[] = [0, 1, 2, 3].map((clerk) => ({ rec: 'door', kind: 'not', hour: 0, clerk, room: 2 }));
    expect(deduce(4, PRICES, shut).status).toBe('contradiction');
  });

  it('places a room that has one spot left in a row (hidden single) and counts dry rounds', () => {
    const lines: NightLine[] = [0, 1, 2].map((clerk) => ({ rec: 'door', kind: 'not', hour: 0, clerk, room: 3 }));
    const res = deduce(4, PRICES, lines);
    expect(res.cand[3]).toBe(1 << 3);
    expect(res.dry).toBe(1);
  });

  it('continues from a given start', () => {
    const start = new Array(16).fill(15);
    start[0] = 1;
    expect(deduce(4, PRICES, [], start).cand[1]).toBe(14);
  });

  it('counts nights up to a limit', () => {
    expect(countNights(4, PRICES, [])).toBe(2);
    expect(countNights(4, PRICES, [], 5)).toBe(5);
    expect(countNights(4, PRICES, [{ rec: 'door', kind: 'in', hour: 0, clerk: 0, room: 0 }, { rec: 'door', kind: 'in', hour: 0, clerk: 1, room: 0 }])).toBe(0);
  });
});

describe('making a night', () => {
  it('draws Latin squares of every size', () => {
    const rng = makeRng(5);
    for (const n of [3, 4, 5, 6]) expect(isLatin(randomNight(n, rng))).toBe(true);
  });

  it('pools only honest lines, smudged or not', () => {
    const rng = makeRng(9);
    const pool = linePool(NIGHT, [3, 5, 7, 9], rng, true);
    expect(pool.every((l) => lineHolds(l, NIGHT, [3, 5, 7, 9]))).toBe(true);
    expect(pool.some((l) => l.rec === 'till' && l.smudge)).toBe(true);
    expect(linePool(NIGHT, PRICES, rng, false).some((l) => l.rec === 'till' && l.smudge)).toBe(false);
  });

  it('gives up picking when the pool cannot solve the night', () => {
    expect(pickLines(4, PRICES, [], makeRng(1))).toBeNull();
  });

  it('forges a false line of each record that is still possible on its own', () => {
    const rng = makeRng(4);
    for (const rec of ['door', 'till', 'slip'] as const) {
      for (let i = 0; i < 20; i++) {
        const f = forgeLine(rec, NIGHT, PRICES, rng);
        expect(f.rec).toBe(rec);
        expect(lineHolds(f, NIGHT, PRICES)).toBe(false);
        expect(deduce(4, PRICES, [f]).status).not.toBe('contradiction');
      }
    }
  });

  it('finds groups that disprove a forged line, and two that share no line', () => {
    const honest: NightLine[] = [
      { rec: 'door', kind: 'in', hour: 0, clerk: 0, room: 0 },
      { rec: 'slip', kind: 'goods', hour: 0, clerks: [0, 1], rooms: [0, 1] },
      { rec: 'till', clerk: 0, from: 0, to: 1, total: 3 },
    ];
    const forged: NightLine = { rec: 'door', kind: 'in', hour: 0, clerk: 0, room: 2 };
    const groups = witnessGroups(4, PRICES, honest, forged);
    expect(groups).toEqual([[0], [1], [2]]);
    expect(disjointPair(groups)).toEqual([[0], [1]]);
    expect(disjointPair([[0, 1], [1, 2]])).toBeNull();
    expect(witnessGroups(4, PRICES, honest, forged, 1)).toEqual([[0], [1], [2]]);
    // a pair that only clashes together
    const pairOnly: NightLine[] = [
      { rec: 'door', kind: 'not', hour: 0, clerk: 0, room: 1 },
      { rec: 'door', kind: 'not', hour: 0, clerk: 0, room: 3 },
      { rec: 'door', kind: 'not', hour: 0, clerk: 0, room: 0 },
    ];
    const lone: NightLine = { rec: 'door', kind: 'in', hour: 0, clerk: 1, room: 2 };
    expect(witnessGroups(4, PRICES, pairOnly, lone, 2)).toEqual([]);
    expect(witnessGroups(4, PRICES, pairOnly, lone)).toEqual([[0, 1, 2]]);
  });

  it('knows which records give a first room, and whether every record is needed', () => {
    const lines: NightLine[] = [{ rec: 'door', kind: 'in', hour: 0, clerk: 0, room: 0 }, { rec: 'till', clerk: 1, from: 0, to: 1, total: 99 }];
    expect(startsOf(4, PRICES, lines)).toEqual(['door']);
    expect(everyRecordNeeded(4, PRICES, lines)).toBe(false);
  });

  it('throws a draw away when it breaks a cap, and takes the caps it is given', () => {
    expect(tryNight({ size: 5, seed: 1, maxRounds: 0 }, makeRng(1))).toBeNull();
    expect(tryNight({ size: 5, seed: 1, maxDry: -1 }, makeRng(1))).toBeNull();
    // sizes outside the ranks fall back to general caps and line counts
    expect(() => tryNight({ size: 3, seed: 1 }, makeRng(2))).not.toThrow();
    expect(limitsFor(9)).toEqual({ maxRounds: 20, maxDry: 3 });
    expect(limitsFor(5, { maxRounds: 3, maxDry: 0 })).toEqual({ maxRounds: 3, maxDry: 0 });
  });

  it('is the same night for the same seed, and puts the forgery in the record asked for', () => {
    expect(generateNight({ size: 5, seed: 12 })).toEqual(generateNight({ size: 5, seed: 12 }));
    for (const rec of ['door', 'till', 'slip'] as const) {
      const p = generateNight({ size: 4, seed: 3, forgedIn: rec });
      expect(p.lines[p.forged].rec).toBe(rec);
    }
  });
});

describe('every night keeps every promise (many seeds)', () => {
  for (const size of [4, 5, 6]) {
    it(`${size}x${size}: one answer, no guessing, every record needed, the forgery provable, two ways in, under the caps`, () => {
      const seeds = size === 6 ? 25 : 40;
      for (let seed = 1; seed <= seeds; seed++) {
        const p = generateNight({ size, seed });
        expect(auditNight(p), `seed ${seed}`).toEqual([]);
        expect(isLatin(p.answer)).toBe(true);
        expect(new Set(p.prices).size).toBe(size);
        expect(p.stats.starts.length).toBeGreaterThanOrEqual(2);
      }
    });
  }
});

describe('the audit catches broken nights', () => {
  const good = generateNight({ size: 4, seed: 7 });
  const honest = good.lines.filter((_, i) => i !== good.forged);

  it('passes the good one', () => {
    expect(auditNight(good)).toEqual([]);
  });

  it('flags a wrong stored answer and a true "forged" line', () => {
    const swapped = good.answer.map((row) => [...row].reverse());
    expect(auditNight({ ...good, answer: swapped })).toContain('the stored answer is not the night the lines give');
    const trueLine: NightLine = { rec: 'door', kind: 'in', hour: 0, clerk: 0, room: good.answer[0][0] };
    const p: NightPuzzle = { ...good, lines: [...honest, trueLine], forged: honest.length };
    expect(auditNight(p)).toContain('the forged line is true');
  });

  it('flags missing lines: many nights, guessing, a missing record, one way in', () => {
    const p: NightPuzzle = { ...good, lines: [good.lines[good.forged]], forged: 0 };
    const problems = auditNight(p);
    expect(problems).toContain('the honest lines do not fit exactly one night');
    expect(problems).toContain('the honest lines need guessing');
    expect(problems).toContain('a record can be skipped');
    expect(problems).toContain('only one way in');
    expect(problems).toContain('the forgery cannot be pinned without trying lines');
  });

  it('flags nights that are too hard, and honest lines that do not hold', () => {
    expect(auditNight(good, { maxRounds: 0, maxDry: -1 }).some((x) => x.startsWith('too hard'))).toBe(true);
    const bad: NightLine = { rec: 'door', kind: 'not', hour: 0, clerk: 0, room: good.answer[0][0] };
    const p: NightPuzzle = { ...good, lines: [...good.lines, bad] };
    expect(auditNight(p)).toContain('an honest line does not fit the answer');
  });

  it('flags a second line that could be struck instead, and a forged line every night fits', () => {
    const harmless: NightLine = { rec: 'door', kind: 'not', hour: 0, clerk: 0, room: (good.answer[0][0] + 1) % 4 };
    const fits: NightPuzzle = { ...good, lines: [...honest, harmless], forged: honest.length };
    expect(auditNight(fits)).toContain('a night fits every line, forged one included');
    // the forged line and the one honest line it clashes with: striking either one works
    const wrong = (good.answer[0][0] + 1) % 4;
    const only: NightPuzzle = { ...good, lines: [{ rec: 'door', kind: 'in', hour: 0, clerk: 0, room: good.answer[0][0] }, { rec: 'door', kind: 'in', hour: 0, clerk: 0, room: wrong }], forged: 1 };
    expect(auditNight(only).some((x) => x.startsWith('striking line 1'))).toBe(true);
  });
});

describe("the player's side", () => {
  const p = generateNight({ size: 4, seed: 2 });
  const empty = () => p.answer.map((row) => row.map(() => -1));

  it('checks the grid and the struck line', () => {
    expect(checkNight(p, p.answer, p.forged)).toEqual({ solved: true, wrong: 0, empty: 0, forgeryFound: true });
    expect(checkNight(p, p.answer, null).solved).toBe(false);
    const g = empty();
    g[0][0] = (p.answer[0][0] + 1) % 4;
    expect(checkNight(p, g, p.forged)).toEqual({ solved: false, wrong: 1, empty: 15, forgeryFound: true });
  });

  it("gives the partner's nudges: the clash first, then the next square, then nothing", () => {
    expect(nudge(p, empty(), null)).toEqual({ kind: 'clash', lines: p.stats.witnesses.flat() });
    const n = nudge(p, empty(), p.forged);
    expect(n.kind).toBe('square');
    if (n.kind === 'square') expect(n.room).toBe(p.answer[n.hour][n.clerk]);
    expect(nudge(p, p.answer, p.forged)).toEqual({ kind: 'done' });
  });
});

describe('words', () => {
  it('writes each line', () => {
    expect(describeLine({ rec: 'door', kind: 'in', hour: 0, clerk: 0, room: 0 })).toBe("10 PM: Selvi's card opened the Ice store.");
    expect(describeLine({ rec: 'door', kind: 'not', hour: 1, clerk: 1, room: 1 })).toBe("11 PM: Bharath's card was refused at the Net loft.");
    expect(describeLine({ rec: 'till', clerk: 2, from: 0, to: 1, total: 9 })).toBe('Umer rang $9k at 10 PM and 11 PM.');
    expect(describeLine({ rec: 'till', clerk: 3, from: 1, to: 3, total: 17, smudge: 'tens' })).toBe('Thenmozhi rang $▒7k from 11 PM to 1 AM.');
    expect(describeLine({ rec: 'slip', kind: 'total', hour: 2, clerks: [0, 4], total: 8 })).toBe('12 AM cart, loaded by Selvi and Arun: sold for $8k.');
    expect(describeLine({ rec: 'slip', kind: 'goods', hour: 3, clerks: [0, 1, 5], rooms: [0, 2, 5] })).toBe('1 AM cart, loaded by Selvi, Bharath and Sethu: ice, fish and tackle.');
    expect(tillTotal({ total: 17, smudge: 'units' })).toBe('$1▒k');
  });

  it('tells the truth the forged line hid, for every kind of line', () => {
    const base = generateNight({ size: 4, seed: 2 });
    const tell = (line: NightLine) => truthOf({ ...base, lines: [line], forged: 0 });
    const a = base.answer;
    expect(tell({ rec: 'door', kind: 'in', hour: 0, clerk: 0, room: (a[0][0] + 1) % 4 })).toMatch(/^Selvi was really in the .+ at 10 PM, not the .+\.$/);
    expect(tell({ rec: 'till', clerk: 0, from: 0, to: 1, total: 99 })).toBe(`Selvi really rang $${base.prices[a[0][0]] + base.prices[a[1][0]]}k then, not $99k.`);
    expect(tell({ rec: 'slip', kind: 'total', hour: 0, clerks: [0, 1], total: 99 })).toBe(`That cart really sold for $${base.prices[a[0][0]] + base.prices[a[0][1]]}k.`);
    expect(tell({ rec: 'slip', kind: 'goods', hour: 0, clerks: [0, 1], rooms: [a[0][2], a[0][3]] })).toMatch(/^That cart really carried \w+ and \w+\.$/);
    expect(tell({ rec: 'door', kind: 'in', hour: 0, clerk: 0, room: a[0][0] })).toBe('This line is true.');
  });
});
