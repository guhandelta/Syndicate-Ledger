/**
 * குழூஉக்குறி: a trade's private words. Here the gang writes its numbers in its own code, one flower name for each
 * digit, so a tally scribbled on a crate reads "Thamarai Malli + Alli Kuvalai = Mullai Thazhai Vaagai".
 *
 * The player is given a few of the gang's sums in code and the meaning of two words (printed on a scrap, or carried in
 * from an earlier lead). Working the sums column by column, as in a sum where letters stand for digits, gives the
 * other words. The answer is the number in the last note, in ordinary digits.
 *
 * Rules: each word stands for one digit and no two words for the same one; a number never starts with the word for 0.
 *
 * Why it has exactly one answer: `solveKuzhuu` tries every way of giving the words digits that fits the two known
 * words, checking each sum as soon as all its words have digits, and returns '' unless every way that fits reads the
 * last note the same. The generator keeps a puzzle only when that search gives back the number it hid, and when
 * leaving out either known word would no longer settle it.
 *
 * The words are the gang's own code in the manner of குழூஉக்குறி, not a recorded trade's words.
 */
import { carryToken } from './carry';
import type { Rng } from './rng';

/** The code words, Tamil with the Latin spelling English shows (drafts, for checking). */
export const CODE_WORDS: { ta: string; en: string }[] = [
  { ta: 'மல்லி', en: 'Malli' }, { ta: 'முல்லை', en: 'Mullai' }, { ta: 'தாமரை', en: 'Thamarai' }, { ta: 'அல்லி', en: 'Alli' },
  { ta: 'செண்பகம்', en: 'Shenbagam' }, { ta: 'தாழை', en: 'Thazhai' }, { ta: 'குவளை', en: 'Kuvalai' }, { ta: 'வாகை', en: 'Vaagai' },
  { ta: 'கொன்றை', en: 'Kondrai' }, { ta: 'பிச்சி', en: 'Pichi' },
];

export interface KuzhuuData {
  variant: 'kuzhuu';
  /** The words in play (indexes into CODE_WORDS). */
  words: number[];
  /** The sums, each number as word positions (indexes into `words`), first digit first: a + b = c. */
  sums: { a: number[]; b: number[]; c: number[] }[];
  /** Two words whose digits are told: [word position, digit]. */
  known: [number, number][];
  /** The last note's number, as word positions. */
  note: number[];
}

const value = (num: number[], dig: number[]) => num.reduce((v, w) => v * 10 + dig[w], 0);

/** The lowest `k` digits of a number written as word positions (all of it when it is shorter). */
const low = (num: number[], k: number) => num.slice(Math.max(0, num.length - k));

/** Every reading of the last note that fits the sums and the known words. */
export function kuzhuuReadings(d: KuzhuuData): Set<number> {
  const n = d.words.length;
  const dig = new Array<number>(n).fill(-1);
  const used = new Array<boolean>(10).fill(false);
  const leading = new Set<number>([...d.sums.flatMap((s) => [s.a, s.b, s.c]), d.note].filter((x) => x.length > 1).map((x) => x[0]));
  // words are given digits column by column from the right, as the sums are worked by hand
  const order: number[] = [];
  const add = (w: number) => { if (!order.includes(w)) order.push(w); };
  for (const [w] of d.known) add(w);
  const width = Math.max(0, ...d.sums.map((s) => s.c.length));
  for (let k = 1; k <= width; k++) for (const s of d.sums) for (const x of [s.a, s.b, s.c]) if (k <= x.length) add(x[x.length - k]);
  for (const w of d.note) add(w);
  for (let w = 0; w < n; w++) add(w);
  // each sum's lowest k columns are checked (modulo 10^k) once all their words have digits; the whole sum exactly
  const checkAt = order.map(() => [] as { s: KuzhuuData['sums'][number]; k: number }[]);
  for (const s of d.sums) {
    for (let k = 1; k <= s.c.length; k++) {
      const ws = [...low(s.a, k), ...low(s.b, k), ...low(s.c, k)];
      checkAt[Math.max(...ws.map((w) => order.indexOf(w)))].push({ s, k });
    }
  }
  const holds = ({ s, k }: { s: KuzhuuData['sums'][number]; k: number }) => {
    const diff = value(low(s.a, k), dig) + value(low(s.b, k), dig) - value(low(s.c, k), dig);
    return k === s.c.length ? diff === 0 : diff % 10 ** k === 0;
  };
  const known = new Map(d.known);
  const out = new Set<number>();
  const step = (i: number) => {
    if (i === n) {
      out.add(value(d.note, dig));
      return;
    }
    const w = order[i];
    for (let v = 0; v <= 9; v++) {
      if (used[v] || (known.has(w) && known.get(w) !== v) || (v === 0 && leading.has(w))) continue;
      dig[w] = v;
      used[v] = true;
      if (checkAt[i].every(holds)) step(i + 1);
      used[v] = false;
      dig[w] = -1;
    }
  };
  step(0);
  return out;
}

