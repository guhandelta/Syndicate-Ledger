import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { carryMatters, generateDecode, isDecodeCorrect, normalizeAnswer, solveDecode, verifyDecode, wordPoolProblem, type DecodePuzzle } from '../src/engine/decode';
import { backspace, endsInConsonant, EXTRA_KEYS, keyboardRows, letterAt, letterPlace, MEI, MEI_EN, ROWS, tamilLetters, UYIR, UYIR_EN } from '../src/engine/tamilLetters';
import { solveUyirmei, tamilWordProblem, uyirmeiExhibitsTa, uyirmeiFit, WORDS_TA } from '../src/engine/uyirmei';
import { lettersOf, refNumber } from '../src/engine/via';
import type { CaseFile, PuzzleBook } from '../src/game/caseTypes';
import { decodeWords } from '../src/game/decodeWords';
import { setLang } from '../src/game/lang';
import { wordExhibits } from '../src/game/links';
import { caseForRank } from '../src/game/rankStory';

const cf = JSON.parse(readFileSync('cases/case-01-harbor-ledger.json', 'utf8')) as CaseFile;
const shipped = JSON.parse(readFileSync('cases/case-01-harbor-ledger/puzzles.json', 'utf8')) as PuzzleBook;
const answersFor = (rank: string) => Object.fromEntries(Object.entries(shipped).filter(([k]) => k.endsWith(`:${rank}`)).map(([k, p]) => [k.split(':')[0], p]));

describe('the Tamil letter chart', () => {
  afterEach(() => setLang('en'));

  it('has 12 vowels, 18 consonants and the 216 letters where they meet', () => {
    expect(UYIR).toHaveLength(12);
    expect(MEI).toHaveLength(18);
    expect(UYIR_EN).toHaveLength(12);
    expect(MEI_EN).toHaveLength(18);
    expect(ROWS).toBe(19);
    const joined = new Set<string>();
    for (let r = 1; r <= 18; r++) for (let c = 1; c <= 12; c++) joined.add(letterAt(r, c));
    expect(joined.size).toBe(216);
  });

  it('puts each letter in one place and reads it back', () => {
    expect(letterAt(1, 1)).toBe('க');
    expect(letterAt(1, 2)).toBe('கா');
    expect(letterAt(10, 0)).toBe('ம்');
    expect(letterAt(0, 1)).toBe('அ');
    expect(letterAt(0, 0)).toBe('');
    expect(letterAt(19, 1)).toBe('');
    expect(letterAt(1, 13)).toBe('');
    expect(letterAt(-1, 1)).toBe('');
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c <= 12; c++) {
        const l = letterAt(r, c);
        if (l) expect(letterPlace(l)).toEqual([r, c]);
      }
    expect(() => letterPlace('x')).toThrow(/not a letter/);
    expect(() => letterPlace('கஂ')).toThrow(/not a letter/);
  });

  it('splits a written word into its letters', () => {
    expect(tamilLetters('துறைமுகம்')).toEqual(['து', 'றை', 'மு', 'க', 'ம்']);
    expect(tamilLetters('அங்காடி')).toEqual(['அ', 'ங்', 'கா', 'டி']);
    // a vowel sign typed in two parts is joined first
    expect(tamilLetters('கொ'.normalize('NFD'))).toEqual(['கொ']);
    expect(tamilLetters('')).toBeNull();
    expect(tamilLetters('ஸ்ரீ')).toBeNull();
    expect(tamilLetters('கடல் வழி')).toBeNull();
  });

  it('lays out a keyboard whose vowel keys turn into vowel signs after a consonant', () => {
    const plain = keyboardRows(false);
    const signs = keyboardRows(true);
    const faces = (rows: [string, string][][]) => rows.flat().map(([, t]) => t);
    for (const l of [...UYIR, ...MEI, ...EXTRA_KEYS]) expect(faces(plain)).toContain(l);
    expect(faces(signs)).toContain('்');
    for (const s of ['ா', 'ி', 'ீ', 'ு', 'ூ', 'ெ', 'ே', 'ை', 'ொ', 'ோ', 'ௌ']) expect(faces(signs)).toContain(s);
    expect(faces(signs)).not.toContain('அ');
    expect(signs[0][0]).toEqual(['◌்', '்']);
    expect(plain.map((r) => r.length)).toEqual(signs.map((r) => r.length));
    // typing a word key by key: the signs show only while a consonant waits for one
    let typed = '';
    const seen: boolean[] = [];
    for (const key of ['அ', 'ங', '்', 'க', 'ா', 'ட', 'ி']) {
      typed += key;
      seen.push(endsInConsonant(typed));
    }
    expect(typed.normalize('NFC')).toBe('அங்காடி');
    expect(seen).toEqual([false, true, false, true, false, true, false]);
    expect(endsInConsonant('')).toBe(false);
    expect(endsInConsonant('க்ஷ')).toBe(true);
    expect(backspace('கொ'.normalize('NFD'))).toBe('க');
    expect(backspace('')).toBe('');
  });
});

