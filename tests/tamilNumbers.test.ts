import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import type { DecodePuzzle } from '../src/engine/decode';
import type { CaseFile, Lead, PuzzleBook } from '../src/game/caseTypes';
import { setLang } from '../src/game/lang';
import { wordExhibits, type Answers } from '../src/game/links';
import { caseForRank } from '../src/game/rankStory';
import {
  fractionWords,
  fromNazhigai,
  numeralKey,
  oldNumeral,
  readTamil,
  skinNumbers,
  tamilDigits,
  toNazhigai,
} from '../src/game/tamilNumbers';
import { describeClaim, gridLabels } from '../src/game/text';

const cf: CaseFile = JSON.parse(readFileSync('cases/case-01-harbor-ledger.json', 'utf8'));
const book: PuzzleBook = JSON.parse(readFileSync('cases/case-01-harbor-ledger/puzzles.json', 'utf8'));

describe('Tamil numbers', () => {
  it('writes Tamil digits place by place', () => {
    expect(tamilDigits(3639)).toBe('௩௬௩௯');
    expect(tamilDigits('0481')).toBe('௦௪௮௧');
  });

  it('writes the old numerals with signs for ten, hundred and thousand, and reads them back', () => {
    const cases: [number, string][] = [
      [0, '௦'],
      [7, '௭'],
      [10, '௰'],
      [20, '௨௰'],
      [100, '௱'],
      [110, '௱௰'],
      [250, '௨௱௫௰'],
      [1000, '௲'],
      [2100, '௨௲௱'],
      [10000, '௰௲'],
      [25000, '௨௰௫௲'],
      [999999, '௯௱௯௰௯௲௯௱௯௰௯'],
    ];
    for (const [n, s] of cases) {
      expect(oldNumeral(n)).toBe(s);
      expect(readTamil(s)).toBe(n);
    }
    for (let n = 1; n < 30000; n += 37) expect(readTamil(oldNumeral(n))).toBe(n);
    expect(readTamil('௩௬௩௯')).toBe(3639);
    expect(readTamil('12')).toBeNull();
    expect(readTamil('')).toBeNull();
    expect(() => oldNumeral(1.5)).toThrow();
    expect(() => oldNumeral(-1)).toThrow();
    expect(() => oldNumeral(1_000_000)).toThrow();
  });

  it('dresses every number in a line, but leaves link marks and leading zeros readable', () => {
    expect(skinNumbers('Copy A, Salt: $‹1›639', 'tamil')).toBe('Copy A, Salt: $‹1›௬௩௯');
    expect(skinNumbers('2100 kg and 50 kg', 'old')).toBe('௨௲௱ kg and ௫௰ kg');
    expect(skinNumbers('serial 04811582', 'old')).toBe('serial ௦௪௮௧௧௫௮௨');
    expect(skinNumbers('1234567', 'old')).toBe('௧௨௩௪௫௬௭');
  });

  it('gives a key for each form', () => {
    expect(numeralKey('tamil')).toHaveLength(10);
    expect(numeralKey('tamil')[0]).toEqual({ sign: '௦', value: '0' });
    const old = numeralKey('old');
    expect(old).toHaveLength(12);
    expect(old.at(-1)).toEqual({ sign: '௲', value: '1000' });
  });

  it('says amounts in the old fractions', () => {
    expect(fractionWords(240)).toBe('முக்கால்');
    expect(fractionWords(180)).toBe('அரை மாகாணி');
    expect(fractionWords(3 * 320 + 80)).toBe('௩ கால்');
    expect(fractionWords(1)).toBe('முந்திரி');
    expect(fractionWords(319)).toBe('முக்கால் அரைக்கால் மாகாணி மா அரைக்காணி முந்திரி');
    expect(fractionWords(12)).toBe('அரைமா காணி');
    expect(fractionWords(0)).toBe('௦');
    expect(() => fractionWords(0.5)).toThrow();
  });

  it('counts நாழிகை from sunrise', () => {
    // 8 PM is 14 hours after 6 AM: 35 நாழிகை
    expect(toNazhigai(20 * 60)).toEqual({ nazhigai: 35, rest: 0 });
    expect(toNazhigai(6 * 60 + 30)).toEqual({ nazhigai: 1, rest: 6 });
    // before sunrise it is still the night of the day before
    expect(toNazhigai(5 * 60)).toEqual({ nazhigai: 57, rest: 12 });
    expect(fromNazhigai(35)).toBe(20 * 60);
    expect(fromNazhigai(60)).toBe(6 * 60);
    expect(fromNazhigai(5, 5 * 60 + 30)).toBe(7 * 60 + 30);
  });
});

describe('old ledgers in Tamil', () => {
  afterEach(() => setLang('en'));

  it('writes a ledger lead’s amounts in Tamil digits, in Tamil only', () => {
    const story = caseForRank(cf, 'junior');
    const lead = story.leads.find((l) => l.id === 'J1')!;
    expect(lead.numerals).toBe('tamil');
    expect(gridLabels(story, lead, 4, 'friendly').value(3)).toBe('3 coins');
    setLang('ta');
    const L = gridLabels(story, lead, 4, 'friendly');
    expect(L.value(3)).toBe('௩ காசு');
    expect(describeClaim({ kind: 'is', cell: [0, 0], value: 3 }, L, 'ledger')).toContain('௩ காசு');
    // a lead with no numerals keeps 0-9
    expect(gridLabels(story, { ...lead, numerals: undefined } as Lead, 4, 'friendly').value(3)).toBe('3 காசு');
  });

  it('writes a decode exhibit’s numbers in Tamil digits and still fills in its link clues', () => {
    const story = caseForRank(cf, 'detective');
    const answers: Answers = {};
    for (const l of story.leads) answers[l.id] = book[`${l.id}:detective`] as never;
    const p = book['L3b:detective'] as DecodePuzzle;
    setLang('ta');
    const lines = wordExhibits(story, p, answers, 'crime', 'tamil').flatMap((e) => e.lines);
    expect(lines.join(' ')).not.toMatch(/\$\d/);
    expect(lines.some((l) => l.includes('௯௬௧௮'))).toBe(true);
    expect(lines.some((l) => l.includes('[“'))).toBe(true);
    // a puzzle without link clues is dressed too
    const plain = { ...p, via: undefined } as DecodePuzzle;
    expect(wordExhibits(story, plain, answers, 'crime', 'old')[0].lines[2]).toContain('௬௲௯௱௰௮');
    expect(wordExhibits(story, plain, answers, 'crime')[0].lines[2]).toContain('$6918');
  });
});
