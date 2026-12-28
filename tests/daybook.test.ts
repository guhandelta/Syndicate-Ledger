import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { CREDIT, DEBIT, DITTO, daybookExhibitsTa, GOODS_TA, solveDaybook, type DaybookData } from '../src/engine/daybook';
import { carryMatters, carrySlots, generateDecode, solveDecode, verifyDecode, type DecodePuzzle } from '../src/engine/decode';
import type { CaseFile, PuzzleBook } from '../src/game/caseTypes';
import { decodeWords } from '../src/game/decodeWords';
import { setLang } from '../src/game/lang';
import { wordExhibits } from '../src/game/links';
import { caseForRank } from '../src/game/rankStory';

const cf = JSON.parse(readFileSync('cases/case-01-harbor-ledger.json', 'utf8')) as CaseFile;
const shipped = JSON.parse(readFileSync('cases/case-01-harbor-ledger/puzzles.json', 'utf8')) as PuzzleBook;

const signed = (xs: number[], signs: number[]) => xs.reduce((s, v, i) => s + signs[i] * v, 0);
const mod11 = (n: number) => ((n % 11) + 11) % 11;

describe("the clerk's day book", () => {
  afterEach(() => setLang('en'));

  it('verifies at every level, with and without carried numbers, and gives many different puzzles', () => {
    for (let level = 1; level <= 4; level++) {
      const answers = new Set<string>();
      for (let seed = 1; seed <= 40; seed++) {
        const p = generateDecode({ variant: 'daybook', level, seed });
        expect(verifyDecode(p), `${level} ${seed}`).toBe(true);
        answers.add(p.answer);
        const carry = carrySlots('daybook', level).map(([lo, hi], i) => lo + ((seed * 5 + i * 3) % (hi - lo + 1)));
        const c = generateDecode({ variant: 'daybook', level, seed, carry });
        expect(verifyDecode(c), `carried ${level} ${seed}`).toBe(true);
        expect(carryMatters(c), `carry matters ${level} ${seed}`).toBe(true);
        if (carry[0] !== carry[1]) expect(verifyDecode({ ...c, carry: [carry[1], carry[0]] })).toBe(false);
      }
      expect(answers.size).toBeGreaterThan(8);
    }
  });

  it('needs the signs and the "as above" line: read without them, the genuine copy does not pass', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const p = generateDecode({ variant: 'daybook', level: 3, seed });
      if (p.data.variant !== 'daybook') throw new Error('daybook');
      const d = p.data;
      const at = d.a.findIndex((v, i) => v !== d.b[i]);
      const genuine = mod11(signed(d.a, d.signs)) === 0 ? d.a : d.b;
      expect(p.answer).toBe(String(genuine[at]));
      expect(d.signs).toContain(1);
      expect(d.signs).toContain(-1);
      // plain sum, and the total with the "as above" line left out, both fail
      expect(genuine.reduce((s, v) => s + v, 0) % 11).not.toBe(0);
      expect(mod11(signed(genuine, d.signs.map((s, i) => (i === d.ditto ? 0 : s))))).not.toBe(0);
      expect(genuine[d.ditto]).toBe(genuine[d.ditto - 1]);
      expect(at === d.ditto || at === d.ditto - 1).toBe(false);
    }
  });

  it('rejects a book that does not give exactly one answer', () => {
    const base: DaybookData = { variant: 'daybook', names: ['Rope', 'Oil', 'Tar'], signs: [1, -1, -1], a: [990, 220, 220], b: [909, 220, 220], ditto: 2 };
    expect(mod11(signed(base.a, base.signs))).toBe(0);
    expect(solveDaybook(base)).toBe('990');
    expect(solveDecode(base)).toBe('990');
    expect(solveDaybook({ ...base, a: [909, 220, 220], b: [990, 220, 220] })).toBe('990');
    expect(solveDaybook({ ...base, signs: [1, -1] })).toBe('');
    expect(solveDaybook({ ...base, b: [909, 220] })).toBe('');
    expect(solveDaybook({ ...base, ditto: 0 })).toBe('');
    expect(solveDaybook({ ...base, ditto: 3 })).toBe('');
    expect(solveDaybook({ ...base, ditto: 1 })).toBe('');
    expect(solveDaybook({ ...base, b: [909, 220, 202] })).toBe('');
    expect(solveDaybook({ ...base, b: [909, 202, 220], ditto: 2 })).toBe('');
    expect(solveDaybook({ ...base, b: [999, 220, 220] })).toBe('');
    expect(solveDaybook({ ...base, b: base.a })).toBe('');
    // both copies pass, or neither
    expect(solveDaybook({ ...base, signs: [0 as 1, -1, -1] })).toBe('');
  });

  it('is worded in English with in, out and as above, and in Tamil with the signs themselves', () => {
    const p = generateDecode({ variant: 'daybook', level: 2, seed: 3, carry: [4, 7] });
    if (p.data.variant !== 'daybook') throw new Error('daybook');
    const en = p.exhibits.flatMap((e) => e.lines).join('\n');
    expect(en).toContain('as above');
    expect(en).toMatch(/: (in|out) \$‹1›/);
    expect(en).toContain('the same as copy A');
    expect(en).not.toMatch(/[௶௷௸]/);
    setLang('ta');
    const ta = decodeWords(p);
    expect(ta).toEqual(daybookExhibitsTa(p.data, p.carry));
    const text = ta.exhibits.flatMap((e) => e.lines).join('\n');
    expect(text).toContain(DITTO);
    expect(text).toContain(CREDIT);
    expect(text).toContain(DEBIT);
    expect(text).toContain('படி அ போலவே');
    expect(text).toContain('‹1›');
    expect(text).not.toMatch(/\b(in|out|Copy)\b/);
    for (const n of p.data.names) expect(text).toContain(GOODS_TA[n]);
    expect(ta.question).toMatch(/டாலர்/);
  });

  it('the three Tamil-numeral ledgers of Case 1 are day books, written in signs and Tamil digits in Tamil', () => {
    const leads = [['L3b', 'detective'], ['I1', 'inspector'], ['C2b', 'chief']] as const;
    for (const [id, rank] of leads) {
      const p = shipped[`${id}:${rank}`] as DecodePuzzle;
      expect(p.variant).toBe('daybook');
      expect(verifyDecode(p)).toBe(true);
      const story = caseForRank(cf, rank);
      const lead = story.leads.find((l) => l.id === id)!;
      expect(lead.numerals).toBe('tamil');
      setLang('ta');
      const answers = Object.fromEntries(Object.entries(shipped).filter(([k]) => k.endsWith(`:${rank}`)).map(([k, v]) => [k.split(':')[0], v]));
      const lines = wordExhibits(story, p, answers, 'crime', lead.numerals).flatMap((e) => e.lines).join('\n');
      expect(lines).toContain(DITTO);
      // the book's own amounts are in Tamil digits (a quoted earlier finding, in brackets, keeps its own words)
      expect(lines.replace(/\[[^\]]*\]/g, '')).not.toMatch(/\d/);
      setLang('en');
    }
  });
});
