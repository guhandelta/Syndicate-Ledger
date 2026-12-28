/**
 * The Night's Books: three records of one night that only solve together.
 *
 * DESIGN NOTE
 * What it is: N night clerks work N hours in a warehouse of N rooms. Every hour each clerk is in one room, and each
 * room has exactly one clerk; over the night each clerk works every room once. So the answer is a Latin square:
 * rows are hours, columns are clerks, and each square holds a room. Every room has its own till and its own price
 * (the price board), so whatever a clerk rings in an hour is that room's price.
 *
 * Three records describe the night, and each sees it from another side:
 *   door log      place: whose card opened which room at which hour, or was refused there (single squares)
 *   till roll     money: what one clerk rang over a run of hours (a sum down a column; some totals are smudged)
 *   delivery slips goods: what left on one cart in one hour, loaded by two or three clerks (a sum, or a set of
 *                 goods, along a row)
 * Till runs go down the grid and slips go across it, so they cross like the cages of a killer sudoku, and the door
 * log pins single squares between them. One line in one record was doctored (`forged`): the player has to find it
 * and strike it before the rest can be trusted.
 *
 * What the generator promises, and `auditNight` checks again from the data alone:
 *  1. Exactly one night fits all the honest lines (exhaustive search), and it is the stored answer.
 *  2. No guessing: the honest lines solve the grid by plain deductions only (`deduce`: a room already used in the
 *     row or column is out, a room with one place left goes there, and a line keeps only the rooms that can still
 *     make it true). No trial and error is ever needed.
 *  3. Every record is needed: without all the lines of any one record the deductions get stuck, so the night only
 *     solves by crossing the three. (A few spare lines are kept on purpose: a bare-minimum set is cruel.)
 *  4. The forged line is provably the forged one: with all lines no night fits, and taking out any other line
 *     still leaves no night, so only striking the forged line works.
 *  5. The forgery is caught by deduction, not by trying lines one by one: two separate groups of at most three
 *     honest lines, sharing no line, each contradict the forged line by plain deductions. Since only one line is
 *     false, the line both groups clash with is the false one.
 *  6. More than one way in: at least two of the three records give a first room on their own.
 *  7. Not absurdly hard: the deduction rounds stay under a cap per size, and so does the longest stretch with no
 *     room placed (pencil marks only).
 *
 * Rooms, hours and clerks are 0-based in the data. Prices are distinct whole $k amounts from 1 to 9.
 */
import { makeRng, type Rng } from './rng';

export type NightRecord = 'door' | 'till' | 'slip';

export type NightLine =
  /** The clerk's card opened the room at that hour. */
  | { rec: 'door'; kind: 'in'; hour: number; clerk: number; room: number }
  /** The clerk's card was refused at the room at that hour (so the clerk was elsewhere). */
  | { rec: 'door'; kind: 'not'; hour: number; clerk: number; room: number }
  /** The clerk rang a total over hours from..to (inclusive). `smudge` names the unreadable digit, if any. */
  | { rec: 'till'; clerk: number; from: number; to: number; total: number; smudge?: 'tens' | 'units' }
  /** A cart that hour was loaded by these clerks and sold for this total. */
  | { rec: 'slip'; kind: 'total'; hour: number; clerks: number[]; total: number }
  /** A cart that hour was loaded by these clerks and carried the goods of these rooms (in any order). */
  | { rec: 'slip'; kind: 'goods'; hour: number; clerks: number[]; rooms: number[] };

export interface NightPuzzle {
  size: number;
  /** prices[r] is room r's price in $k. */
  prices: number[];
  /** All the lines the player sees, the forged one among them. */
  lines: NightLine[];
  /** The index in `lines` of the doctored line. */
  forged: number;
  /** answer[h][c] is the room of clerk c at hour h. */
  answer: number[][];
  /** What the generator measured (rounds of deduction and so on), for the tests and the difficulty cap. */
  stats: NightStats;
}

export interface NightStats {
  rounds: number;
  dry: number;
  starts: NightRecord[];
  witnesses: number[][];
}

