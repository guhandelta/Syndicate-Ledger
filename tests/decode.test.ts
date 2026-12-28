import { describe, expect, it } from 'vitest';
import { calcLines, clock, solveCalc, type CalcData } from '../src/engine/calc';
import { countPictures, runsOf } from '../src/engine/grid';
import { oppositeOf, solveConfusion } from '../src/engine/confusion';
import { isNeighbourSwap } from '../src/engine/memory';
import { solveOptical } from '../src/engine/optical';
import { applyStep, genPin, solveProfiling } from '../src/engine/profiling';
import type { Rng } from '../src/engine/rng';
import { carryMatters, carryToken, carrySlots, wordPoolProblem, DECODE_VARIANTS, decodeShift, dialStops, encodeShift, generateDecode, isDecodeCorrect, keypadDigits, moveDate, normalizeAnswer, serialHolds, solveDecode, verifyDecode, type DecodePuzzle } from '../src/engine/decode';

describe('decode rules', () => {
  it('moves a date across month and year ends', () => {
    expect(moveDate(10, 24, 10)).toEqual([11, 3]);
    expect(moveDate(12, 30, 5)).toEqual([1, 4]);
    expect(moveDate(1, 3, -5)).toEqual([12, 29]);
  });
  it('spells names on a phone keypad', () => {
    expect(keypadDigits('KILL')).toBe('5455');
    expect(keypadDigits('JOHN')).toBe('5646');
  });
  it('shifts and unshifts with a repeating key', () => {
    expect(encodeShift('AAAA', [4, 1, 9])).toBe('EBJE');
    expect(decodeShift('EBJE', [4, 1, 9])).toBe('AAAA');
  });
  it('wraps the dial', () => {
    expect(dialStops(60, [{ dir: 'R', steps: 25 }, { dir: 'L', steps: 40 }, { dir: 'R', steps: 15 }])).toEqual([25, 45, 0]);
  });
  it('checks serials by both rules', () => {
    expect(serialHolds('12306', { kind: 'sum', mod: 10 })).toBe(true);
    expect(serialHolds('12307', { kind: 'sum', mod: 10 })).toBe(false);
    expect(serialHolds('10300', { kind: 'weighted', mod: 10 })).toBe(false);
    expect(serialHolds('12384', { kind: 'weighted', mod: 10 })).toBe(true);
  });
  it('normalizes typed answers', () => {
    expect(normalizeAnswer('  anchor,   lantern ')).toBe('ANCHOR LANTERN');
  });
});

describe('every variant at every level', () => {
  for (const variant of DECODE_VARIANTS) {
    it(`${variant}: 60 seeds verify, answers differ, and a wrong answer fails`, () => {
      const answers = new Set<string>();
      const texts = new Set<string>();
      for (let level = 1; level <= 4; level++) {
        for (let seed = 1; seed <= 15; seed++) {
          const p = generateDecode({ variant, level, seed: seed * 7 + level });
          expect(verifyDecode(p)).toBe(true);
          expect(isDecodeCorrect(p, p.answer.toLowerCase())).toBe(true);
          expect(isDecodeCorrect(p, p.answer + 'X')).toBe(false);
          expect(solveDecode(p.data)).toBe(p.answer);
          answers.add(p.answer);
          texts.add(JSON.stringify(p.exhibits));
        }
      }
      expect(answers.size).toBeGreaterThan(variant === 'dice' ? 3 : variant === 'informants' ? 4 : variant === 'kallan' ? 10 : variant === 'thambalam' ? 6 : variant === 'kuzhuu' ? 15 : variant === 'scale' ? 6 : variant === 'receipt' ? 12 : 20);
      expect(texts.size).toBeGreaterThan(55);
    });
    it(`${variant}: the same seed builds the same puzzle`, () => {
      expect(generateDecode({ variant, level: 2, seed: 99 })).toEqual(generateDecode({ variant, level: 2, seed: 99 }));
    });
  }

  it('gets harder with level', () => {
    const len = (v: 'book' | 'dial' | 'check', l: number) => generateDecode({ variant: v, level: l, seed: 5 }).exhibits.flatMap((e) => e.lines).length;
    for (const v of ['book', 'dial', 'check'] as const) expect(len(v, 4)).toBeGreaterThanOrEqual(len(v, 1));
    expect(generateDecode({ variant: 'book', level: 4, seed: 5 }).answer.split(' ').length).toBeGreaterThan(generateDecode({ variant: 'book', level: 1, seed: 5 }).answer.split(' ').length);
  });

  it('clamps an out-of-range level', () => {
    expect(generateDecode({ variant: 'dial', level: 99, seed: 1 }).level).toBe(4);
    expect(generateDecode({ variant: 'dial', level: -3, seed: 1 }).level).toBe(1);
  });
});

