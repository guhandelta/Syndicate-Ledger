/**
 * The clerk's day book, written with the Tamil accounting signs.
 *
 * Two copies of one day's book differ in exactly one line, where two neighbouring digits were swapped (as in the
 * twin ledger, memory.ts). Here each line is money in or money out, and a repeated amount is written "as above":
 *
 *   ௷ வரவு    money in, added
 *   ௶ பற்று   money out, taken away
 *   ௸ மேற்படி  the same amount as the line above
 *
 * The genuine copy is the one whose money in less money out divides by 11. A swap of two neighbouring digits always
 * moves a total off a multiple of 11, so exactly one copy passes. The book is built so that reading it without the
 * signs fails: the plain sum of the genuine copy does not divide by 11, and the "as above" amount does not either, so
 * skipping it breaks the total too. English mode words the same signs as "in", "out" and "as above".
 *
 * Signs from the Tamil block of Unicode (U+0BF3 to U+0BFA); see docs/RULEBOOK.md section 9b.
 */
import { carryToken } from './carry';
import { isNeighbourSwap } from './memory';
import type { Rng } from './rng';

export const CREDIT = '௷';
export const DEBIT = '௶';
export const DITTO = '௸';

export interface DaybookData {
  variant: 'daybook';
  names: string[];
  /** 1 for money in, -1 for money out, one per line. */
  signs: (1 | -1)[];
  a: number[];
  b: number[];
  /** The line written "as above": its amount is the one on the line before, in both copies. */
  ditto: number;
}

const mod11 = (n: number) => ((n % 11) + 11) % 11;
const signed = (xs: number[], signs: (1 | -1)[]) => xs.reduce((s, v, i) => s + signs[i] * v, 0);

/** Recomputes the answer from the data alone; '' when the book does not give exactly one answer. */
export function solveDaybook(d: DaybookData): string {
  if (d.a.length !== d.b.length || d.signs.length !== d.a.length) return '';
  if (d.ditto < 1 || d.ditto >= d.a.length || d.a[d.ditto] !== d.a[d.ditto - 1] || d.b[d.ditto] !== d.b[d.ditto - 1]) return '';
  const diffs = d.a.flatMap((v, i) => (v === d.b[i] ? [] : [i]));
  if (diffs.length !== 1 || !isNeighbourSwap(d.a[diffs[0]], d.b[diffs[0]])) return '';
  const aGood = mod11(signed(d.a, d.signs)) === 0;
  const bGood = mod11(signed(d.b, d.signs)) === 0;
  if (aGood === bGood) return '';
  return String((aGood ? d.a : d.b)[diffs[0]]);
}

/** The two carried numbers: the leading digits of the first two lines, which both copies share. */
export const daybookCarried = (d: DaybookData): number[] => [Number(String(d.a[0])[0]), Number(String(d.a[1])[0])];

/** The same book with carried number `i` changed: the leading digit of that line, in both copies. */
export function daybookWithCarry(d: DaybookData, i: number, value: number): DaybookData {
  const lead = (v: number[]) => v.map((x, j) => (j === i ? Number(String(value) + String(x).slice(1)) : x));
  return { ...d, a: lead(d.a), b: lead(d.b) };
}

type Words = { copy: [string, string]; in: string; out: string; ditto: string; same: string; comma: boolean; name: (n: string) => string };

const EN: Words = {
  copy: ['Copy A', 'Copy B'],
  in: 'in',
  out: 'out',
  ditto: 'as above',
  same: 'the same as copy A',
  comma: true,
  name: (n) => n,
};

/** The goods' names in Tamil (drafts, for checking). */
export const GOODS_TA: Record<string, string> = {
  Rope: 'கயிறு', Paint: 'வண்ணம்', Crates: 'பெட்டிகள்', Nets: 'வலைகள்', Oil: 'எண்ணெய்', Salt: 'உப்பு',
  Ice: 'பனிக்கட்டி', Lamps: 'விளக்குகள்', Tar: 'தார்', Timber: 'மரம்', Sailcloth: 'பாய்த்துணி', Barrels: 'பீப்பாய்கள்',
};

const TA: Words = {
  copy: ['படி அ', 'படி ஆ'],
  in: CREDIT,
  out: DEBIT,
  ditto: DITTO,
  same: 'படி அ போலவே',
  comma: false,
  name: (n) => GOODS_TA[n],
};