export interface NightOptions {
  size: number;
  seed: number;
  /** Smudged till totals allowed (off for the youngest players). */
  smudges?: boolean;
  /** Most deduction rounds allowed; a harder night is thrown away. */
  maxRounds?: number;
  /** Longest run of rounds with no room placed that is allowed. */
  maxDry?: number;
  /** Which record holds the forged line; random when left out. */
  forgedIn?: NightRecord;
}

/** Deduction rounds allowed by size: enough for a real puzzle, never a slog. */
export const MAX_ROUNDS: Record<number, number> = { 4: 8, 5: 12, 6: 16 };
/** Longest run of rounds with no room placed (pencil marks only) allowed by size. */
export const MAX_DRY: Record<number, number> = { 4: 1, 5: 2, 6: 2 };
/** About how many honest lines a night keeps: spare lines make it kinder than a bare minimum. */
export const TARGET_LINES: Record<number, number> = { 4: 7, 5: 10, 6: 14 };

// ---------------------------------------------------------------------------------------------------------------
// Constraints: every line is a test on a few squares, all in one row or one column (so their rooms all differ).

interface Rule {
  cells: number[];
  ok: (rooms: number[]) => boolean;
}

/** The smudged totals a till line allows: all sums from 1 to 99 that match its readable digit. */
export function allowedTotals(line: { total: number; smudge?: 'tens' | 'units' }): number[] {
  if (!line.smudge) return [line.total];
  const out: number[] = [];
  for (let t = 1; t < 100; t++) {
    if (line.smudge === 'tens' ? t % 10 === line.total % 10 : Math.floor(t / 10) === Math.floor(line.total / 10)) out.push(t);
  }
  return out;
}

export function ruleOf(line: NightLine, n: number, prices: number[]): Rule {
  const sum = (rooms: number[]) => rooms.reduce((s, r) => s + prices[r], 0);
  if (line.rec === 'door') {
    const room = line.room;
    return { cells: [line.hour * n + line.clerk], ok: line.kind === 'in' ? ([r]) => r === room : ([r]) => r !== room };
  }
  if (line.rec === 'till') {
    const allowed = new Set(allowedTotals(line));
    const cells = [];
    for (let h = line.from; h <= line.to; h++) cells.push(h * n + line.clerk);
    return { cells, ok: (rooms) => allowed.has(sum(rooms)) };
  }
  const cells = line.clerks.map((c) => line.hour * n + c);
  if (line.kind === 'total') {
    const total = line.total;
    return { cells, ok: (rooms) => sum(rooms) === total };
  }
  const want = [...line.rooms].sort().join();
  return { cells, ok: (rooms) => [...rooms].sort().join() === want };
}

// ---------------------------------------------------------------------------------------------------------------
// Plain deductions, the way a player works: candidates per square as bit masks.

/** `dry` is the longest run of rounds that placed no room: how long the player must work on pencil marks alone. */
export type DeduceResult = { status: 'solved' | 'stuck' | 'contradiction'; rounds: number; dry: number; cand: number[] };

const bits = (m: number) => {
  const out: number[] = [];
  for (let r = 0; m; r++, m >>= 1) if (m & 1) out.push(r);
  return out;
};
const one = (m: number) => m !== 0 && (m & (m - 1)) === 0;

/** Keeps, in each square of the rule, only the rooms that appear in some way of making it true. */
function filterRule(rule: Rule, cand: number[]): boolean {
  const k = rule.cells.length;
  const keep = new Array<number>(k).fill(0);
  const pick: number[] = [];
  const walk = (i: number, used: number) => {
    if (i === k) {
      if (rule.ok(pick)) pick.forEach((r, j) => (keep[j] |= 1 << r));
      return;
    }
    for (const r of bits(cand[rule.cells[i]] & ~used)) {
      pick[i] = r;
      walk(i + 1, used | (1 << r));
    }
  };
  walk(0, 0);
  let changed = false;
  rule.cells.forEach((c, j) => {
    if (cand[c] !== keep[j]) {
      cand[c] = keep[j];
      changed = true;
    }
  });
  return changed;
}