describe('verifyDecode rejects bad puzzles', () => {
  const good = (): DecodePuzzle => generateDecode({ variant: 'keypad', level: 2, seed: 3 });
  it('a changed answer', () => {
    expect(verifyDecode({ ...good(), answer: 'NOPE' })).toBe(false);
  });
  it('a variant that disagrees with its data', () => {
    expect(verifyDecode({ ...good(), variant: 'dial' })).toBe(false);
  });
  it('two names that spell the same digits', () => {
    const p = good();
    if (p.data.variant !== 'keypad') throw new Error('x');
    const twin = [...p.data.names, p.answer];
    expect(verifyDecode({ ...p, data: { ...p.data, names: twin } })).toBe(false);
  });
  it('two forged serials', () => {
    const p = generateDecode({ variant: 'check', level: 1, seed: 4 });
    if (p.data.variant !== 'check') throw new Error('x');
    const rule = p.data.rule;
    const real = p.data.serials.filter((s) => serialHolds(s, rule));
    const breakOne = (s: string) => s.slice(0, -1) + ((Number(s.at(-1)) + 1) % 10);
    const serials = [breakOne(real[0]), breakOne(real[1]), ...p.data.serials.filter((s) => s !== real[0] && s !== real[1])];
    expect(verifyDecode({ ...p, data: { ...p.data, serials } })).toBe(false);
  });
  it('exhibits that were not built from the data', () => {
    for (const v of DECODE_VARIANTS) {
      const p = generateDecode({ variant: v, level: 1, seed: 8 });
      expect(verifyDecode({ ...p, exhibits: [{ title: 't', lines: ['nothing here'] }] })).toBe(false);
    }
  });
});

describe('the guess-and-feedback puzzles', () => {
  it('bulls: keeps adding tries until one code is left, and never repeats a digit in the code', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const p = generateDecode({ variant: 'bulls', level: 1 + (seed % 4), seed });
      expect(new Set(p.answer).size).toBe(p.answer.length);
      expect(p.exhibits[0].lines.length).toBeGreaterThanOrEqual(2);
    }
  });
  it('smudge: the PIN uses exactly the smudged keys', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const p = generateDecode({ variant: 'smudge', level: 1 + (seed % 4), seed });
      if (p.data.variant !== 'smudge') throw new Error('x');
      expect([...p.answer].map(Number).sort((a, b) => a - b)).toEqual(p.data.keys);
    }
  });
  it('scale: known-lighter ranks answer with a number, unknown-weight ranks add LIGHTER or HEAVIER', () => {
    expect(generateDecode({ variant: 'scale', level: 1, seed: 3 }).answer).toMatch(/^\d+$/);
    const seen = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) seen.add(generateDecode({ variant: 'scale', level: 3, seed }).answer.split(' ')[1]);
    expect([...seen].sort()).toEqual(['HEAVIER', 'LIGHTER']);
  });
  it('rejects clues that leave several answers or none', () => {
    const p = generateDecode({ variant: 'bulls', level: 2, seed: 4 });
    if (p.data.variant !== 'bulls') throw new Error('x');
    expect(solveDecode({ ...p.data, tries: p.data.tries.slice(0, 1) })).toBe('');
    const s = generateDecode({ variant: 'scale', level: 1, seed: 4 });
    if (s.data.variant !== 'scale') throw new Error('x');
    expect(solveDecode({ ...s.data, weighings: [] })).toBe('');
    const m = generateDecode({ variant: 'smudge', level: 2, seed: 4 });
    if (m.data.variant !== 'smudge') throw new Error('x');
    expect(solveDecode({ ...m.data, facts: [] })).toBe('');
  });
});

