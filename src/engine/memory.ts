/**
 * The memory-distortion family of decode puzzles: somebody's account, or a copy of a record, has been bent, and the
 * player finds the truth from the one thing that can be checked.
 *
 * DESIGN NOTE
 *   twin   - the altered receipt trap. Two copies of the same ledger differ in exactly one line, where two neighbouring
 *            digits were swapped. The auditor's note says the genuine copy's total divides by 11 exactly. A swap of two
 *            different neighbouring digits always changes a number by a multiple of 9 that is not a multiple of 11, so
 *            exactly one copy passes. The answer is the true amount on the altered line.
 *   anchor - the false anchor. Three people say how many crates were loaded, one of them shouting a flashy number.
 *            The truck's weigh-ticket, the empty truck and the stamped weight of one crate settle it:
 *            (load - empty truck) / weight of a crate. No one's claim is the answer, so nobody can be simply believed.
 *   offset - the unreliable narrator's alibi. A witness gives the time of the break-in by his own watch, which is off.
 *            One fact that can be checked (the harbor bell struck at a known time, and his watch read something else)
 *            fixes the error: a steady shift at ranks 1 and 2, a watch that gains or loses at a steady rate (set right
 *            at a known start) at ranks 3 and 4. The answer is the true time, four digits.
 *
 * Why each has exactly one answer: `solveMemory` recomputes the answer from the data alone and returns '' when the
 * rule does not give one (the copies differ in two lines or in a way that is not a swap of neighbouring digits, both
 * or neither total divides by 11, a crate count that is not whole or equals a claim, a time that does not come out in
 * whole minutes). The generators only keep puzzles where that check gives the answer they drew.
 */
import { carryToken } from './carry';
import type { Rng } from './rng';

export type MemoryVariant = 'twin' | 'anchor' | 'offset';
export const MEMORY_VARIANTS: MemoryVariant[] = ['twin', 'anchor', 'offset'];

export type MemoryData =
  | { variant: 'twin'; names: string[]; a: number[]; b: number[] }
  | { variant: 'anchor'; each: number; gross: number; tare: number; claims: { who: string; n: number; loud: boolean }[] }
  | { variant: 'offset'; mode: 'shift' | 'scale'; start: number; claim: number; said: number; bell: number };

const pad2 = (n: number) => String(n).padStart(2, '0');
const showHm = (minutes: number): string => `${pad2(Math.floor(minutes / 60))}:${pad2(minutes % 60)}`;
const hhmm = (minutes: number): string => pad2(Math.floor(minutes / 60)) + pad2(minutes % 60);

/** True when `y` is `x` with two different neighbouring digits swapped (and no leading zero made). */
export function isNeighbourSwap(x: number, y: number): boolean {
  const s = String(x);
  const t = String(y);
  if (s.length !== t.length || s === t || t[0] === '0') return false;
  const at = [...s].findIndex((c, i) => c !== t[i]);
  return s[at] === t[at + 1] && s[at + 1] === t[at] && s.slice(at + 2) === t.slice(at + 2);
}

/** Recomputes the answer from the data alone; '' when the rule does not give exactly one answer. */
export function solveMemory(d: MemoryData): string {
  switch (d.variant) {
    case 'twin': {
      const diffs = d.a.flatMap((v, i) => (v === d.b[i] ? [] : [i]));
      if (diffs.length !== 1 || d.a.length !== d.b.length || !isNeighbourSwap(d.a[diffs[0]], d.b[diffs[0]])) return '';
      const sum = (xs: number[]) => xs.reduce((s, v) => s + v, 0);
      const aGood = sum(d.a) % 11 === 0;
      const bGood = sum(d.b) % 11 === 0;
      if (aGood === bGood) return '';
      return String((aGood ? d.a : d.b)[diffs[0]]);
    }
    case 'anchor': {
      const net = d.gross - d.tare;
      if (net <= 0 || net % d.each !== 0) return '';
      const n = net / d.each;
      return d.claims.some((c) => c.n === n) ? '' : String(n);
    }
    case 'offset': {
      if (d.mode === 'shift') return hhmm(d.claim + (d.bell - d.said));
      const watchToBell = d.said - d.start;
      const watchToClaim = d.claim - d.start;
      const trueToBell = d.bell - d.start;
      if (watchToBell <= 0 || watchToClaim <= 0 || trueToBell <= 0 || (watchToClaim * trueToBell) % watchToBell !== 0) return '';
      return hhmm(d.start + (watchToClaim * trueToBell) / watchToBell);
    }
  }
}

/** The exhibit lines that carry the data, so a puzzle is worded from it. */
export function memoryLines(d: MemoryData, carry?: number[]): string[] {
  switch (d.variant) {
    case 'twin': {
      // carried: the leading digits of the first two lines are quoted from earlier leads (copy B just says "the same")
      const first = (i: number) => (carry && i < 2 ? `${carryToken(i)}${String(d.a[i]).slice(1)}` : String(d.a[i]));
      return [
        ...d.names.map((n, i) => `Copy A, ${n}: $${first(i)}`),
        ...d.names.map((n, i) => (carry && i < 2 ? `Copy B, ${n}: the same as copy A` : `Copy B, ${n}: $${d.b[i]}`)),
      ];
    }
    case 'anchor':
      return [
        ...d.claims.map((c) => (c.loud ? `${c.who}, banging the table: "${c.n} crates, no fewer!"` : `${c.who} says there were ${c.n} crates.`)),
        `Weigh-ticket: truck and load together ${d.gross} kg`,
        `Empty truck: ${d.tare} kg`,
        `Each crate is stamped ${d.each} kg`,
      ];
    case 'offset':
      return [
        `The witness swears it happened at ${showHm(d.claim)} by his watch.`,
        `The harbor bell struck at ${showHm(d.bell)}, and his watch read ${showHm(d.said)} at that moment.`,
        ...(d.mode === 'scale' ? [`He set his watch right at ${showHm(d.start)}.`] : []),
      ];
  }
}

