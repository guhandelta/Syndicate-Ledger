/**
 * Faults the puzzle audit (scripts/audit-puzzles.ts, scripts/audit-case.ts) found, held fixed.
 */
import { describe, expect, it } from 'vitest';
import { carryMatters, generateDecode, verifyDecode } from '../src/engine/decode';

describe('faults found by the puzzle audit', () => {
  it('builds a gangway crew when the two carried paces are equal (it used to draw for ever)', () => {
    for (let level = 1; level <= 4; level++)
      for (const v of [1, 5, 9]) {
        const p = generateDecode({ variant: 'crossing', level, seed: 10, carry: [v, v] });
        expect(verifyDecode(p)).toBe(true);
      }
  });

  it('never lets the நாழிகை boat sail past the next sunrise, and from Detective up it sails at night', () => {
    for (let level = 1; level <= 4; level++)
      for (let seed = 1; seed <= 300; seed++)
        for (const carry of [undefined, [9, 9], [1, 0]]) {
          const p = generateDecode({ variant: 'nazhigai', level, seed, carry });
          const d = p.data as { ready: number; wait: number };
          expect(d.ready + d.wait).toBeLessThan(60);
          const at = Number(p.answer.slice(0, 2)) * 60 + Number(p.answer.slice(2));
          if (level >= 2) expect(at >= 20 * 60 || at <= 5 * 60, `${level}/${seed} sails at ${p.answer}`).toBe(true);
        }
  });

  it('keeps the story’s own hidden word in the உயிர்மெய் cipher, with a fresh key each game', () => {
    const keys = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const p = generateDecode({ variant: 'uyirmei', level: 4, seed, answer: 'நகலகம்', carry: [3, 7] });
      expect(p.answer).toBe('நகலகம்');
      expect(verifyDecode(p) && carryMatters(p)).toBe(true);
      keys.add(p.exhibits[1].lines[0]);
    }
    expect(keys.size).toBeGreaterThan(20);
    expect(() => generateDecode({ variant: 'dial', level: 1, seed: 1, answer: 'நகலகம்' })).toThrow(/no fixed answer/);
    expect(() => generateDecode({ variant: 'uyirmei', level: 1, seed: 1, answer: 'CAT' })).toThrow(/answer/);
  });

  it('makes the genuine day book pay out more than it took in when the story says so', () => {
    for (const net of ['out', 'in'] as const)
      for (let seed = 1; seed <= 100; seed++) {
        const p = generateDecode({ variant: 'daybook', level: 4, seed, net, carry: seed % 2 ? [4, 6] : undefined });
        expect(verifyDecode(p)).toBe(true);
        const d = p.data as { a: number[]; b: number[]; signs: number[] };
        const total = (xs: number[]) => xs.reduce((s, v, i) => s + d.signs[i] * v, 0);
        const genuine = [d.a, d.b].find((xs) => total(xs) % 11 === 0)!;
        expect(net === 'out' ? total(genuine) < 0 : total(genuine) > 0).toBe(true);
      }
    expect(() => generateDecode({ variant: 'dial', level: 1, seed: 1, net: 'out' })).toThrow(/net/);
  });
});