describe('the calculation puzzles', () => {
  it('wraps a clock past midnight', () => {
    expect(clock(-15)).toBe('2345');
    expect(clock(1440 + 75)).toBe('0115');
  });
  it('receipt: works the torn price out from the change', () => {
    // subtotal 30 + 10% tax = 33; paid 50, change 17; items 12 + torn + 8 -> torn = 10
    const d: CalcData = { variant: 'receipt', items: [{ name: 'A', price: 12 }, { name: 'B', price: null }, { name: 'C', price: 8 }], rate: 10, paid: 50, change: 17 };
    expect(solveCalc(d)).toBe('10');
    expect(solveCalc({ ...d, change: 16 })).toBe('');
    expect(solveCalc({ ...d, items: [{ name: 'A', price: 12 }, { name: 'B', price: 1 }, { name: 'C', price: 8 }] })).toBe('');
    expect(solveCalc({ ...d, items: [{ name: 'A', price: 12 }, { name: 'B', price: null }, { name: 'C', price: 30 }] })).toBe('');
    expect(calcLines(d)[1]).toContain('torn');
  });
  it('zone: adds the zone difference and wraps at midnight', () => {
    const d = { variant: 'zone', watch: '03:15', from: { city: 'A', offset: 0 }, to: { city: 'B', offset: 3 } } as const;
    expect(solveCalc(d)).toBe('0615');
    expect(solveCalc({ ...d, watch: '23:30' })).toBe('0230');
    expect(solveCalc({ ...d, to: { city: 'C', offset: -5 } })).toBe('2215');
    expect(solveCalc({ ...d, to: { city: 'C', offset: 5.5 } })).toBe('0845');
  });
  it('cooling: counts back from when the cup was found', () => {
    const d = { variant: 'cooling', found: '02:00', foundTemp: 54, startTemp: 90, perHour: 9 } as const;
    expect(solveCalc(d)).toBe('2200');
    expect(solveCalc({ ...d, foundTemp: 49.5, perHour: 9 })).toBe('2130');
    expect(solveCalc({ ...d, foundTemp: 53 })).toBe('');
    expect(solveCalc({ ...d, foundTemp: 95 })).toBe('');
  });
  it('triangulate: needs exactly one crossing that fits every report', () => {
    const towers = [{ x: 0, y: 0, d: 2 }];
    expect(solveCalc({ variant: 'triangulate', size: 5, towers })).toBe('');
    expect(solveCalc({ variant: 'triangulate', size: 5, towers: [{ x: 0, y: 0, d: 4 }, { x: 4, y: 0, d: 2 }] })).toBe('3 1');
    expect(solveCalc({ variant: 'triangulate', size: 5, towers: [{ x: 0, y: 0, d: 20 }] })).toBe('');
  });
  it('dice: only one die may look rigged', () => {
    const fair = [10, 10, 10, 10, 10, 10];
    const loaded = [30, 6, 6, 6, 6, 6];
    expect(solveCalc({ variant: 'dice', rolls: 60, dice: [fair, loaded, fair] })).toBe('2');
    expect(solveCalc({ variant: 'dice', rolls: 60, dice: [fair, fair] })).toBe('');
    expect(solveCalc({ variant: 'dice', rolls: 60, dice: [loaded, loaded] })).toBe('');
  });
});

describe('nonogram', () => {
  it('reads runs of studs', () => {
    expect(runsOf([1, 1, 0, 1])).toEqual([2, 1]);
    expect(runsOf([0, 0, 0])).toEqual([0]);
  });
  it('counts pictures that fit, and stops at two', () => {
    expect(countPictures([[1], [1]], [[2], [0]]).count).toBe(1);
    expect(countPictures([[1], [1]], [[1], [1]]).count).toBe(2);
    expect(countPictures([[1], [1]], [[3], [0]]).count).toBe(0);
  });
  it('is square, grows with level, and has exactly one picture', () => {
    for (let level = 1; level <= 4; level++) {
      for (let seed = 1; seed <= 12; seed++) {
        const p = generateDecode({ variant: 'nonogram', level, seed });
        if (p.data.variant !== 'nonogram') throw new Error('x');
        expect(p.data.rows.length).toBe([0, 5, 6, 8, 10][level]);
        expect(p.answer.split(' ').length).toBe(p.data.rows.length);
        expect(countPictures(p.data.rows, p.data.cols, 3).count).toBe(1);
      }
    }
  });
  it('a puzzle with two pictures has no answer', () => {
    expect(solveDecode({ variant: 'nonogram', rows: [[1], [1]], cols: [[1], [1]] })).toBe('');
  });
});

