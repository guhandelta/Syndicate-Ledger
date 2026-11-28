/**
 * The confusion family of decode puzzles: the exhibits are built to pull the eye the wrong way, and the player finds the
 * truth from the one rule that is stated.
 *
 * DESIGN NOTE
 *   mirror   - the red herring ledger. Every amount one clerk writes is a palindrome (4554 reads the same both ways), and the
 *              auditor says one entry under that clerk's name was forged by changing only its last digit. The other clerks'
 *              entries are noise, and some of them are palindromes too, which is the herring: a palindrome on its own proves
 *              nothing. The one entry under the clerk that is not a palindrome is the forgery, and the answer is the amount it
 *              was before (the last digit set back to the first).
 *   opposite - the reverse-psychology lock. A safe's code is "the opposite of the owner's birth year", and the plate says
 *              what opposite means: every digit swapped for what makes 9, the year turned upside down (a 6 becomes a 9), or
 *              both. The birth year is not given: the owner turned some age in some year, and a marriage year is the decoy.
 *
 * Why each has exactly one answer: `solveConfusion` recomputes the answer from the data alone and returns '' when the rule
 * does not give one (not exactly one non-palindrome under the clerk's name, a repaired amount that is still not a palindrome,
 * a birth year outside 1900-2009, a year that cannot be turned upside down). The generators only keep puzzles where that
 * check gives the answer they drew.
 */
import type { Rng } from './rng';

export type ConfusionVariant = 'mirror' | 'opposite';
export const CONFUSION_VARIANTS: ConfusionVariant[] = ['mirror', 'opposite'];

type MirrorData = Extract<ConfusionData, { variant: 'mirror' }>;
export type OppositeMode = 'nines' | 'flip' | 'both';

export type ConfusionData =
  | { variant: 'mirror'; clerk: string; entries: { clerk: string; amount: number }[] }
  | { variant: 'opposite'; mode: OppositeMode; atYear: number; age: number; decoy: number };

const isPalindrome = (n: number): boolean => {
  const s = String(n);
  return s === [...s].reverse().join('');
};

const FLIP: Record<string, string> = { '0': '0', '1': '1', '6': '9', '8': '8', '9': '6' };
/** The year as a plate would read it turned half a turn; null when a digit has no upside-down form. */
const turned = (s: string): string | null => {
  const out = [...s].reverse().map((c) => FLIP[c]);
  return out.includes(undefined as unknown as string) ? null : out.join('');
};
const nines = (s: string): string => [...s].map((c) => String(9 - Number(c))).join('');

/** The code for a birth year under a mode; null when the year cannot be turned upside down. */
export function oppositeOf(birth: number, mode: OppositeMode): string | null {
  const s = String(birth);
  if (mode === 'nines') return nines(s);
  const t = turned(s);
  return t === null ? null : mode === 'flip' ? t : nines(t);
}

/** Recomputes the answer from the data alone; '' when the rule does not give exactly one answer. */
export function solveConfusion(d: ConfusionData): string {
  if (d.variant === 'mirror') {
    const bad = d.entries.filter((e) => e.clerk === d.clerk && !isPalindrome(e.amount));
    if (bad.length !== 1) return '';
    const s = String(bad[0].amount);
    const fixed = Number(s.slice(0, -1) + s[0]);
    return s.length >= 3 && isPalindrome(fixed) ? String(fixed) : '';
  }
  const birth = d.atYear - d.age;
  if (birth < 1900 || birth > 2009 || d.decoy === birth) return '';
  return oppositeOf(birth, d.mode) ?? '';
}

const MODE_TEXT: Record<OppositeMode, string> = {
  nines: 'Opposite means each digit is swapped for the digit that makes 9 with it (0 and 9, 1 and 8, 2 and 7, and so on).',
  flip: 'Opposite means the year turned upside down, as if the plate were turned half a turn (a 6 becomes a 9, a 9 becomes a 6, and 0, 1 and 8 stay as they are).',
  both: 'Opposite means the year turned upside down (a 6 becomes a 9, a 9 becomes a 6, and 0, 1 and 8 stay as they are), and then each digit swapped for the digit that makes 9 with it.',
};