describe('the உயிர்மெய் cipher', () => {
  afterEach(() => setLang('en'));

  it('builds puzzles with one answer at every level, with and without carried numbers', () => {
    for (let level = 1; level <= 4; level++) {
      const [lo, hi] = uyirmeiFit(level);
      for (let seed = 1; seed <= 25; seed++) {
        const p = generateDecode({ variant: 'uyirmei', level, seed });
        expect(verifyDecode(p)).toBe(true);
        expect(WORDS_TA).toContain(p.answer);
        expect(p.size).toBe(tamilLetters(p.answer)!.length);
        expect(p.size).toBeGreaterThanOrEqual(lo);
        expect(p.size).toBeLessThanOrEqual(hi);
        const carried = generateDecode({ variant: 'uyirmei', level, seed, carry: [3, 4] });
        expect(verifyDecode(carried)).toBe(true);
        expect(carryMatters(carried)).toBe(true);
        expect(carried.exhibits[1].lines[0]).toMatch(/^‹1›-‹2›/);
      }
    }
  });

  it('takes the answer typed with tiles or a Tamil keyboard, and nothing else', () => {
    const p = generateDecode({ variant: 'uyirmei', level: 2, seed: 3 });
    expect(isDecodeCorrect(p, ` ${p.answer} `)).toBe(true);
    expect(isDecodeCorrect(p, p.answer.normalize('NFD'))).toBe(true);
    expect(isDecodeCorrect(p, tamilLetters(p.answer)!.slice(1).join(''))).toBe(false);
    expect(normalizeAnswer('Harbor 9')).toBe('HARBOR 9');
  });

  it('reads no letter where a wrong move lands on the empty corner', () => {
    expect(solveUyirmei({ variant: 'uyirmei', codes: [[2, 0]], key: [2] })).toBe('');
    expect(solveUyirmei({ variant: 'uyirmei', codes: [[0, 1]], key: [1] })).toBe('ன');
  });

  it('draws from the story\'s own Tamil words, and checks them', () => {
    const own = ['சந்தை', 'கோயில்', 'கடற்கரை', 'கிடங்கு', 'பாலம்', 'துறைமுகம்'];
    expect(wordPoolProblem(own, 'uyirmei')).toBeNull();
    expect(own).toContain(generateDecode({ variant: 'uyirmei', level: 1, seed: 5, words: own }).answer);
    // none fits a Chief puzzle's length, so the pool is used as it is
    expect(own).toContain(generateDecode({ variant: 'uyirmei', level: 4, seed: 5, words: own }).answer);
    expect(wordPoolProblem([...own.slice(1), 'ஸ்ரீ'], 'uyirmei')).toMatch(/not on the Tamil letter chart/);
    expect(wordPoolProblem([...own.slice(1), 'கடை'], 'uyirmei')).toMatch(/not 3 to 12/);
    expect(wordPoolProblem([...own.slice(1), own[1]], 'uyirmei')).toMatch(/twice/);
    expect(wordPoolProblem(own)).toMatch(/capital letters/);
    expect(tamilWordProblem('கலங்கரைவிளக்கம்')).toBeNull();
    for (const w of WORDS_TA) expect(tamilWordProblem(w), w).toBeNull();
    expect(() => generateDecode({ variant: 'uyirmei', level: 1, seed: 1, words: ['HARBOR', 'BASKET', 'LANTERN', 'BUNTING', 'BALLOON', 'PARADE'] })).toThrow(/word pool/);
  });

  it('is worded in Tamil from the same data when the game is in Tamil', () => {
    const p = generateDecode({ variant: 'uyirmei', level: 3, seed: 4, carry: [2, 5] });
    expect(decodeWords(p).exhibits).toBe(p.exhibits);
    setLang('ta');
    const ta = decodeWords(p);
    expect(ta).toEqual(uyirmeiExhibitsTa(p.data as Extract<DecodePuzzle['data'], { variant: 'uyirmei' }>, p.carry));
    expect(ta.exhibits[0].lines[0]).toBe(p.exhibits[0].lines[0]);
    expect(ta.exhibits[1].lines[0]).toBe(p.exhibits[1].lines[0]);
    const text = [ta.question, ...ta.exhibits.flatMap((e) => [e.title, ...e.lines])].join(' ');
    expect(text).not.toMatch(/[A-Za-z]/);
  });

  it('is quoted by a letter\'s row on the chart, in both languages', () => {
    const src = shipped['J3a:junior'] as DecodePuzzle;
    expect(src.variant).toBe('uyirmei');
    expect(solveDecode(src.data)).toBe(src.answer);
    const letters = lettersOf(src);
    expect(refNumber(src, { kind: 'letter', p: 1 })).toBe(letterPlace(letters[1])[0]);
    expect(lettersOf(shipped['L2:detective'] as DecodePuzzle)).toEqual([...(shipped['L2:detective'] as DecodePuzzle).answer]);
    const next = shipped['J4a:junior'] as DecodePuzzle;
    expect(next.via?.some((v) => v.lead === 'J3a' && v.ref.kind === 'letter')).toBe(true);
    const answers = answersFor('junior');
    const junior = caseForRank(cf, 'junior');
    const en = wordExhibits(junior, next, answers, 'crime').flatMap((e) => e.lines).join(' ');
    expect(en).toMatch(/row number on the Tamil letter chart \(க is 1\)/);
    setLang('ta');
    const ta = wordExhibits(junior, next, answers, 'crime').flatMap((e) => e.lines).join(' ');
    expect(ta).toMatch(/தமிழ் எழுத்து அட்டவணையில் இருக்கும் வரிசையின் எண் \(க = 1\)/);
  });
});