describe('a lead with its own story words', () => {
  const words = ['CRANE', 'WAREHOUSE', 'BERTH', 'HARBOR', 'FERRYMAN', 'MIDNIGHT', 'LEDGER', 'SHIPPING', 'TIDEWATER', 'PADLOCK'];
  it('draws the answer from the story words for a shift, a book and a keypad', () => {
    for (const variant of ['shift', 'book', 'keypad'] as const) {
      for (let level = 1; level <= 4; level++) {
        for (let seed = 1; seed <= 15; seed++) {
          const p = generateDecode({ variant, level, seed, words });
          expect(verifyDecode(p)).toBe(true);
          for (const w of p.answer.split(' ')) expect(words).toContain(w);
        }
      }
    }
  });
  it('still gives a different puzzle for each seed', () => {
    const answers = new Set(Array.from({ length: 30 }, (_, i) => generateDecode({ variant: 'shift', level: 2, seed: i + 1, words }).answer));
    expect(answers.size).toBeGreaterThan(4);
  });
  it('falls back to any story word when none fits the rank', () => {
    const short = ['AX', 'BXE', 'CAT', 'DOG', 'EEL', 'FOX'].filter((w) => w.length >= 3);
    expect(generateDecode({ variant: 'shift', level: 4, seed: 1, words: [...short, 'ABC', 'DEF', 'GHI'] }).answer.length).toBeGreaterThanOrEqual(3);
  });
  it('mixes in generic names when a keypad has too few story words', () => {
    const p = generateDecode({ variant: 'keypad', level: 1, seed: 2, words: words.slice(0, 6) });
    expect(verifyDecode(p)).toBe(true);
  });
  it('rejects a bad pool', () => {
    expect(wordPoolProblem(words)).toBeNull();
    expect(wordPoolProblem(['A', 'B'])).toMatch(/at least 6/);
    expect(wordPoolProblem([...words.slice(0, 5), 'lower'])).toMatch(/capital letters/);
    expect(wordPoolProblem([...words.slice(0, 5), 'CRANE'])).toMatch(/twice/);
    expect(() => generateDecode({ variant: 'shift', level: 1, seed: 1, words: ['X'] })).toThrow(/word pool/);
  });
});

describe('the lazy PIN and the altered copies carry two numbers', () => {
  it('a carried PIN starts with the two digits and the ledger copies keep them as leading digits', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const pin = generateDecode({ variant: 'pin', level: 2 + (seed % 2), seed, carry: [4, 7] });
      expect(pin.data.variant === 'pin' && pin.data.history[0].slice(0, 2)).toBe('47');
      expect(verifyDecode({ ...pin, carry: [7, 4] })).toBe(false);
      const twin = generateDecode({ variant: 'twin', level: 2 + (seed % 2), seed, carry: [6, 3] });
      expect(twin.data.variant === 'twin' && [String(twin.data.a[0])[0], String(twin.data.a[1])[0]]).toEqual(['6', '3']);
      expect(twin.data.variant === 'twin' && twin.data.a[0] === twin.data.b[0] && twin.data.a[1] === twin.data.b[1]).toBe(true);
      expect(verifyDecode({ ...twin, carry: [3, 6] })).toBe(false);
      // the same seed without a carry still gives a valid puzzle
      expect(verifyDecode(generateDecode({ variant: 'twin', level: 2, seed }))).toBe(true);
    }
  });
});