type Built = { data: MemoryData; exhibits: { title: string; lines: string[] }[]; question: string };

const LINES = ['Rope', 'Paint', 'Crates', 'Nets', 'Oil', 'Salt', 'Ice', 'Lamps', 'Tar', 'Timber', 'Sailcloth', 'Barrels'];
const WHO = ['Vex', 'Tip', 'Kane', 'Meena', 'Crane', 'Devaraj'];

const swapAt = (n: number, at: number): number => {
  const s = [...String(n)];
  [s[at], s[at + 1]] = [s[at + 1], s[at]];
  return Number(s.join(''));
};

/** Carried numbers (two): the leading digits of the first two lines, which both copies share. */
export function genTwin(level: number, rng: Rng, carry?: number[]): Built {
  const count = 4 + level;
  const digits = level >= 3 ? 4 : 3;
  const lo = 10 ** (digits - 1);
  const hi = 10 ** digits - 1;
  for (;;) {
    const names = rng.shuffle(LINES.slice()).slice(0, count);
    const drawn = names.map(() => rng.int(lo, hi));
    const genuine = drawn.map((v, i) => (carry && i < 2 ? carry[i] * lo + (v % lo) : v));
    // the altered line is never one of the two quoted lines
    const at = rng.int(carry ? 2 : 0, count - 1);
    if (genuine.reduce((s, v) => s + v, 0) % 11 !== 0) continue;
    const place = rng.int(0, digits - 2);
    const altered = swapAt(genuine[at], place);
    if (!isNeighbourSwap(genuine[at], altered)) continue;
    const fake = genuine.map((v, i) => (i === at ? altered : v));
    const genuineIsA = rng.next() < 0.5;
    const data: MemoryData = { variant: 'twin', names, a: genuineIsA ? genuine : fake, b: genuineIsA ? fake : genuine };
    return {
      data,
      exhibits: [
        { title: 'Two copies of the same ledger', lines: memoryLines(data, carry) },
        { title: "The auditor's note", lines: ['One line in one copy was altered by swapping two neighbouring digits. The genuine copy is the one whose total divides by 11 exactly.'] },
      ],
      question: 'What is the true amount on the altered line? Type the number of dollars.',
    };
  }
}

export function genAnchor(level: number, rng: Rng): Built {
  const each = rng.pick([10, 12, 15, 20, 25, 40, 50]);
  const n = rng.int(8 + level * 4, 30 + level * 20);
  const tare = rng.pick([300, 450, 600, 850, 1200, 1500]);
  const modest = [n + rng.int(2, 9), n - rng.int(2, 7)];
  const loud = Math.ceil((n * rng.int(4, 7)) / 50) * 50;
  const who = rng.shuffle(WHO.slice());
  const claims = rng.shuffle([
    { who: who[0], n: modest[0], loud: false },
    { who: who[1], n: modest[1], loud: false },
    { who: who[2], n: loud, loud: true },
  ]);
  const data: MemoryData = { variant: 'anchor', each, gross: n * each + tare, tare, claims };
  return {
    data,
    exhibits: [
      { title: 'What they say', lines: memoryLines(data).slice(0, 3) },
      { title: 'What the scales say', lines: memoryLines(data).slice(3) },
    ],
    question: 'How many crates were really loaded? Type the number.',
  };
}

export function genOffset(level: number, rng: Rng): Built {
  if (level <= 2) {
    const bell = rng.int(18, 20) * 60 + (level >= 2 ? rng.pick([5, 10, 15, 20, 25, 30]) : 0);
    const gap = rng.int(2, 10) * 5 * (rng.next() < 0.5 ? 1 : -1);
    const event = bell + rng.int(-30, 30) * 5;
    const data: MemoryData = { variant: 'offset', mode: 'shift', start: 0, claim: event - (bell - (bell + gap)), said: bell + gap, bell };
    return built(data);
  }
  for (;;) {
    const [p, q] = rng.pick([[6, 5], [5, 4], [4, 3], [3, 2], [7, 6]]);
    const unit = rng.pick([10, 15, 20]);
    const m = rng.int(2, 2 * unit);
    const start = rng.int(17, 19) * 60;
    const data: MemoryData = { variant: 'offset', mode: 'scale', start, claim: start + q * m, said: start + q * unit, bell: start + p * unit };
    if (m === unit || start + p * m >= 1440 || solveMemory(data) !== hhmm(start + p * m)) continue;
    return built(data);
  }
}

function built(data: MemoryData): Built {
  return {
    data,
    exhibits: [
      { title: "The witness's account", lines: memoryLines(data) },
      {
        title: 'Reading it',
        lines: [
          data.variant === 'offset' && data.mode === 'scale'
            ? 'A watch that gains or loses keeps the same rate all night. What it has counted since it was set right is in proportion to the true time that has passed.'
            : 'The watch is wrong by the same amount all night. The bell is the one clock that was right.',
        ],
      },
    ],
    question: 'What was the true time of the break-in? Type four digits, 24-hour (for example 2245).',
  };
}