/** Recomputes the answer from the data alone; '' when the note can be read more than one way, or not at all. */
export function solveKuzhuu(d: KuzhuuData): string {
  if (d.words.length > 10 || new Set(d.words).size !== d.words.length || d.note.length === 0) return '';
  const r = kuzhuuReadings(d);
  return r.size === 1 ? String([...r][0]) : '';
}

/** The two carried numbers: the digits of the two known words. */
export const kuzhuuCarried = (d: KuzhuuData): number[] => d.known.map(([, v]) => v);

/** The same puzzle with carried number `i` changed. */
export const kuzhuuWithCarry = (d: KuzhuuData, i: number, v: number): KuzhuuData => ({ ...d, known: d.known.map((k, j) => (j === i ? [k[0], v] : k)) });

type Lang = 'en' | 'ta';
const word = (d: KuzhuuData, w: number, lang: Lang) => CODE_WORDS[d.words[w]][lang];
const num = (d: KuzhuuData, x: number[], lang: Lang) => x.map((w) => word(d, w, lang)).join(' ');
const sumLine = (d: KuzhuuData, s: KuzhuuData['sums'][number], lang: Lang) => `${num(d, s.a, lang)} + ${num(d, s.b, lang)} = ${num(d, s.c, lang)}`;
const knownLine = (d: KuzhuuData, i: number, lang: Lang, carry?: number[]) => {
  const [w, v] = d.known[i];
  const shown = carry ? carryToken(i) : String(v);
  return lang === 'en' ? `${word(d, w, 'en')} is ${shown}.` : `${word(d, w, 'ta')} = ${shown}.`;
};

/** The exhibit lines that carry the data (English, the wording the checks read). */
export const kuzhuuLines = (d: KuzhuuData, carry?: number[]) => [
  ...d.sums.map((s) => sumLine(d, s, 'en')),
  ...d.known.map((_, i) => knownLine(d, i, 'en', carry)),
  `Send ${num(d, d.note, 'en')} crates.`,
];

const words = (d: KuzhuuData) => d.words.map((i) => `${CODE_WORDS[i].en} (${CODE_WORDS[i].ta})`).join(', ');

/** The same puzzle worded in Tamil, from the same data. */
export function kuzhuuExhibitsTa(d: KuzhuuData, carry?: number[]) {
  return {
    exhibits: [
      { title: 'பெட்டிகளில் கிறுக்கிய கணக்குகள்', lines: d.sums.map((s) => sumLine(d, s, 'ta')) },
      { title: 'துண்டுச் சீட்டு', lines: d.known.map((_, i) => knownLine(d, i, 'ta', carry)) },
      {
        title: 'அவர்களின் குழூஉக்குறி',
        lines: [
          'ஒவ்வொரு பூவின் பெயரும் ஓர் இலக்கம்; இரண்டு பெயர்களுக்கு ஒரே இலக்கம் இல்லை. எந்த எண்ணும் 0-க்கான பெயரில் தொடங்குவதில்லை.',
          `கடைசிக் குறிப்பு: ${num(d, d.note, 'ta')} பெட்டிகள் அனுப்பு.`,
        ],
      },
    ],
    question: 'கடைசிக் குறிப்பில் எத்தனை பெட்டிகள்? எண்ணைத் தட்டச்சு செய்யுங்கள்.',
  };
}

