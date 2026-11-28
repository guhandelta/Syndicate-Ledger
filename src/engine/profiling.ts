/**
 * The profiling family of decode puzzles: people are not random, and the player finds the truth from how they behave.
 *
 * DESIGN NOTE
 *   pin       - the lazy PIN. Someone changes a PIN every week and builds each new one from the last in one fixed way
 *               (at most two simple steps: add a number to every digit, shift the digits round, reverse, swap neighbouring
 *               pairs). The player reads the habit from the list and types next week's PIN. Every habit that fits the whole
 *               list is tried; the puzzle only stands when they all give the same next PIN.
 *   benford   - the fraud detector. Honest books lead with a 1 about 3 times in 10, and fewer and fewer leading digits as the
 *               digit rises. One branch's table breaks that (too few leading 1s, or a count that rises again). The answer is
 *               the number of entries in that branch's book.
 *   dilemma   - the prisoner's dilemma. Two men in separate rooms each pick what is best for himself whatever the other
 *               picks. The one outcome neither would change is the answer: the years they serve together.
 *
 * Why each has exactly one answer: `solveProfiling` recomputes the answer from the data alone and returns '' when the rule
 * does not give one (habits that fit the list but disagree, a list that repeats, not exactly one branch that breaks the
 * pattern, not exactly one outcome neither would change). The generators only keep puzzles where that check gives the
 * answer they drew.
 */
import { carryToken } from './carry';
import type { Rng } from './rng';

export type ProfilingVariant = 'pin' | 'benford' | 'dilemma';
export const PROFILING_VARIANTS: ProfilingVariant[] = ['pin', 'benford', 'dilemma'];

export type ProfilingData =
  | { variant: 'pin'; history: string[] }
  | { variant: 'benford'; branches: { name: string; counts: number[] }[] }
  | { variant: 'dilemma'; a: string; b: string; rows: string[]; cols: string[]; years: [number, number][][] };

// ---------- pin ----------

type Step = { kind: 'add'; by: number } | { kind: 'rotl' } | { kind: 'rotr' } | { kind: 'rev' } | { kind: 'swap' };

const STEPS: Step[] = [
  ...Array.from({ length: 9 }, (_, i): Step => ({ kind: 'add', by: i + 1 })),
  { kind: 'rotl' },
  { kind: 'rotr' },
  { kind: 'rev' },
  { kind: 'swap' },
];

export function applyStep(pin: string, s: Step): string {
  switch (s.kind) {
    case 'add':
      return [...pin].map((c) => String((Number(c) + s.by) % 10)).join('');
    case 'rotl':
      return pin.slice(1) + pin[0];
    case 'rotr':
      return pin[pin.length - 1] + pin.slice(0, -1);
    case 'rev':
      return [...pin].reverse().join('');
    case 'swap':
      return pin[1] + pin[0] + pin[3] + pin[2];
  }
}

/** Every habit of one or two steps. */
const HABITS: Step[][] = [...STEPS.map((s) => [s]), ...STEPS.flatMap((a) => STEPS.map((b) => [a, b]))];
const applyHabit = (pin: string, habit: Step[]): string => habit.reduce(applyStep, pin);

// ---------- benford ----------

const BENFORD = [0.301, 0.176, 0.125, 0.097, 0.079, 0.067, 0.058, 0.051, 0.046];
const honest = (counts: number[]): boolean => {
  const total = counts.reduce((s, c) => s + c, 0);
  const share = counts[0] / total;
  return share >= 0.25 && share <= 0.36 && counts.every((c, i) => i === 0 || c <= counts[i - 1]);
};

// ---------- dilemma ----------

/** The one outcome neither man would change (fewer years is better, a strict gain is needed to switch); null unless exactly one. */
function steady(d: Extract<ProfilingData, { variant: 'dilemma' }>): [number, number] | null {
  const found: [number, number][] = [];
  d.rows.forEach((_, r) =>
    d.cols.forEach((__, c) => {
      const aHolds = d.rows.every((___, r2) => r2 === r || d.years[r][c][0] < d.years[r2][c][0]);
      const bHolds = d.cols.every((___, c2) => c2 === c || d.years[r][c][1] < d.years[r][c2][1]);
      if (aHolds && bHolds) found.push([r, c]);
    }),
  );
  return found.length === 1 ? found[0] : null;
}

/** Recomputes the answer from the data alone; '' when the rule does not give exactly one answer. */
export function solveProfiling(d: ProfilingData): string {
  switch (d.variant) {
    case 'pin': {
      const h = d.history;
      if (h.some((p, i) => i > 0 && p === h[i - 1])) return '';
      const next = new Set<string>();
      for (const habit of HABITS) if (h.every((p, i) => i === 0 || applyHabit(h[i - 1], habit) === p)) next.add(applyHabit(h[h.length - 1], habit));
      return next.size === 1 ? [...next][0] : '';
    }
    case 'benford': {
      const fake = d.branches.filter((b) => !honest(b.counts));
      return fake.length === 1 ? String(fake[0].counts.reduce((s, c) => s + c, 0)) : '';
    }
    case 'dilemma': {
      const at = steady(d);
      return at ? String(d.years[at[0]][at[1]][0] + d.years[at[0]][at[1]][1]) : '';
    }
  }
}

