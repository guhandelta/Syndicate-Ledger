import { afterEach, describe, expect, it } from 'vitest';
import { almanacExhibitsTa, moveTamilDate, TAMIL_MONTH_DAYS } from '../src/engine/almanac';
import { carryMatters, generateDecode, verifyDecode } from '../src/engine/decode';
import { decodeWords } from '../src/game/decodeWords';
import { setLang } from '../src/game/lang';

describe('Tamil almanac puzzles', () => {
  afterEach(() => setLang('en'));

  it('counts a year of 365 days through the Tamil months', () => {
    expect(TAMIL_MONTH_DAYS.reduce((a, b) => a + b, 0)).toBe(365);
    expect(moveTamilDate(1, 1, 31)).toEqual([2, 1]);
    expect(moveTamilDate(3, 30, 2)).toEqual([3, 32]);
    expect(moveTamilDate(12, 30, 1)).toEqual([1, 1]);
    expect(moveTamilDate(1, 1, -1)).toEqual([12, 30]);
  });

  it('builds puzzles with one answer, at every level, with and without carried numbers', () => {
    for (const variant of ['tamilDate', 'nazhigai'] as const)
      for (let level = 1; level <= 4; level++)
        for (let seed = 1; seed <= 25; seed++) {
          const p = generateDecode({ variant, level, seed });
          expect(verifyDecode(p)).toBe(true);
          expect(p.answer).toMatch(/^\d{4}$/);
          const carried = generateDecode({ variant, level, seed, carry: [3, 4] });
          expect(verifyDecode(carried)).toBe(true);
          expect(carryMatters(carried)).toBe(true);
        }
  });

  it('sails past midnight at the higher ranks', () => {
    const late = Array.from({ length: 20 }, (_, s) => generateDecode({ variant: 'nazhigai', level: 4, seed: s + 1 }).answer);
    expect(late.some((a) => Number(a) < 600)).toBe(true);
    // ready at நாழிகை 35 with no wait from a 6:00 sunrise is 8 PM
    const p = generateDecode({ variant: 'nazhigai', level: 1, seed: 1 });
    const d = p.data as { sunrise: number; ready: number; wait: number };
    const at = (6 * 60 + d.sunrise + (d.ready + d.wait) * 24) % 1440;
    expect(p.answer).toBe(`${String(Math.floor(at / 60)).padStart(2, '0')}${String(at % 60).padStart(2, '0')}`);
  });

  it('is worded in Tamil from the same data, keeping the link marks', () => {
    const date = generateDecode({ variant: 'tamilDate', level: 2, seed: 4 });
    const naz = generateDecode({ variant: 'nazhigai', level: 2, seed: 4, carry: [2, 5] });
    expect(decodeWords(date)).toEqual({ exhibits: date.exhibits, question: date.question });
    setLang('ta');
    for (const p of [date, naz, generateDecode({ variant: 'tamilDate', level: 3, seed: 2, carry: [1, 9] }), generateDecode({ variant: 'tamilDate', level: 4, seed: 9 })]) {
      const w = decodeWords(p);
      const text = [...w.exhibits.flatMap((e) => [e.title, ...e.lines]), w.question].join(' ');
      expect(text.match(/[A-Za-z]+/g)).toBeNull();
    }
    expect(almanacExhibitsTa(naz.data as never, naz.carry).exhibits[1].lines[0]).toContain('‹1›');
    // other puzzles keep the engine's lines until they get a Tamil telling; only their headings and question read in Tamil
    const shift = generateDecode({ variant: 'shift', level: 1, seed: 1 });
    expect(decodeWords(shift).exhibits.map((e) => e.lines)).toEqual(shift.exhibits.map((e) => e.lines));
    expect(decodeWords(shift).exhibits[0].title).toBe('குழப்பிய செய்தி');
  });
});