/** Row and column rules: a placed room is out of its row and column; a room with one place left goes there. */
function latinPass(n: number, cand: number[]): boolean {
  let changed = false;
  const lines: number[][] = [];
  for (let i = 0; i < n; i++) {
    lines.push(Array.from({ length: n }, (_, j) => i * n + j));
    lines.push(Array.from({ length: n }, (_, j) => j * n + i));
  }
  for (const line of lines) {
    for (const c of line) {
      if (!one(cand[c])) continue;
      for (const d of line) {
        if (d !== c && cand[d] & cand[c]) {
          cand[d] &= ~cand[c];
          changed = true;
        }
      }
    }
    for (let r = 0; r < n; r++) {
      const spots = line.filter((c) => cand[c] & (1 << r));
      if (spots.length === 1 && cand[spots[0]] !== 1 << r) {
        cand[spots[0]] = 1 << r;
        changed = true;
      }
    }
  }
  return changed;
}

const broken = (n: number, cand: number[]) => {
  if (cand.some((m) => m === 0)) return true;
  for (let i = 0; i < n; i++) {
    let row = 0;
    let col = 0;
    for (let j = 0; j < n; j++) {
      row |= cand[i * n + j];
      col |= cand[j * n + i];
    }
    if (row !== (1 << n) - 1 || col !== (1 << n) - 1) return true;
  }
  return false;
};

/** Runs plain deductions to the end. A round is one pass over the row/column rules and every line. */
export function deduce(n: number, prices: number[], lines: NightLine[], start?: number[]): DeduceResult {
  const cand = start ? [...start] : new Array<number>(n * n).fill((1 << n) - 1);
  const rules = lines.map((l) => ruleOf(l, n, prices));
  const placed = () => cand.filter(one).length;
  let rounds = 0;
  let dry = 0;
  let run = 0;
  for (;;) {
    const before = placed();
    let changed = latinPass(n, cand);
    for (const rule of rules) if (filterRule(rule, cand)) changed = true;
    if (broken(n, cand)) return { status: 'contradiction', rounds, dry, cand };
    if (!changed) break;
    rounds++;
    run = placed() > before ? 0 : run + 1;
    dry = Math.max(dry, run);
  }
  return { status: cand.every(one) ? 'solved' : 'stuck', rounds, dry, cand };
}

/** Counts the nights that fit the lines, up to `limit` (exhaustive: deductions plus trying rooms in a square). */
export function countNights(n: number, prices: number[], lines: NightLine[], limit = 2): number {
  let found = 0;
  const go = (cand: number[]) => {
    if (found >= limit) return;
    const res = deduce(n, prices, lines, cand);
    if (res.status === 'contradiction') return;
    if (res.status === 'solved') {
      found++;
      return;
    }
    let best = -1;
    for (let c = 0; c < n * n; c++) if (!one(res.cand[c]) && (best < 0 || bits(res.cand[c]).length < bits(res.cand[best]).length)) best = c;
    for (const r of bits(res.cand[best])) {
      const next = [...res.cand];
      next[best] = 1 << r;
      go(next);
    }
  };
  go(new Array<number>(n * n).fill((1 << n) - 1));
  return found;
}

/** True when the night fits the line. */
export function lineHolds(line: NightLine, night: number[][], prices: number[]): boolean {
  const n = night.length;
  const rule = ruleOf(line, n, prices);
  return rule.ok(rule.cells.map((c) => night[Math.floor(c / n)][c % n]));
}

// ---------------------------------------------------------------------------------------------------------------
// Making a night.

/** A random Latin square, filled square by square with random room order and backtracking. */
export function randomNight(n: number, rng: Rng): number[][] {
  const g = Array.from({ length: n }, () => new Array<number>(n).fill(-1));
  const fill = (i: number): boolean => {
    if (i === n * n) return true;
    const h = Math.floor(i / n);
    const c = i % n;
    for (const r of rng.shuffle([...Array(n).keys()])) {
      if (g[h].includes(r) || g.some((row) => row[c] === r)) continue;
      g[h][c] = r;
      if (fill(i + 1)) return true;
      g[h][c] = -1;
    }
    return false;
  };
  fill(0);
  return g;
}

function smudgeOf(total: number, rng: Rng): 'tens' | 'units' | undefined {
  if (total < 10) return undefined;
  return rng.next() < 0.5 ? 'tens' : 'units';
}

