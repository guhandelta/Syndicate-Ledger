import { describe, expect, it } from 'vitest';
import { generateDecode, verifyDecode } from '../src/engine/decode';
import { patternNexts, solveTrail, TRAIL_VARIANTS, trailLines, type TrailData } from '../src/engine/trail';

describe('the timetable puzzle', () => {
  const base = {
    variant: 'timetable' as const,
    arrive: 9 * 60 + 12,
    walk: 14,
    ferries: [
      { name: 'Gull', at: 9 * 60 + 20, off: false },
      { name: 'Tern', at: 9 * 60 + 30, off: true },
      { name: 'Heron', at: 9 * 60 + 41, off: false },
    ],
  };

  it('is the first ferry sailing after the walk, skipping the ones not sailing', () => {
    expect(solveTrail(base)).toBe('0941');
    expect(trailLines(base).join('\n')).toContain('Tern, 09:30: not sailing');
  });

  it('gives no answer when no ferry is late enough, two share a time, or the walk makes no difference', () => {
    expect(solveTrail({ ...base, walk: 90 })).toBe('');
    expect(solveTrail({ ...base, ferries: [base.ferries[0], { name: 'Dup', at: base.ferries[0].at, off: false }] })).toBe('');
    expect(solveTrail({ ...base, ferries: [{ name: 'Late', at: 1500, off: false }] })).toBe('');
    expect(solveTrail({ ...base, walk: 2 })).toBe('');
  });

  it('verifies at every level on many seeds', () => {
    for (let level = 1; level <= 4; level++) {
      const answers = new Set<string>();
      for (let seed = 1; seed <= 40; seed++) {
        const p = generateDecode({ variant: 'timetable', level, seed });
        expect(verifyDecode(p), `${level} ${seed}`).toBe(true);
        answers.add(p.answer);
      }
      expect(answers.size).toBeGreaterThan(8);
    }
  });
});

describe('the number pattern puzzle', () => {
  it('finds the next term for each kind of rule', () => {
    expect(solveTrail({ variant: 'pattern', terms: [4, 9, 14, 19, 24] })).toBe('29');
    expect(solveTrail({ variant: 'pattern', terms: [3, 7, 15, 31, 63] })).toBe('127');
    expect(solveTrail({ variant: 'pattern', terms: [5, 8, 20, 23, 35] })).toBe('38');
    expect(solveTrail({ variant: 'pattern', terms: [5, 6, 8, 11, 15] })).toBe('20');
    expect(solveTrail({ variant: 'pattern', terms: [2, 3, 5, 8, 13] })).toBe('21');
  });

  it('gives no answer for a short run, a non-positive or fractional term, a run no rule fits or rules that disagree', () => {
    expect(solveTrail({ variant: 'pattern', terms: [1, 2, 3, 4] })).toBe('');
    expect(solveTrail({ variant: 'pattern', terms: [1, 2, 3, 4, 0] })).toBe('');
    expect(solveTrail({ variant: 'pattern', terms: [1, 2, 3, 4, 5.5] })).toBe('');
    expect(solveTrail({ variant: 'pattern', terms: [3, 9, 4, 20, 7] })).toBe('');
    expect(solveTrail({ variant: 'pattern', terms: [20, 10, 0, -10, -20] })).toBe('');
    // 1 2 3 5 8 fits the sum of the two before; no other rule fits it, so a made-up run that two rules read differently must fail
    const rival: TrailData = { variant: 'pattern', terms: [2, 4, 6, 10, 16] };
    expect(patternNexts(rival.terms)).toEqual([26]);
    expect(patternNexts([2, 4, 8, 16, 32])).toEqual([64]);
    expect(patternNexts([1, 2, 3, 4, 5])).toEqual([6, 6, 6]);
  });

  it('verifies at every level on many seeds', () => {
    for (let level = 1; level <= 4; level++) {
      const answers = new Set<string>();
      for (let seed = 1; seed <= 40; seed++) {
        const p = generateDecode({ variant: 'pattern', level, seed });
        expect(verifyDecode(p), `${level} ${seed}`).toBe(true);
        answers.add(p.answer);
      }
      expect(answers.size).toBeGreaterThan(8);
    }
  });

  it('lists both variants', () => {
    expect(TRAIL_VARIANTS).toEqual(['timetable', 'pattern']);
  });
});