function bookLines(d: DaybookData, w: Words, carry?: number[]): string[] {
  const sign = (i: number) => (d.signs[i] === 1 ? w.in : w.out);
  // the Tamil signs stand right before the amount; the English words take a comma before "as above"
  const join = (i: number, rest: string) => (w.comma && !rest.startsWith('$') ? `${sign(i)}, ${rest}` : `${sign(i)} ${rest}`);
  const amount = (v: number[], i: number, copy: 0 | 1) => {
    if (i === d.ditto) return join(i, w.ditto);
    if (carry && i < 2) return copy === 0 ? join(i, `$${carryToken(i)}${String(v[i]).slice(1)}`) : join(i, w.same);
    return join(i, `$${v[i]}`);
  };
  return [
    ...d.names.map((n, i) => `${w.copy[0]}, ${w.name(n)}: ${amount(d.a, i, 0)}`),
    ...d.names.map((n, i) => `${w.copy[1]}, ${w.name(n)}: ${amount(d.b, i, 1)}`),
  ];
}

/** The exhibit lines that carry the data (English, the wording the checks read). */
export const daybookLines = (d: DaybookData, carry?: number[]) => bookLines(d, EN, carry);

const NOTE_EN = [
  'Money "in" is added and money "out" is taken away; "as above" repeats the amount on the line above.',
  'One line in one copy was altered by swapping two neighbouring digits. The genuine copy is the one whose money in less money out divides by 11 exactly (a total below zero counts too).',
];
const NOTE_TA = [
  `${CREDIT} வரவு: வந்த பணம், கூட்டுங்கள். ${DEBIT} பற்று: போன பணம், கழியுங்கள். ${DITTO} மேற்படி: மேல் வரியில் உள்ள அதே தொகை.`,
  'ஒரு படியில் ஒரு வரியின் அடுத்தடுத்த இரண்டு இலக்கங்கள் இடம் மாற்றி எழுதப்பட்டுள்ளன. வரவிலிருந்து பற்றைக் கழித்த மொத்தம் 11 ஆல் மீதியின்றி வகுபடும் படியே உண்மையானது (மொத்தம் பூஜ்யத்துக்குக் கீழே போனாலும் சரி).',
];

/** The day book worded in Tamil, with the signs themselves, from the same data. */
export function daybookExhibitsTa(d: DaybookData, carry?: number[]) {
  return {
    exhibits: [
      { title: 'ஒரே நாள் கணக்கின் இரண்டு படிகள்', lines: bookLines(d, TA, carry) },
      { title: 'தணிக்கையாளர் குறிப்பு', lines: NOTE_TA },
    ],
    question: 'மாற்றப்பட்ட வரியின் உண்மையான தொகை என்ன? டாலர் எண்ணைத் தட்டச்சு செய்யுங்கள்.',
  };
}

const GOODS = Object.keys(GOODS_TA);

const swapAt = (n: number, at: number): number => {
  const s = [...String(n)];
  [s[at], s[at + 1]] = [s[at + 1], s[at]];
  return Number(s.join(''));
};

/**
 * Carried numbers (two): the leading digits of the first two lines. `net` says which way the genuine copy's money
 * goes in all, when the story's fact says it ("out": more paid out than taken in).
 */
export function genDaybook(level: number, rng: Rng, carry?: number[], net?: 'in' | 'out') {
  const count = 4 + level;
  const digits = level >= 3 ? 4 : 3;
  const lo = 10 ** (digits - 1);
  const hi = 10 ** digits - 1;
  const first = carry ? 2 : 0;
  for (;;) {
    const names = rng.shuffle(GOODS.slice()).slice(0, count);
    const genuine = names.map((_, i) => {
      const v = rng.int(lo, hi);
      return carry && i < 2 ? carry[i] * lo + (v % lo) : v;
    });
    const signs = names.map(() => (rng.next() < 0.5 ? 1 : -1) as 1 | -1);
    const above = rng.int(first, count - 2);
    genuine[above + 1] = genuine[above];
    const ditto = above + 1;
    const free = names.map((_, i) => i).filter((i) => i >= first && i !== above && i !== ditto);
    const at = free[rng.int(0, free.length - 1)];
    const altered = swapAt(genuine[at], rng.int(0, digits - 2));
    // money both ways; the signs and the "as above" line both matter to the total
    if (!signs.includes(1) || !signs.includes(-1)) continue;
    if (mod11(signed(genuine, signs)) !== 0 || genuine.reduce((s, v) => s + v, 0) % 11 === 0 || genuine[ditto] % 11 === 0) continue;
    if ((net === 'out' && signed(genuine, signs) >= 0) || (net === 'in' && signed(genuine, signs) <= 0)) continue;
    if (!isNeighbourSwap(genuine[at], altered)) continue;
    const fake = genuine.map((v, i) => (i === at ? altered : v));
    const genuineIsA = rng.next() < 0.5;
    const data: DaybookData = { variant: 'daybook', names, signs, a: genuineIsA ? genuine : fake, b: genuineIsA ? fake : genuine, ditto };
    return {
      data,
      exhibits: [
        { title: 'Two copies of the same day book', lines: daybookLines(data, carry) },
        { title: "The auditor's note", lines: NOTE_EN },
      ],
      question: 'What is the true amount on the altered line? Type the number of dollars.',
    };
  }
}