/** Every honest line the night allows, in random order. */
export function linePool(night: number[][], prices: number[], rng: Rng, smudges: boolean): NightLine[] {
  const n = night.length;
  const pool: NightLine[] = [];
  const price = (h: number, c: number) => prices[night[h][c]];
  for (let h = 0; h < n; h++) {
    for (let c = 0; c < n; c++) {
      pool.push({ rec: 'door', kind: 'in', hour: h, clerk: c, room: night[h][c] });
      const wrong = rng.pick([...Array(n).keys()].filter((r) => r !== night[h][c]));
      pool.push({ rec: 'door', kind: 'not', hour: h, clerk: c, room: wrong });
    }
  }
  for (let c = 0; c < n; c++) {
    for (let len = 2; len <= 3; len++) {
      for (let from = 0; from + len <= n; from++) {
        let total = 0;
        for (let h = from; h < from + len; h++) total += price(h, c);
        const smudge = smudges && rng.next() < 0.35 ? smudgeOf(total, rng) : undefined;
        pool.push(smudge ? { rec: 'till', clerk: c, from, to: from + len - 1, total, smudge } : { rec: 'till', clerk: c, from, to: from + len - 1, total });
      }
    }
  }
  for (let h = 0; h < n; h++) {
    for (let t = 0; t < 2 * n; t++) {
      const clerks = rng.shuffle([...Array(n).keys()]).slice(0, rng.next() < 0.7 ? 2 : 3).sort((a, b) => a - b);
      if (rng.next() < 0.5) pool.push({ rec: 'slip', kind: 'total', hour: h, clerks, total: clerks.reduce((s, c) => s + price(h, c), 0) });
      else pool.push({ rec: 'slip', kind: 'goods', hour: h, clerks, rooms: clerks.map((c) => night[h][c]).sort((a, b) => a - b) });
    }
  }
  const seen = new Set<string>();
  return rng.shuffle(pool).filter((l) => {
    const key = JSON.stringify(l);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Draw weights: door 'in' lines give a square away, so they are drawn least. */
const weight = (l: NightLine) => (l.rec === 'door' ? (l.kind === 'in' ? 0.25 : 0.6) : 1);

/** Picks honest lines until deductions alone solve the night, then drops lines that are not needed down to `target`. */
export function pickLines(n: number, prices: number[], pool: NightLine[], rng: Rng, target = 0): NightLine[] | null {
  const chosen: NightLine[] = [];
  const rest = [...pool];
  while (deduce(n, prices, chosen).status !== 'solved') {
    if (!rest.length) return null;
    let total = rest.reduce((s, l) => s + weight(l), 0) * rng.next();
    let i = 0;
    while ((total -= weight(rest[i])) > 0 && i < rest.length - 1) i++;
    chosen.push(rest.splice(i, 1)[0]);
  }
  for (const l of rng.shuffle([...chosen])) {
    if (chosen.length <= target) break;
    const without = chosen.filter((x) => x !== l);
    if (deduce(n, prices, without).status === 'solved') chosen.splice(chosen.indexOf(l), 1);
  }
  return chosen;
}

/** A believable false line of the given record: true-looking, possible on its own, but wrong for this night. */
export function forgeLine(rec: NightRecord, night: number[][], prices: number[], rng: Rng): NightLine {
  const n = night.length;
  const h = rng.int(0, n - 1);
  const c = rng.int(0, n - 1);
  const others = (r: number) => [...Array(n).keys()].filter((x) => x !== r);
  if (rec === 'door') return { rec: 'door', kind: 'in', hour: h, clerk: c, room: rng.pick(others(night[h][c])) };
  if (rec === 'till') {
    const from = rng.int(0, n - 2);
    const to = from + 1;
    const real = prices[night[from][c]] + prices[night[to][c]];
    // another total two different rooms could make, so the line is possible on its own
    const totals = new Set<number>();
    for (const a of prices) for (const b of prices) if (a !== b && a + b !== real) totals.add(a + b);
    return { rec: 'till', clerk: c, from, to, total: rng.pick([...totals]) };
  }
  const clerks = rng.shuffle([...Array(n).keys()]).slice(0, 2).sort((a, b) => a - b);
  const real = clerks.map((k) => night[h][k]);
  // swap one of the two rooms for a room neither clerk was in
  const swap = rng.pick(others(real[0]).filter((r) => r !== real[1]));
  return { rec: 'slip', kind: 'goods', hour: h, clerks, rooms: [real[rng.int(0, 1)], swap].sort((a, b) => a - b) };
}

/** Groups of up to three honest lines that contradict the forged line by deductions alone (smallest first). */
export function witnessGroups(n: number, prices: number[], honest: NightLine[], forged: NightLine, cap = 3): number[][] {
  const groups: number[][] = [];
  const clashes = (idx: number[]) => deduce(n, prices, [forged, ...idx.map((i) => honest[i])]).status === 'contradiction';
  const covered = (idx: number[]) => groups.some((g) => g.every((i) => idx.includes(i)));
  const m = honest.length;
  for (let a = 0; a < m; a++) if (clashes([a])) groups.push([a]);
  if (cap >= 2) for (let a = 0; a < m; a++) for (let b = a + 1; b < m; b++) if (!covered([a, b]) && clashes([a, b])) groups.push([a, b]);
  if (cap >= 3) {
    for (let a = 0; a < m; a++)
      for (let b = a + 1; b < m; b++)
        for (let c = b + 1; c < m; c++) if (!covered([a, b, c]) && clashes([a, b, c])) groups.push([a, b, c]);
  }
  return groups;
}

/** Two groups that share no line, or null. */
export function disjointPair(groups: number[][]): number[][] | null {
  for (let i = 0; i < groups.length; i++)
    for (let j = i + 1; j < groups.length; j++) if (!groups[i].some((x) => groups[j].includes(x))) return [groups[i], groups[j]];
  return null;
}

/** The records that give at least one room on their own (with the row and column rules). */
export function startsOf(n: number, prices: number[], honest: NightLine[]): NightRecord[] {
  return (['door', 'till', 'slip'] as const).filter((rec) => {
    const res = deduce(n, prices, honest.filter((l) => l.rec === rec));
    return res.cand.some(one);
  });
}

/** True when all three records are present and the night does not solve with any one of them left out. */
export function everyRecordNeeded(n: number, prices: number[], honest: NightLine[]): boolean {
  return (['door', 'till', 'slip'] as const).every((rec) => honest.some((l) => l.rec === rec) && deduce(n, prices, honest.filter((l) => l.rec !== rec)).status !== 'solved');
}

function priceBoard(n: number, rng: Rng): number[] {
  return rng.shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]).slice(0, n);
}

export interface Limits {
  maxRounds: number;
  maxDry: number;
}

/** The difficulty caps for a size, with any the caller sets. */
export const limitsFor = (n: number, o: { maxRounds?: number; maxDry?: number } = {}): Limits => ({
  maxRounds: o.maxRounds ?? MAX_ROUNDS[n] ?? 20,
  maxDry: o.maxDry ?? MAX_DRY[n] ?? 3,
});

/** One attempt at a night; null when this draw breaks a promise (the caller draws again). */
export function tryNight(opts: NightOptions, rng: Rng): NightPuzzle | null {
  const n = opts.size;
  const limits = limitsFor(n, opts);
  const night = randomNight(n, rng);
  const prices = priceBoard(n, rng);
  // the pool holds every square's door line, so picking always ends with a solved night
  const honest = pickLines(n, prices, linePool(night, prices, rng, opts.smudges ?? n > 4), rng, TARGET_LINES[n] ?? 2 * n)!;
  const solved = deduce(n, prices, honest);
  if (solved.rounds > limits.maxRounds || solved.dry > limits.maxDry) return null;
  if (!everyRecordNeeded(n, prices, honest)) return null;
  const starts = startsOf(n, prices, honest);
  if (starts.length < 2) return null;
  // one record per night, so a record that is harder to forge well is not quietly skipped
  const rec = opts.forgedIn ?? rng.pick(['door', 'till', 'slip'] as const);
  for (let t = 0; t < 12; t++) {
    const forged = forgeLine(rec, night, prices, rng);
    const pair = disjointPair(witnessGroups(n, prices, honest, forged));
    if (!pair) continue;
    const at = rng.int(0, honest.length);
    const lines = [...honest.slice(0, at), forged, ...honest.slice(at)];
    const shift = (i: number) => (i >= at ? i + 1 : i);
    const puzzle: NightPuzzle = { size: n, prices, lines, forged: at, answer: night, stats: { rounds: solved.rounds, dry: solved.dry, starts, witnesses: pair.map((g) => g.map(shift)) } };
    /* v8 ignore next -- the checks above already hold every promise; the audit re-checks from the data alone */
    if (auditNight(puzzle, limits).length) continue;
    return puzzle;
  }
  return null;
}

/** Makes a night, drawing again until every promise in the design note holds. */
export function generateNight(opts: NightOptions): NightPuzzle {
  const rng = makeRng(opts.seed);
  for (;;) {
    const p = tryNight(opts, rng);
    if (p) return p;
  }
}

/**
 * Checks every promise from the data alone, trusting nothing the generator stored except `forged` as the claim to
 * test. Returns the broken promises in words; an empty list means the night is sound.
 */
export function auditNight(p: NightPuzzle, limits: Limits = limitsFor(p.size)): string[] {
  const { size: n, prices, lines, forged } = p;
  const problems: string[] = [];
  const honest = lines.filter((_, i) => i !== forged);
  if (countNights(n, prices, honest) !== 1) problems.push('the honest lines do not fit exactly one night');
  const res = deduce(n, prices, honest);
  if (res.status !== 'solved') problems.push('the honest lines need guessing');
  else if (!p.answer.every((row, h) => row.every((r, c) => res.cand[h * n + c] === 1 << r))) problems.push('the stored answer is not the night the lines give');
  if (res.rounds > limits.maxRounds) problems.push(`too hard: ${res.rounds} rounds of deduction`);
  if (res.dry > limits.maxDry) problems.push(`too hard: ${res.dry} rounds in a row with no room placed`);
  for (const l of honest) if (!lineHolds(l, p.answer, prices)) problems.push('an honest line does not fit the answer');
  if (lineHolds(lines[forged], p.answer, prices)) problems.push('the forged line is true');
  if (!everyRecordNeeded(n, prices, honest)) problems.push('a record can be skipped');
  if (countNights(n, prices, lines, 1) !== 0) problems.push('a night fits every line, forged one included');
  lines.forEach((_, i) => {
    if (i !== forged && countNights(n, prices, lines.filter((__, j) => j !== i), 1) !== 0) problems.push(`striking line ${i + 1} instead also works`);
  });
  if (!disjointPair(witnessGroups(n, prices, honest, lines[forged]))) problems.push('the forgery cannot be pinned without trying lines');
  if (startsOf(n, prices, honest).length < 2) problems.push('only one way in');
  return problems;
}

// ---------------------------------------------------------------------------------------------------------------
// The player's side.

/** Where the player's grid stands: 'solved' only with every square right and the forged line struck. */
export function checkNight(p: NightPuzzle, grid: number[][], struck: number | null): { solved: boolean; wrong: number; empty: number; forgeryFound: boolean } {
  let wrong = 0;
  let empty = 0;
  grid.forEach((row, h) =>
    row.forEach((r, c) => {
      if (r < 0) empty++;
      else if (r !== p.answer[h][c]) wrong++;
    }),
  );
  const forgeryFound = struck === p.forged;
  return { solved: forgeryFound && wrong === 0 && empty === 0, wrong, empty, forgeryFound };
}

/**
 * The Forensic Partner's nudge: the next square plain deductions give from what the player has right so far.
 * Before the forgery is struck, it points instead at the two groups of honest lines that each clash with it.
 */
export function nudge(p: NightPuzzle, grid: number[][], struck: number | null): { kind: 'clash'; lines: number[] } | { kind: 'square'; hour: number; clerk: number; room: number } | { kind: 'done' } {
  if (struck !== p.forged) return { kind: 'clash', lines: p.stats.witnesses.flat() };
  const n = p.size;
  const honest = p.lines.filter((_, i) => i !== p.forged);
  const start = grid.flatMap((row, h) => row.map((r, c) => (r === p.answer[h][c] ? 1 << r : (1 << n) - 1)));
  const known = new Set(start.flatMap((m, i) => (one(m) ? [i] : [])));
  const res = deduce(n, p.prices, honest, start);
  for (let i = 0; i < n * n; i++) {
    if (!known.has(i) && one(res.cand[i])) return { kind: 'square', hour: Math.floor(i / n), clerk: i % n, room: bits(res.cand[i])[0] };
  }
  return { kind: 'done' };
}