/** The exhibit lines that carry the data, so a puzzle is worded from it. */
export function confusionLines(d: ConfusionData): string[] {
  if (d.variant === 'mirror') return d.entries.map((e) => `${e.clerk}: $${e.amount}`);
  return [
    'Note taped inside the safe: "The code is the opposite of my birth year."',
    MODE_TEXT[d.mode],
    `The owner turned ${d.age} in ${d.atYear}.`,
    `The owner was married in ${d.decoy}.`,
  ];
}

type Built = { data: ConfusionData; exhibits: { title: string; lines: string[] }[]; question: string };

const CLERKS = ['Vex', 'Tip', 'Kane', 'Meena', 'Crane', 'Devaraj'];

const palindrome = (digits: number, rng: Rng): number => {
  const half = Array.from({ length: Math.ceil(digits / 2) }, (_, i) => rng.int(i === 0 ? 1 : 0, 9));
  const mirrored = [...half, ...half.slice(0, Math.floor(digits / 2)).reverse()];
  return Number(mirrored.join(''));
};

export function genMirror(level: number, rng: Rng): Built {
  const digits = level >= 3 ? 5 : level === 2 ? 4 : 3;
  const clerks = rng.shuffle(CLERKS.slice()).slice(0, 3);
  const [clerk, ...others] = clerks;
  const own = 3 + level;
  const noise = 3 + level;
  const genuine = Array.from({ length: own }, () => palindrome(digits, rng));
  const at = rng.int(0, own - 1);
  const s = String(genuine[at]);
  const last = rng.pick([...'0123456789'].filter((c) => c !== s[0]));
  const forged = Number(s.slice(0, -1) + last);
  const entries = genuine.map((amount, i) => ({ clerk, amount: i === at ? forged : amount }));
  for (let k = 0; k < noise; k++) {
    // half the noise is palindromes too: the herring
    const amount = k % 2 === 0 ? palindrome(digits, rng) : rng.int(10 ** (digits - 1), 10 ** digits - 1);
    entries.push({ clerk: rng.pick(others), amount });
  }
  const data: MirrorData = { variant: 'mirror', clerk, entries: rng.shuffle(entries) };
  return {
    data,
    exhibits: [
      { title: 'The ledger', lines: confusionLines(data) },
      { title: "The auditor's note", lines: [`${clerk} writes every amount as a palindrome, a number that reads the same backwards. One entry under ${clerk}'s name was forged by changing only its last digit.`] },
    ],
    question: `What amount did ${clerk} really write on the forged line? Type the number of dollars.`,
  };
}

const FLIPPABLE = (() => {
  const years: number[] = [];
  for (let y = 1900; y <= 2009; y++) if (turned(String(y)) !== null) years.push(y);
  return years;
})();

export function genOpposite(level: number, rng: Rng): Built {
  const mode: OppositeMode = level === 1 ? 'nines' : level === 2 ? rng.pick(['nines', 'flip'] as const) : rng.pick(['flip', 'both'] as const);
  const birth = mode === 'nines' ? rng.int(1930, 2002) : rng.pick(FLIPPABLE.filter((y) => y >= 1930 && y <= 1999));
  const atYear = rng.int(birth + 20, 2024);
  const decoy = rng.pick([birth + 22, birth + 25, birth + 28, birth + 31].filter((y) => y <= 2024));
  const data: ConfusionData = { variant: 'opposite', mode, atYear, age: atYear - birth, decoy };
  return {
    data,
    exhibits: [
      { title: 'The safe', lines: confusionLines(data).slice(0, 2) },
      { title: 'About the owner', lines: confusionLines(data).slice(2) },
    ],
    question: "What is the safe's code? Type four digits.",
  };
}