describe('calculation and smudge puzzles that carry two numbers', () => {
  const carried = (variant: 'receipt' | 'cooling' | 'triangulate' | 'smudge' | 'check' | 'zone' | 'pin' | 'twin', level: number, seed: number) =>
    generateDecode({ variant, level, seed, carry: carrySlots(variant, level).map(([lo, hi], i) => lo + ((seed * 5 + i * 3) % (hi - lo + 1))) });

  it('every one verifies, shows its tokens, and needs both numbers, at every level', () => {
    let weakChecks = 0;
    for (const variant of ['receipt', 'cooling', 'triangulate', 'smudge', 'check', 'zone', 'pin', 'twin'] as const) {
      for (let level = 1; level <= 4; level++) {
        for (let seed = 1; seed <= 25; seed++) {
          const p = carried(variant, level, seed);
          expect(verifyDecode(p), `${variant} ${level} ${seed}`).toBe(true);
          // a forged-serial rule with a small divisor can keep its answer when one number is misread: the game then picks again
          if (variant === 'check' && !carryMatters(p)) weakChecks++;
          else expect(carryMatters(p), `${variant} ${level} ${seed}`).toBe(true);
          const text = p.exhibits.flatMap((e) => e.lines).join(' ');
          expect(text).toContain(carryToken(0));
          expect(text).toContain(carryToken(1));
        }
      }
    }
    expect(weakChecks).toBeLessThan(10);
  });

  it('the torn price of a rank-3 receipt has two digits, none of them the round ten', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const p = carried('receipt', 3, seed);
      expect(Number(p.answer)).toBeGreaterThanOrEqual(12);
      expect(Number(p.answer) % 10).not.toBe(0);
    }
  });

  it('a cooling puzzle counts the fast clock off the time it stamped, and a triangulation needs its first tower', () => {
    const cooling = carried('cooling', 2, 3);
    if (cooling.data.variant !== 'cooling') throw new Error('cooling');
    expect(solveDecode({ ...cooling.data, fast: 0 })).not.toBe(cooling.answer);
    const tri = carried('triangulate', 3, 4);
    if (tri.data.variant !== 'triangulate') throw new Error('triangulate');
    expect(solveDecode({ ...tri.data, towers: tri.data.towers.slice(1) })).not.toBe(tri.answer);
  });

  it('a triangulation whose other towers already settle it does not need the carried one', () => {
    let seen = 0;
    for (let seed = 1; seed <= 60 && !seen; seed++) {
      const p = generateDecode({ variant: 'triangulate', level: 3, seed });
      if (p.data.variant !== 'triangulate' || solveDecode({ ...p.data, towers: p.data.towers.slice(1) }) !== p.answer) continue;
      seen++;
      expect(carryMatters({ ...p, carry: [p.data.towers[0].x, p.data.towers[0].y] })).toBe(false);
    }
    expect(seen).toBe(1);
  });

  it('a time-zone puzzle needs two different zones, and a forged-serial rule counts every 2nd digit as often as the note says', () => {
    expect(() => generateDecode({ variant: 'zone', level: 4, seed: 1, carry: [5, 5] })).toThrow(/differ/);
    const p = generateDecode({ variant: 'check', level: 4, seed: 3, carry: [4, 7] });
    if (p.data.variant !== 'check' || p.data.rule.kind !== 'weighted') throw new Error('check');
    expect(p.data.rule).toEqual({ kind: 'weighted', weight: 4, mod: 7 });
    expect(verifyDecode({ ...p, carry: [7, 4] })).toBe(false);
    expect(solveDecode({ ...p.data, rule: { ...p.data.rule, weight: undefined, mod: 10 } })).not.toBe(p.answer);
  });

  it('a smudged pad cannot take the same key twice, and a carry that is not on the pad fails the check', () => {
    expect(() => generateDecode({ variant: 'smudge', level: 3, seed: 1, carry: [4, 4] })).toThrow(/differ/);
    const p = carried('smudge', 3, 2);
    expect(verifyDecode({ ...p, carry: [0, 0] })).toBe(false);
    expect(verifyDecode({ ...p, carry: [p.carry![1], p.carry![0]] })).toBe(false);
  });

  it('puzzles without carried numbers read as before', () => {
    for (const variant of ['receipt', 'cooling', 'triangulate', 'smudge'] as const) {
      const p = generateDecode({ variant, level: 3, seed: 7 });
      expect(p.carry).toBeUndefined();
      expect(p.exhibits.flatMap((e) => e.lines).join(' ')).not.toContain(carryToken(0));
    }
  });
});

