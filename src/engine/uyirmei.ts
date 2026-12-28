/**
 * The உயிர்மெய் cipher: a hidden Tamil word written as places on the Tamil letter chart (row-column, see
 * tamilLetters.ts). Each letter's row was moved on by a badge number, one number per letter, starting again when
 * the numbers run out; the player takes the numbers off (going round after row 18 to row 0), reads each letter off
 * the chart and types the word on the on-screen Tamil keyboard.
 *
 * Why it has exactly one answer: every place on the chart holds one letter, so undoing the moves gives one word,
 * recomputed from the data by `solveUyirmei`. A move read wrongly lands on another row, so on another letter (or on
 * the empty corner, which is no letter at all).
 *
 * The answer is the Tamil word in both languages. In English the chart carries a key in Latin letters, so a player
 * who does not read Tamil can still find each letter and match its shapes on the keyboard.
 */
import { showCarried } from './carry';
import type { Rng } from './rng';
import { letterAt, letterPlace, ROWS, tamilLetters } from './tamilLetters';

export interface UyirmeiData {
  variant: 'uyirmei';
  /** Each letter's place as written on the note: [row after the move, column]. */
  codes: [number, number][];
  key: number[];
}

/** Story words for a puzzle that names no pool of its own: harbor things, short to long. */
export const WORDS_TA = [
  'படகு', 'கயிறு', 'தராசு', 'மிதவை', 'விளக்கு', 'துடுப்பு', 'கப்பல்', 'நங்கூரம்', 'கலங்கரை', 'மீன்சந்தை', 'நகலகம்', 'பாய்மரம்',
  'கடிகாரம்', 'பெட்டகம்', 'உப்பளம்', 'அலைதாங்கி', 'மரப்பலகை', 'செப்புக்காசு', 'படகுத்துறை', 'மணிக்கூண்டு', 'ஏலக்கூடம்',
  'கதவுப்பூட்டு', 'காவல்நிலையம்', 'தபால்நிலையம்', 'நாணயப்பெட்டி', 'துறைமுகச்சாலை', 'சுங்கச்சாவடி', 'இரும்புப்பெட்டி',
  'மீன்பிடிப்படகு', 'எண்ணெய்விளக்கு', 'சரக்குக்கப்பல்', 'கணக்குப்புத்தகம்', 'கலங்கரைவிளக்கம்',
];

const mod = (n: number, m: number) => ((n % m) + m) % m;

/** How many letters a word at this level may have. */
export const uyirmeiFit = (level: number): [number, number] => [2 + level, 4 + level * 2];

export function solveUyirmei(d: UyirmeiData): string {
  const out: string[] = [];
  for (const [i, [r, c]] of d.codes.entries()) {
    const l = letterAt(mod(r - d.key[i % d.key.length], ROWS), c);
    if (!l) return '';
    out.push(l);
  }
  return out.join('');
}

/** The numbers carried in: the badge's first two. */
export const uyirmeiCarried = (d: UyirmeiData) => d.key.slice(0, 2);

export const uyirmeiWithCarry = (d: UyirmeiData, i: number, v: number): UyirmeiData => ({ ...d, key: d.key.map((k, j) => (j === i ? v : k)) });

const codeLine = (d: UyirmeiData) => d.codes.map(([r, c]) => `${r}-${c}`).join('  ');
const keyLine = (d: UyirmeiData, carry?: number[]) => d.key.map((k, i) => showCarried(carry, i, k)).join('-');

/** The English exhibit lines, which the engine's checks read. */
export const uyirmeiLines = (d: UyirmeiData, carry?: number[]) => [codeLine(d), keyLine(d, carry)];

/** Does this word suit the chart? Null when it does, else why not. */
export function tamilWordProblem(w: string): string | null {
  const ls = tamilLetters(w);
  if (!ls) return `"${w}" has a letter that is not on the Tamil letter chart`;
  if (ls.length < 3 || ls.length > 12) return `"${w}" is not 3 to 12 Tamil letters`;
  return null;
}

/** `answer` fixes the hidden word when the story names it; the word is still drawn (and dropped), so the key is the same either way. */
export function genUyirmei(level: number, rng: Rng, carry?: number[], words?: string[], answer?: string) {
  const [lo, hi] = uyirmeiFit(level);
  const fit = (words ?? WORDS_TA).filter((w) => {
    const n = tamilLetters(w)!.length;
    return n >= lo && n <= hi;
  });
  const drawn = rng.pick(fit.length ? fit : (words as string[])); // the generic list always has a fit, so a pool is the only way to get here
  const plain = answer ?? drawn;
  const key = Array.from({ length: 2 + Math.min(level, 3) }, (_, i) => {
    // always draw, so the same seed gives the same puzzle whatever is carried in
    const drawn = rng.int(1, 9);
    return carry && i < 2 ? carry[i] : drawn;
  });
  const codes = tamilLetters(plain)!.map((l, i): [number, number] => {
    const [r, c] = letterPlace(l);
    return [mod(r + key[i % key.length], ROWS), c];
  });
  const data: UyirmeiData = { variant: 'uyirmei', codes, key };
  const [code, badge] = uyirmeiLines(data, carry);
  return {
    data,
    exhibits: [
      { title: 'The coded note', lines: [code] },
      { title: 'Badge number on the desk', lines: [badge] },
      {
        title: 'Note in the margin',
        lines: [
          'Each pair is a row and a column on the Tamil letter chart. The row of letter 1 was moved on by the first badge number, letter 2 by the second, and so on; when the numbers run out, start again.',
          'Take the numbers off the rows (going back past row 0 brings you to row 18) and read each letter off the chart.',
        ],
      },
    ],
    question: 'Read the letters off the chart and type the hidden Tamil word on the Tamil keyboard.',
  };
}

export const uyirmeiFits = (d: UyirmeiData, carry: number[] | undefined, text: string) => uyirmeiLines(d, carry).every((l) => text.includes(l));

/** The exhibits and question in Tamil, from the same data. */
export function uyirmeiExhibitsTa(d: UyirmeiData, carry?: number[]) {
  return {
    exhibits: [
      { title: 'குறியீட்டுக் குறிப்பு', lines: [codeLine(d)] },
      { title: 'மேசையில் இருந்த பதக்க எண்', lines: [keyLine(d, carry)] },
      {
        title: 'ஓரத்தில் எழுதிய குறிப்பு',
        lines: [
          'ஒவ்வொரு இணையும் தமிழ் எழுத்து அட்டவணையின் ஒரு வரிசையும் ஒரு நெடுவரிசையும். முதல் எழுத்தின் வரிசை பதக்கத்தின் முதல் எண் அளவு முன்னே நகர்த்தப்பட்டது, இரண்டாம் எழுத்தின் வரிசை இரண்டாம் எண் அளவு; எண்கள் தீர்ந்தால் மீண்டும் முதலிலிருந்து.',
          'வரிசைகளிலிருந்து அந்த எண்களைக் கழியுங்கள் (வரிசை 0-க்குப் பின்னால் போனால் வரிசை 18-க்கு வருவீர்கள்), ஒவ்வொரு எழுத்தையும் அட்டவணையில் படியுங்கள்.',
        ],
      },
    ],
    question: 'அட்டவணையில் எழுத்துகளைப் படித்து, மறைந்த சொல்லைத் தமிழ் விசைப்பலகையில் தட்டச்சு செய்யுங்கள்.',
  };
}
