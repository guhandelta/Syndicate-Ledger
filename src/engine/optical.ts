/**
 * The optical family of decode puzzles: the same fact is worded two ways, and the player has to see through the wording.
 *
 * DESIGN NOTE
 *   framing - the framing effect. One witness says what share of a crowd walked out (a loss, loudly), another says how many
 *             stayed (a small number that sounds like nothing). Neither is the headcount. Together they are: the ones who
 *             stayed are what is left after the share who left, so the crowd was `stayed / (1 - share)`. A loud third witness
 *             shouts a number that is not the answer. The question asks either the crowd at the start or how many walked out.
 *
 * Why it has exactly one answer: `solveOptical` recomputes the answer from the data alone and returns '' when the rule does
 * not give one (a share that is not between 0 and 100, a crowd that is not a whole number, a claim equal to the answer).
 * The generator only keeps puzzles where that check gives the answer it drew.
 */
import type { Rng } from './rng';

export type OpticalVariant = 'framing';
export const OPTICAL_VARIANTS: OpticalVariant[] = ['framing'];

export type OpticalData = {
  variant: 'framing';
  /** The share (in 100) who walked out. */
  leftPct: number;
  /** How many stayed. */
  stayed: number;
  ask: 'total' | 'left';
  claims: { who: string; n: number; loud: boolean }[];
};

/** Recomputes the answer from the data alone; '' when the rule does not give exactly one answer. */
export function solveOptical(d: OpticalData): string {
  if (!Number.isInteger(d.leftPct) || d.leftPct <= 0 || d.leftPct >= 100 || d.stayed <= 0) return '';
  if ((d.stayed * 100) % (100 - d.leftPct) !== 0) return '';
  const total = (d.stayed * 100) / (100 - d.leftPct);
  const answer = d.ask === 'total' ? total : total - d.stayed;
  return d.claims.some((c) => c.n === answer) ? '' : String(answer);
}

/** The exhibit lines that carry the data, so a puzzle is worded from it. */
export function opticalLines(d: OpticalData): string[] {
  return [
    `A stallholder: "${d.leftPct} in every 100 people walked out before the speech ended."`,
    `The caretaker: "Only ${d.stayed} were still in their seats when I locked up."`,
    ...d.claims.map((c) => (c.loud ? `${c.who}, banging the table: "${c.n} people, it was packed to the doors!"` : `${c.who} says there were ${c.n} people.`)),
  ];
}

type Built = { data: OpticalData; exhibits: { title: string; lines: string[] }[]; question: string };

const WHO = ['Vex', 'Tip', 'Kane', 'Meena', 'Crane', 'Devaraj'];
const SHARES = [20, 25, 40, 50, 60, 75, 80];

export function genFraming(level: number, rng: Rng): Built {
  const leftPct = rng.pick(SHARES);
  // the smallest crowd that splits into whole people at this share, and how many whole steps of it
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const unit = 100 / gcd(100, 100 - leftPct);
  const total = unit * rng.int(Math.ceil((10 + level * 6) / unit), Math.ceil((40 + level * 20) / unit));
  const stayed = (total * (100 - leftPct)) / 100;
  const ask = level >= 3 ? 'left' : 'total';
  const answer = ask === 'total' ? total : total - stayed;
  const who = rng.shuffle(WHO.slice());
  const modest = [answer + rng.int(3, 9), Math.max(1, answer - rng.int(2, 6))];
  const claims = rng.shuffle([
    { who: who[0], n: modest[0], loud: false },
    { who: who[1], n: modest[1], loud: false },
    { who: who[2], n: answer * rng.int(3, 5), loud: true },
  ]);
  const data: OpticalData = { variant: 'framing', leftPct, stayed, ask, claims };
  return {
    data,
    exhibits: [
      { title: 'What they say', lines: opticalLines(data) },
      { title: 'Reading it', lines: ['The ones who stayed are whoever did not walk out. Neither the share nor the count of the ones who stayed is the crowd on its own.'] },
    ],
    question: ask === 'total' ? 'How many people were there when the speech began? Type the number.' : 'How many people walked out? Type the number.',
  };
}