describe('the memory-distortion puzzles', () => {
  const variants = ['twin', 'anchor', 'offset'] as const;
  it('every one verifies at every level, and gives plenty of different puzzles', () => {
    for (const variant of variants) {
      for (let level = 1; level <= 4; level++) {
        const answers = new Set<string>();
        for (let seed = 1; seed <= 40; seed++) {
          const p = generateDecode({ variant, level, seed });
          expect(verifyDecode(p), `${variant} ${level} ${seed}`).toBe(true);
          answers.add(p.answer);
        }
        expect(answers.size).toBeGreaterThan(8);
      }
    }
  });

  it('twin: the genuine copy is the one that divides by 11, and the answer is its altered line', () => {
    const p = generateDecode({ variant: 'twin', level: 2, seed: 4 });
    if (p.data.variant !== 'twin') throw new Error('twin');
    const d = p.data;
    const at = d.a.findIndex((v, i) => v !== d.b[i]);
    const total = (xs: number[]) => xs.reduce((s, v) => s + v, 0);
    const genuine = total(d.a) % 11 === 0 ? d.a : d.b;
    expect(total(genuine) % 11).toBe(0);
    expect(p.answer).toBe(String(genuine[at]));
    expect(isNeighbourSwap(d.a[at], d.b[at])).toBe(true);
  });

  it('twin: rejects copies that differ twice, differ by more than a swap, or pass the check both ways', () => {
    const base = { variant: 'twin' as const, names: ['A', 'B', 'C'], a: [121, 330, 440], b: [211, 330, 440] };
    expect(solveDecode(base)).toBe('121');
    expect(solveDecode({ ...base, b: [211, 303, 440] })).toBe('');
    expect(solveDecode({ ...base, b: [212, 330, 440] })).toBe('');
    expect(solveDecode({ ...base, b: base.a })).toBe('');
    expect(solveDecode({ ...base, b: [211, 330] })).toBe('');
    expect(solveDecode({ ...base, a: [121, 330, 441], b: [211, 330, 441] })).toBe('');
    expect(isNeighbourSwap(120, 21)).toBe(false);
    expect(isNeighbourSwap(120, 102)).toBe(true);
    expect(isNeighbourSwap(102, 12)).toBe(false);
    expect(isNeighbourSwap(120, 120)).toBe(false);
  });

  it('anchor: the answer is the load divided by one crate, and no claim is the answer', () => {
    const p = generateDecode({ variant: 'anchor', level: 3, seed: 2 });
    if (p.data.variant !== 'anchor') throw new Error('anchor');
    const d = p.data;
    expect(Number(p.answer)).toBe((d.gross - d.tare) / d.each);
    expect(d.claims.some((c) => c.n === Number(p.answer))).toBe(false);
    expect(d.claims.filter((c) => c.loud)).toHaveLength(1);
    expect(solveDecode({ ...d, claims: [{ who: 'X', n: Number(p.answer), loud: false }] })).toBe('');
    expect(solveDecode({ ...d, gross: d.gross + 1 })).toBe('');
    expect(solveDecode({ ...d, gross: d.tare })).toBe('');
  });

  it('offset: a steady shift and a steady rate both give the true time', () => {
    const shift = generateDecode({ variant: 'offset', level: 1, seed: 3 });
    const scale = generateDecode({ variant: 'offset', level: 4, seed: 3 });
    for (const p of [shift, scale]) {
      expect(p.answer).toMatch(/^\d{4}$/);
      expect(Number(p.answer.slice(0, 2))).toBeLessThan(24);
    }
    if (shift.data.variant !== 'offset' || scale.data.variant !== 'offset') throw new Error('offset');
    expect(shift.data.mode).toBe('shift');
    expect(scale.data.mode).toBe('scale');
    // a watch that was never behind its start, or a time that does not divide out, has no answer
    expect(solveDecode({ ...scale.data, said: scale.data.start })).toBe('');
    expect(solveDecode({ ...scale.data, claim: scale.data.claim + 1 })).not.toBe(scale.answer);
    expect(solveDecode({ ...scale.data, bell: scale.data.bell + 1 })).not.toBe(scale.answer);
  });
});

