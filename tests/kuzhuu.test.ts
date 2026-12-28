import { afterEach, describe, expect, it } from 'vitest';
import { carryMatters, carrySlots, generateDecode, verifyDecode } from '../src/engine/decode';
import { CODE_WORDS, kuzhuuExhibitsTa, kuzhuuLines, kuzhuuReadings, solveKuzhuu, type KuzhuuData } from '../src/engine/kuzhuu';
import { decodeWords } from '../src/game/decodeWords';
import { setLang } from '../src/game/lang';

/** Words 0..4 stand for 1, 2, 3, 5, 6: 12 + 13 = 25 and 23 + 33 = 56; the note 351 reads word 2, word 3, word 0. */
const hand: KuzhuuData = {
  variant: 'kuzhuu',
  words: [0, 1, 2, 3, 4],
  sums: [
    { a: [0, 1], b: [0, 2], c: [1, 3] },
    { a: [1, 2], b: [2, 2], c: [3, 4] },
  ],
  known: [[0, 1], [2, 3]],
  note: [2, 3, 0],
};

describe('குழூஉக்குறி, the flower-name code', () => {
  afterEach(() => setLang('en'));

  it('every puzzle verifies at every level, with and without carried words, and both known words count', () => {
    for (let level = 1; level <= 4; level++) {
      const answers = new Set<string>();
      for (let seed = 1; seed <= 20; seed++) {
        const p = generateDecode({ variant: 'kuzhuu', level, seed });
        if (p.data.variant !== 'kuzhuu') throw new Error('kuzhuu');
        expect(verifyDecode(p), `${level} ${seed}`).toBe(true);
        const d = p.data;
        for (let i = 0; i < 2; i++) expect(solveKuzhuu({ ...d, known: d.known.filter((_, j) => j !== i) })).toBe('');
        answers.add(p.answer);
        const carry = carrySlots('kuzhuu', level).map(([lo, hi], i) => lo + ((seed * 5 + i * 3) % (hi - lo + 1)));
        if (carry[0] === carry[1]) continue;
        const c = generateDecode({ variant: 'kuzhuu', level, seed, carry });
        expect(verifyDecode(c), `carried ${level} ${seed}`).toBe(true);
        expect(carryMatters(c)).toBe(true);
        expect(c.data.variant === 'kuzhuu' && c.data.known.map(([, v]) => v)).toEqual(carry);
        expect(verifyDecode({ ...c, carry: [carry[1], carry[0]] })).toBe(false);
      }
      expect(answers.size).toBeGreaterThan(15);
    }
  });

  it('cannot carry the same digit for both known words', () => {
    expect(() => generateDecode({ variant: 'kuzhuu', level: 2, seed: 1, carry: [4, 4] })).toThrow(/must differ/);
  });

  it('reads a hand-made note, and refuses one that the sums do not settle', () => {
    expect(solveKuzhuu(hand)).toBe('351');
    expect(solveKuzhuu({ ...hand, known: [] })).toBe('');
    expect(kuzhuuReadings({ ...hand, known: [[0, 1], [2, 1]] }).size).toBe(0);
    expect(solveKuzhuu({ ...hand, words: [0, 0, 2, 3, 4] })).toBe('');
    expect(solveKuzhuu({ ...hand, note: [] })).toBe('');
    expect(solveKuzhuu({ ...hand, words: [...hand.words, 5, 6, 7, 8, 9, 0] })).toBe('');
    // a word in no sum and not known leaves the note open
    expect(solveKuzhuu({ ...hand, words: [...hand.words, 5], note: [5] })).toBe('');
  });

  it('is worded in English and in Tamil from the same data, with carried digits as pointers', () => {
    const en = kuzhuuLines(hand).join('\n');
    expect(en).toContain('Malli Mullai + Malli Thamarai = Mullai Alli');
    expect(en).toContain('Malli is 1.');
    expect(en).toContain('Send Thamarai Alli Malli crates.');
    expect(kuzhuuLines(hand, [1, 3]).join('\n')).toContain('Thamarai is ‹2›.');
    const ta = kuzhuuExhibitsTa(hand, [1, 3]);
    const text = ta.exhibits.flatMap((e) => e.lines).join('\n');
    expect(text).toContain('மல்லி முல்லை + மல்லி தாமரை = முல்லை அல்லி');
    expect(text).toContain('மல்லி = ‹1›.');
    expect(text).toContain('தாமரை அல்லி மல்லி பெட்டிகள் அனுப்பு');
    expect(text).not.toMatch(/[A-Za-z]/);
    expect(kuzhuuExhibitsTa(hand).exhibits[1].lines).toEqual(['மல்லி = 1.', 'தாமரை = 3.']);
    expect(CODE_WORDS).toHaveLength(10);
    const p = generateDecode({ variant: 'kuzhuu', level: 3, seed: 5 });
    setLang('ta');
    expect(decodeWords(p)).toEqual(kuzhuuExhibitsTa(p.data as KuzhuuData, p.carry));
    setLang('en');
    expect(decodeWords(p).exhibits).toBe(p.exhibits);
  });
});