/** The exhibit lines that carry the data, so a puzzle is worded from it. */
export function profilingLines(d: ProfilingData, carry?: number[]): string[] {
  switch (d.variant) {
    case 'pin':
      // carried: the first two digits of week 1 are quoted from earlier leads
      return d.history.map((p, i) => (i === 0 && carry ? `Week 1: first two digits ${carryToken(0)} and ${carryToken(1)}, last two ${p.slice(2)}` : `Week ${i + 1}: ${p}`));
    case 'benford':
      return d.branches.map((b) => `${b.name}, leading digits 1 to 9: ${b.counts.join(', ')}`);
    case 'dilemma':
      return d.rows.flatMap((row, r) => d.cols.map((col, c) => `If ${d.a} ${row} and ${d.b} ${col}: ${d.a} serves ${d.years[r][c][0]} years, ${d.b} serves ${d.years[r][c][1]} years.`));
  }
}

type Built = { data: ProfilingData; exhibits: { title: string; lines: string[] }[]; question: string };

/** Carried numbers (two): the first two digits of the first week's PIN. */
export function genPin(level: number, rng: Rng, carry?: number[]): Built {
  const length = level >= 3 ? 5 : 4;
  for (;;) {
    const habit: Step[] =
      level >= 3
        ? rng.shuffle([rng.pick(STEPS.slice(0, 9)), rng.pick(STEPS.slice(9))])
        : [rng.pick(STEPS)];
    // always draw, so the same seed gives the same puzzle whatever is carried in
    const start = String(rng.int(1000, 9999));
    const history = [carry ? `${carry[0]}${carry[1]}${start.slice(2)}` : start];
    while (history.length < length) history.push(applyHabit(history[history.length - 1], habit));
    const data: ProfilingData = { variant: 'pin', history };
    if (solveProfiling(data) !== applyHabit(history[length - 1], habit)) continue;
    return {
      data,
      exhibits: [
        { title: "His PINs, week by week", lines: profilingLines(data, carry) },
        { title: 'The profile', lines: ['A man who changes his PIN every week does not pick it at random. He builds each new one from the last in one fixed way, in at most two simple steps: add a number to every digit (9 plus 1 is 0), shift the digits round, reverse them, or swap neighbouring pairs.'] },
      ],
      question: `What PIN will he set in week ${length + 1}? Type four digits.`,
    };
  }
}

const BRANCHES = ['North quay', 'South quay', 'Fish hall', 'Ice house', 'Net loft', 'Customs shed'];

export function genBenford(level: number, rng: Rng): Built {
  const names = rng.shuffle(BRANCHES.slice()).slice(0, 2 + level);
  const fakeAt = rng.int(0, names.length - 1);
  const branches = names.map((name, i) => {
    const total = rng.int(120, 420);
    const counts = BENFORD.map((p) => Math.floor(total * p));
    // the few left over go one each to the first digits, so the counts still never rise
    const left = total - counts.reduce((s, c) => s + c, 0);
    for (let k = 0; k < left; k++) counts[k] += 1;
    if (i !== fakeAt) return { name, counts };
    if (level <= 2) {
      // invented amounts spread evenly over the leading digits
      const flat = counts.map((_, k) => Math.floor(total / 9) + (k < total % 9 ? 1 : 0));
      return { name, counts: flat };
    }
    // two counts swapped: the 1s still look right, but the 5s outnumber the 4s
    const swapped = counts.slice();
    [swapped[1], swapped[4]] = [swapped[4], swapped[1]];
    return { name, counts: swapped };
  });
  const data: ProfilingData = { variant: 'benford', branches };
  return {
    data,
    exhibits: [
      { title: 'The branch books, counted by leading digit', lines: profilingLines(data) },
      { title: "The auditor's note", lines: ['In honest books about 3 entries in 10 begin with a 1, and the count falls every time the leading digit rises, never rising again. Between 25 and 36 in 100 beginning with a 1 is normal. Exactly one branch invented its amounts.'] },
    ],
    question: 'How many entries are in the invented book? Type the number.',
  };
}

const OPTIONS = ['confesses', 'stays silent', 'names the boss'];
const MEN = ['Vex', 'Tip', 'Kane', 'Devaraj'];

export function genDilemma(level: number, rng: Rng): Built {
  const n = level >= 3 ? 3 : 2;
  const [a, b] = rng.shuffle(MEN.slice());
  const rows = OPTIONS.slice(0, n);
  const cols = OPTIONS.slice(0, n);
  for (;;) {
    const years = rows.map(() => cols.map((): [number, number] => [rng.int(1, 30), rng.int(1, 30)]));
    const data: ProfilingData = { variant: 'dilemma', a, b, rows, cols, years };
    if (solveProfiling(data) === '') continue;
    return {
      data,
      exhibits: [
        { title: 'What each man faces', lines: profilingLines(data) },
        { title: 'The profile', lines: [`${a} and ${b} are held in separate rooms and cannot talk. Each picks whatever is best for himself, whatever the other picks, and neither would change his mind once he sees the other's choice.`] },
      ],
      question: 'How many years do the two serve together? Type the number.',
    };
  }
}
