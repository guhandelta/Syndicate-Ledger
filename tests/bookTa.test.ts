import { afterEach, describe, expect, it } from 'vitest';
import { BOOK_TA, bookAnswerTa, bookWordTa } from '../src/engine/bookTa';
import { BOOK_WORDS, generateDecode, isDecodeCorrect } from '../src/engine/decode';
import { decodeMessage, decodeMessageTa, encodeMessage, encodeMessageTa, shiftTamil } from '../src/engine/cipher';
import { refNumber } from '../src/engine/via';
import { lineTa } from '../src/game/decodeLinesTa';
import { setLang } from '../src/game/lang';
import caseFile from '../cases/case-01-harbor-ledger.json';
import type { CaseFile } from '../src/game/caseTypes';

afterEach(() => setLang('en'));

describe('the book cipher in Tamil', () => {
  it('has one Tamil word, with no space, for every book word, and no two share one', () => {
    const cf = caseFile as unknown as CaseFile;
    const story = cf.leads.flatMap((l) => (l.type === 'decode' && l.decode?.variant === 'book' ? (l.decode.words ?? []) : []));
    for (const w of [...BOOK_WORDS, ...story]) expect(BOOK_TA[w], w).toMatch(/^[\u0B80-\u0BFF]+$/);
    expect(new Set(Object.values(BOOK_TA)).size).toBe(Object.keys(BOOK_TA).length);
    expect(bookWordTa('NOTAWORD')).toBe('NOTAWORD');
  });

  it('shows the pages in Tamil and takes the answer typed in either language', () => {
    const p = generateDecode({ variant: 'book', level: 2, seed: 7 });
    expect(isDecodeCorrect(p, p.answer)).toBe(true);
    expect(isDecodeCorrect(p, bookAnswerTa(p.answer))).toBe(true);
    expect(isDecodeCorrect(p, 'நங்கூரம்')).toBe(false);
    const page = p.exhibits[1].lines[0];
    expect(lineTa(page)).toMatch(/^ப1 வ1: [\u0B80-\u0BFF ]+$/);
  });

  it('is quoted by where a word stands, which reads the same in both languages', () => {
    const p = generateDecode({ variant: 'book', level: 2, seed: 7 });
    const picks = (p.data as { picks: [number, number, number][] }).picks;
    expect(refNumber(p, { kind: 'pick', i: 1, part: 0 })).toBe(picks[1][0]);
    expect(refNumber(p, { kind: 'pick', i: 1, part: 2 })).toBe(picks[1][2]);
    // a save from before still quotes a word's length
    expect(refNumber(p, { kind: 'wordLen', i: 0 })).toBe(p.answer.split(' ')[0].length);
  });
});

describe('the ice house scrap in Tamil', () => {
  it('moves each consonant on down the rows by the digit of its place, keeping the vowel sign, and reads back', () => {
    expect(shiftTamil('டி', 1)).toBe('ணி');
    expect(shiftTamil('ன்', 1)).toBe('க்');
    expect(shiftTamil('க', -1)).toBe('ன');
    const code = [3, 1, 4, 2];
    const scrap = encodeMessageTa('டிப்தான்', code);
    expect(decodeMessageTa(scrap, code).join('')).toBe('டிப்தான்');
    expect(decodeMessageTa(scrap, [3, 0, 0, 0])).toEqual(['டி', '·', '·', '·']);
    // the English scrap is untouched
    expect(decodeMessage(encodeMessage('TIPS', code), code)).toBe('TIPS');
  });
});