describe('the confusion puzzles', () => {
  const variants = ['mirror', 'opposite'] as const;
  it('every one verifies at every level, and gives plenty of different puzzles', () => {
    for (const variant of variants) {
      for (let level = 1; level <= 4; level++) {
        const answers = new Set<string>();
        for (let seed = 1; seed <= 40; seed++) {
          const p = generateDecode({ variant, level, seed });
          expect(verifyDecode(p), `${variant} ${level} ${seed}`).toBe(true);
          answers.add(p.answer);
        }
        expect(answers.size, `${variant} ${level}`).toBeGreaterThan(8);
      }
    }
  });

  it('mirror: the forged line is the one palindrome-writer entry that is not a palindrome, and the answer puts its last digit back', () => {
    const p = generateDecode({ variant: 'mirror', level: 3, seed: 5 });
    if (p.data.variant !== 'mirror') throw new Error('mirror');
    const d = p.data;
    const mine = d.entries.filter((e) => e.clerk === d.clerk);
    const bad = mine.filter((e) => String(e.amount) !== [...String(e.amount)].reverse().join(''));
    expect(bad).toHaveLength(1);
    expect(p.answer).toBe(String(bad[0].amount).slice(0, -1) + String(bad[0].amount)[0]);
    // some other clerk's entries are palindromes too: the herring
    expect(d.entries.some((e) => e.clerk !== d.clerk && String(e.amount) === [...String(e.amount)].reverse().join(''))).toBe(true);
  });

  it('mirror: rejects a ledger with no forgery, two forgeries, or a forgery that more than the last digit changed', () => {
    const base = { variant: 'mirror' as const, clerk: 'V', entries: [{ clerk: 'V', amount: 121 }, { clerk: 'V', amount: 454 }, { clerk: 'K', amount: 123 }] };
    expect(solveConfusion(base)).toBe('');
    expect(solveConfusion({ ...base, entries: [...base.entries, { clerk: 'V', amount: 237 }] })).toBe('232');
    expect(solveConfusion({ ...base, entries: [...base.entries, { clerk: 'V', amount: 237 }, { clerk: 'V', amount: 238 }] })).toBe('');
    expect(solveConfusion({ ...base, entries: [...base.entries, { clerk: 'V', amount: 1234 }] })).toBe('');
    expect(solveConfusion({ ...base, entries: [{ clerk: 'V', amount: 12 }] })).toBe('');
  });

  it('opposite: the year comes from an age, and the opposite follows the plate', () => {
    expect(oppositeOf(1961, 'nines')).toBe('8038');
    expect(oppositeOf(1961, 'flip')).toBe('1961');
    expect(oppositeOf(1986, 'flip')).toBe('9861');
    expect(oppositeOf(1986, 'both')).toBe('0138');
    expect(oppositeOf(1972, 'flip')).toBeNull();
    expect(solveConfusion({ variant: 'opposite', mode: 'nines', atYear: 2010, age: 30, decoy: 2002 })).toBe('8019');
    expect(solveConfusion({ variant: 'opposite', mode: 'flip', atYear: 2010, age: 33, decoy: 2002 })).toBe('');
    expect(solveConfusion({ variant: 'opposite', mode: 'both', atYear: 2010, age: 24, decoy: 2002 })).toBe('0138');
    expect(solveConfusion({ variant: 'opposite', mode: 'nines', atYear: 2010, age: 30, decoy: 1980 })).toBe('');
    expect(solveConfusion({ variant: 'opposite', mode: 'nines', atYear: 1950, age: 60, decoy: 1960 })).toBe('');
    expect(solveConfusion({ variant: 'opposite', mode: 'nines', atYear: 2024, age: 5, decoy: 2020 })).toBe('');
  });
});