const LEVELS = [
  { words: 6, sums: 2, len: 2, note: 3 },
  { words: 7, sums: 2, len: 2, note: 3 },
  { words: 8, sums: 2, len: 3, note: 3 },
  { words: 9, sums: 2, len: 3, note: 4 },
];

/** Carried numbers (two): the digits of the two known words (1 to 9). */
export function genKuzhuu(level: number, rng: Rng, carry?: number[]) {
  const L = LEVELS[level - 1];
  for (;;) {
    const digits = rng.shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]).slice(0, L.words);
    // the two known words come first; carried digits must be among the words, and not 0
    if (carry) {
      if (carry[0] === carry[1]) throw new Error('kuzhuu: the two carried digits must differ');
      const rest = digits.filter((v) => !carry.includes(v));
      digits.splice(0, digits.length, carry[0], carry[1], ...rest.slice(0, L.words - 2));
    } else if (digits[0] === 0 || digits[1] === 0) continue;
    const pos = new Map(digits.map((v, i) => [v, i]));
    const toWords = (n: number) => [...String(n)].map((c) => pos.get(Number(c)));
    const fits = (n: number) => toWords(n).every((w) => w !== undefined);
    const sums: KuzhuuData['sums'] = [];
    const lo = 10 ** (L.len - 1);
    for (let t = 0; t < 400 && sums.length < L.sums; t++) {
      const a = rng.int(lo, 10 ** L.len - 1);
      const b = rng.int(lo, 10 ** L.len - 1);
      if (!fits(a) || !fits(b) || !fits(a + b)) continue;
      sums.push({ a: toWords(a) as number[], b: toWords(b) as number[], c: toWords(a + b) as number[] });
    }
    if (sums.length < L.sums) continue;
    // the note uses only words that the sums or the scrap pin down
    const seen = new Set<number>([0, 1, ...sums.flatMap((x) => [...x.a, ...x.b, ...x.c])]);
    const pool = digits.filter((_, i) => seen.has(i));
    const noteDigits = Array.from({ length: L.note }, () => rng.pick(pool));
    if (noteDigits[0] === 0) continue;
    const target = Number(noteDigits.join(''));
    const order = rng.shuffle(CODE_WORDS.map((_, i) => i)).slice(0, L.words);
    const data: KuzhuuData = { variant: 'kuzhuu', words: order, sums, known: [[0, digits[0]], [1, digits[1]]], note: toWords(target) as number[] };
    if (solveKuzhuu(data) !== String(target)) continue;
    // each known word is needed
    if (data.known.some((_, i) => solveKuzhuu({ ...data, known: data.known.filter((__, j) => j !== i) }) !== '')) continue;
    return {
      data,
      exhibits: [
        { title: 'Tallies scribbled on the crates', lines: data.sums.map((s) => sumLine(data, s, 'en')) },
        { title: 'A scrap of paper', lines: data.known.map((_, i) => knownLine(data, i, 'en', carry)) },
        {
          title: 'Their code (குழூஉக்குறி)',
          lines: [
            `Each flower name stands for one digit, and no two names for the same digit: ${words(data)}. No number starts with the name for 0.`,
            `The last note: Send ${num(data, data.note, 'en')} crates.`,
          ],
        },
      ],
      question: 'How many crates does the last note ask for? Type the number.',
    };
  }
}