describe('the profiling puzzles', () => {
  const variants = ['pin', 'benford', 'dilemma'] as const;
  it('every one verifies at every level, and gives plenty of different puzzles', () => {
    for (const variant of variants) {
      for (let level = 1; level <= 4; level++) {
        const answers = new Set<string>();
        for (let seed = 1; seed <= 40; seed++) {
          const p = generateDecode({ variant, level, seed });
          expect(verifyDecode(p), `${variant} ${level} ${seed}`).toBe(true);
          answers.add(p.answer);
        }
        expect(answers.size, `${variant} ${level}`).toBeGreaterThan(8);
      }
    }
  });

  it('pin: every step does what it says, and the next PIN follows the one habit the list fits', () => {
    expect(applyStep('1234', { kind: 'add', by: 9 })).toBe('0123');
    expect(applyStep('1234', { kind: 'rotl' })).toBe('2341');
    expect(applyStep('1234', { kind: 'rotr' })).toBe('4123');
    expect(applyStep('1234', { kind: 'rev' })).toBe('4321');
    expect(applyStep('1234', { kind: 'swap' })).toBe('2143');
    expect(solveProfiling({ variant: 'pin', history: ['1234', '2345', '3456', '4567'] })).toBe('5678');
    // a list that repeats, or fits no habit, or fits habits that disagree, has no answer
    expect(solveProfiling({ variant: 'pin', history: ['1234', '1234', '1234'] })).toBe('');
    expect(solveProfiling({ variant: 'pin', history: ['1234', '9876', '5555'] })).toBe('');
    expect(solveProfiling({ variant: 'pin', history: ['1000', '1111'] })).toBe('');
  });

  it('pin: a start that makes the habit repeat the same PIN is thrown away and drawn again', () => {
    const starts = [1221, 1234];
    const stub = { int: () => starts.shift()!, pick: <T,>(arr: readonly T[]) => arr.find((s) => (s as { kind?: string }).kind === 'rev') ?? arr[0], shuffle: <T,>(a: T[]) => a, next: () => 0.5 } as unknown as Rng;
    const built = genPin(1, stub);
    expect(built.data).toEqual({ variant: 'pin', history: ['1234', '4321', '1234', '4321'] });
  });

  it('benford: the invented book is the only one that breaks the pattern, and its size is the answer', () => {
    const p = generateDecode({ variant: 'benford', level: 3, seed: 6 });
    if (p.data.variant !== 'benford') throw new Error('benford');
    const d = p.data;
    const total = (c: number[]) => c.reduce((s, v) => s + v, 0);
    const flagged = d.branches.filter((b) => b.counts[0] / total(b.counts) < 0.25 || b.counts.some((c, i) => i > 0 && c > b.counts[i - 1]));
    expect(flagged).toHaveLength(1);
    expect(p.answer).toBe(String(total(flagged[0].counts)));
    expect(solveProfiling({ ...d, branches: d.branches.map((b) => ({ ...b, counts: flagged[0].counts })) })).toBe('');
    expect(solveProfiling({ ...d, branches: d.branches.filter((b) => b !== flagged[0]) })).toBe('');
  });

  it('dilemma: the answer is the one outcome neither man would change', () => {
    const p = generateDecode({ variant: 'dilemma', level: 4, seed: 2 });
    if (p.data.variant !== 'dilemma') throw new Error('dilemma');
    const classic = { variant: 'dilemma' as const, a: 'A', b: 'B', rows: ['confesses', 'stays silent'], cols: ['confesses', 'stays silent'], years: [[[5, 5], [1, 10]], [[10, 1], [2, 2]]] as [number, number][][] };
    expect(solveProfiling(classic)).toBe('10');
    // two outcomes neither would change, or none, is no answer
    expect(solveProfiling({ ...classic, years: [[[1, 1], [9, 9]], [[9, 9], [1, 1]]] })).toBe('');
    expect(solveProfiling({ ...classic, years: [[[1, 9], [9, 1]], [[9, 1], [1, 9]]] })).toBe('');
    // a tie is not a strict reason to stay
    expect(solveProfiling({ ...classic, years: [[[5, 5], [5, 5]], [[5, 5], [5, 5]]] })).toBe('');
    expect(p.answer).toMatch(/^\d+$/);
  });
});

describe('the framing puzzle', () => {
  it('verifies at every level and gives plenty of different puzzles', () => {
    for (let level = 1; level <= 4; level++) {
      const answers = new Set<string>();
      for (let seed = 1; seed <= 40; seed++) {
        const p = generateDecode({ variant: 'framing', level, seed });
        expect(verifyDecode(p), `${level} ${seed}`).toBe(true);
        answers.add(p.answer);
      }
      expect(answers.size, `level ${level}`).toBeGreaterThan(8);
    }
  });

  it('the crowd is what stayed over the share that did not walk out, and no claim is the answer', () => {
    const p = generateDecode({ variant: 'framing', level: 1, seed: 3 });
    if (p.data.variant !== 'framing') throw new Error('framing');
    const d = p.data;
    expect(Number(p.answer)).toBe((d.stayed * 100) / (100 - d.leftPct));
    expect(d.claims.filter((c) => c.loud)).toHaveLength(1);
    const left = generateDecode({ variant: 'framing', level: 4, seed: 3 });
    if (left.data.variant !== 'framing') throw new Error('framing');
    expect(Number(left.answer)).toBe((left.data.stayed * 100) / (100 - left.data.leftPct) - left.data.stayed);
  });

  it('rejects a share outside 0 to 100, a crowd that is not whole, nobody staying and a claim that is the answer', () => {
    const base = { variant: 'framing' as const, leftPct: 75, stayed: 12, ask: 'total' as const, claims: [{ who: 'A', n: 50, loud: false }] };
    expect(solveOptical(base)).toBe('48');
    expect(solveOptical({ ...base, ask: 'left' })).toBe('36');
    expect(solveOptical({ ...base, leftPct: 0 })).toBe('');
    expect(solveOptical({ ...base, leftPct: 100 })).toBe('');
    expect(solveOptical({ ...base, leftPct: 7.5 })).toBe('');
    expect(solveOptical({ ...base, stayed: 0 })).toBe('');
    expect(solveOptical({ ...base, leftPct: 60, stayed: 13 })).toBe('');
    expect(solveOptical({ ...base, claims: [{ who: 'A', n: 48, loud: true }] })).toBe('');
  });
});
