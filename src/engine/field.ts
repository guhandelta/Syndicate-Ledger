/**
 * The field-work family of decode puzzles: five deductions a detective makes on the spot, each worded from the
 * people and things of the story moment it is placed in (the lead passes the cast names it is about).
 *
 * DESIGN NOTE
 *   safe       - a lock with the owner's own rules for remembering it ("no digit twice", "the 2nd digit is 3 more than
 *                the 4th", "the whole code divides by 3"). Exactly one code obeys every rule. The answer is the code.
 *   informants - three to five informants. Each one is straight (every word true) or crooked (every word false); from
 *                Inspector up one may be two-faced (of their two lines exactly one is true). Each says who is straight,
 *                who is crooked, or who did or did not do the deed. Every way of sorting them that fits every line points
 *                at the same one culprit. The answer is the culprit's name.
 *   crossing   - a crew carrying the goods over a narrow gangway at night. Two can be on it at once, they need the one
 *                lantern for every crossing, and a pair walks at the slower one's pace. The answer is the fewest minutes
 *                the whole crew needs to get across (from Inspector up, sending the fastest back each time is not it).
 *   fuse       - a fire rig found after the blaze: fuses that each burn in a set time (unevenly, so only whole fuses
 *                and both-ends lighting measure time), lit one after another, the last one runs into the drum. The
 *                answer is the clock time of the fire, as four digits.
 *   sweep      - a floor of crates. Opened crates carry a tag with how many of the (up to eight) crates touching them
 *                hold contraband; the count on the stock sheet says how many there are in all. Exactly one way to place
 *                them fits every tag. The answer is the crates that hold it, in reading order ("A2 C4").
 *
 * Why each has exactly one answer: `solveField` recomputes it from the data alone by a full search (every code, every
 * sorting of the informants, every crossing order, the burn simulated minute by minute, every placement of the
 * contraband) and returns '' when the search finds none or more than one. The generators keep a puzzle only when that
 * search gives back the answer they drew.
 *
 * Difficulty is `level` 1 to 4 (Junior to Chief): a longer code with more and harder rules, more informants and a
 * two-faced one, a bigger crew whose fastest-escort plan is a trap, a rig with fuses burning side by side, a bigger floor.
 */
import { carryToken, showCarried } from './carry';
import type { Rng } from './rng';

export type FieldVariant = 'safe' | 'informants' | 'crossing' | 'fuse' | 'sweep';
export const FIELD_VARIANTS: FieldVariant[] = ['safe', 'informants', 'crossing', 'fuse', 'sweep'];

/* ------------------------------------------------------------------ safe */

export type SafeRule =
  /** digit i (0-based) is v */
  | { kind: 'is'; i: number; v: number }
  /** digit i is digit j moved on k places round 0-9 (so 8 moved on 4 is 2) */
  | { kind: 'wrap'; i: number; j: number; k: number }
  | { kind: 'sum'; i: number; j: number; v: number }
  /** digit i is k more than digit j */
  | { kind: 'more'; i: number; j: number; k: number }
  | { kind: 'bigger'; i: number; j: number }
  | { kind: 'even'; i: number; even: boolean }
  | { kind: 'total'; v: number }
  /** the whole code, read as a number, divides exactly by d */
  | { kind: 'divides'; d: number }
  | { kind: 'not'; v: number };

const ORD = ['1st', '2nd', '3rd', '4th', '5th', '6th'];

export function safeRuleHolds(r: SafeRule, c: number[]): boolean {
  switch (r.kind) {
    case 'is': return c[r.i] === r.v;
    case 'wrap': return c[r.i] === (c[r.j] + r.k) % 10;
    case 'sum': return c[r.i] + c[r.j] === r.v;
    case 'more': return c[r.i] - c[r.j] === r.k;
    case 'bigger': return c[r.i] > c[r.j];
    case 'even': return (c[r.i] % 2 === 0) === r.even;
    case 'total': return c.reduce((a, b) => a + b, 0) === r.v;
    case 'divides': return Number(c.join('')) % r.d === 0;
    case 'not': return !c.includes(r.v);
  }
}

/** A rule as the owner's note words it; `carry` turns the carried slots into their tokens. */
export function safeRuleLine(r: SafeRule, carry?: number[], slot?: number): string {
  const v = (x: number) => (slot !== undefined ? showCarried(carry, slot, x) : String(x));
  switch (r.kind) {
    case 'is': return `The ${ORD[r.i]} digit is ${v(r.v)}.`;
    case 'wrap': return `Count on ${v(r.k)} from the ${ORD[r.j]} digit (after 9 comes 0): that is the ${ORD[r.i]} digit.`;
    case 'sum': return `The ${ORD[r.i]} and ${ORD[r.j]} digits add up to ${r.v}.`;
    case 'more': return `The ${ORD[r.i]} digit is ${r.k} more than the ${ORD[r.j]} digit.`;
    case 'bigger': return `The ${ORD[r.i]} digit is bigger than the ${ORD[r.j]} digit.`;
    case 'even': return `The ${ORD[r.i]} digit is ${r.even ? 'even' : 'odd'}.`;
    case 'total': return `All the digits add up to ${r.v}.`;
    case 'divides': return `The whole code, read as one number, divides exactly by ${r.d}.`;
    case 'not': return `There is no ${r.v} in the code.`;
  }
}

/** Every code of `n` different digits, 0 to 9. */
function allCodes(n: number): number[][] {
  const out: number[][] = [];
  const cur: number[] = [];
  const used = new Array(10).fill(false);
  const go = () => {
    if (cur.length === n) { out.push(cur.slice()); return; }
    for (let d = 0; d <= 9; d++) {
      if (used[d]) continue;
      used[d] = true; cur.push(d); go(); cur.pop(); used[d] = false;
    }
  };
  go();
  return out;
}
const codeCache = new Map<number, number[][]>();
const codesOf = (n: number) => {
  if (!codeCache.has(n)) codeCache.set(n, allCodes(n));
  return codeCache.get(n)!;
};

export interface SafeData {
  variant: 'safe';
  length: number;
  /** The rules on the owner's note. When digits are carried in, rules 0 and 1 are the carried ones. */
  rules: SafeRule[];
}

/* ------------------------------------------------------------------ informants */

export type Kind = 'straight' | 'crooked' | 'two-faced';
export type InformantClaim =
  | { kind: 'is'; who: number; type: 'straight' | 'crooked' }
  | { kind: 'did'; who: number }
  | { kind: 'didnt'; who: number }
  /** "X and I are the same kind" */
  | { kind: 'same'; who: number };

export interface InformantsData {
  variant: 'informants';
  names: string[];
  /** lines[p] = what informant p said, one or two claims. */
  lines: InformantClaim[][];
  /** Told to the player: how many are crooked (Junior), or that one is two-faced (from Inspector up). */
  crookedCount?: number;
  twoFaced: boolean;
}

const claimTrue = (c: InformantClaim, speaker: number, kinds: Kind[], culprit: number) => {
  switch (c.kind) {
    case 'is': return kinds[c.who] === c.type;
    case 'did': return culprit === c.who;
    case 'didnt': return culprit !== c.who;
    case 'same': return kinds[c.who] === kinds[speaker];
  }
};

const linesFit = (lines: InformantClaim[], p: number, kinds: Kind[], culprit: number) => {
  const truths = lines.map((c) => claimTrue(c, p, kinds, culprit));
  if (kinds[p] === 'straight') return truths.every(Boolean);
  if (kinds[p] === 'crooked') return truths.every((t) => !t);
  return lines.length === 2 && truths[0] !== truths[1];
};

/** Every sorting of the informants and every culprit that fits all their lines and what the player is told. */
export function informantWorlds(d: InformantsData): { kinds: Kind[]; culprit: number }[] {
  const n = d.names.length;
  const out: { kinds: Kind[]; culprit: number }[] = [];
  const kindsList: Kind[][] = [];
  for (let mask = 0; mask < 1 << n; mask++) {
    const base: Kind[] = Array.from({ length: n }, (_, i) => ((mask >> i) & 1 ? 'crooked' : 'straight'));
    if (!d.twoFaced) kindsList.push(base);
    else for (let t = 0; t < n; t++) if (base[t] === 'straight') kindsList.push(base.map((k, i) => (i === t ? 'two-faced' : k)));
  }
  for (const kinds of kindsList) {
    if (d.crookedCount !== undefined && kinds.filter((k) => k === 'crooked').length !== d.crookedCount) continue;
    for (let culprit = 0; culprit < n; culprit++) if (d.lines.every((ls, p) => linesFit(ls, p, kinds, culprit))) out.push({ kinds, culprit });
  }
  return out;
}

/** A name as the informants say it: quote marks dropped. */
const said = (name: string) => name.replace(/["“”]/g, '');

/** One claim in the speaker's own words ("I" when they speak of themselves). */
export function informantLine(c: InformantClaim, names: string[], speaker: number): string {
  const who = c.who === speaker ? 'I' : said(names[c.who]);
  switch (c.kind) {
    case 'is': return `${said(names[c.who])} is ${c.type === 'straight' ? 'straight with you' : 'crooked'}.`;
    case 'did': return `${who} did it.`;
    case 'didnt': return `${who} did not do it.`;
    case 'same': return `${said(names[c.who])} and I are the same kind.`;
  }
}

/* ------------------------------------------------------------------ crossing */

export interface CrossingData {
  variant: 'crossing';
  crew: { name: string; minutes: number }[];
}

/** The fewest minutes to get the whole crew over, two at most at a time, the lantern carried each way. */
export function crossingMinutes(times: number[]): number {
  const n = times.length;
  const full = (1 << n) - 1;
  // state: who is still on the near side, and which side the lantern is on (0 near, 1 far)
  const best = new Map<number, number>();
  const key = (near: number, side: number) => near * 2 + side;
  const queue: [number, number, number][] = [[0, full, 0]];
  best.set(key(full, 0), 0);
  // every crew can always cross, so the queue reaches an empty near side before it runs dry
  for (;;) {
    queue.sort((a, b) => a[0] - b[0]);
    const [cost, near, side] = queue.shift()!;
    if (near === 0) return cost;
    const here = side === 0 ? near : full & ~near;
    const who = [...Array(n).keys()].filter((i) => (here >> i) & 1);
    const moves: number[][] = side === 0 ? who.flatMap((a, x) => who.slice(x).map((b) => (a === b ? [a] : [a, b]))) : who.map((a) => [a]);
    for (const m of moves) {
      const bits = m.reduce((s, i) => s | (1 << i), 0);
      const next = side === 0 ? near & ~bits : near | bits;
      const c = cost + Math.max(...m.map((i) => times[i]));
      const k = key(next, 1 - side);
      if (c < (best.get(k) ?? Infinity)) { best.set(k, c); queue.push([c, next, 1 - side]); }
    }
  }
}

/** The plan most people try first: the fastest walks each of the others over and comes back with the lantern. */
export const escortMinutes = (times: number[]) => {
  const s = times.slice().sort((a, b) => a - b);
  return s.slice(1).reduce((a, b) => a + b, 0) + (s.length - 2) * s[0];
};

/* ------------------------------------------------------------------ fuse */

/** One step of the rig: when `after` burns out (or at the start, `after` null), light these ends. */
export interface FuseStep { after: number | null; light: { fuse: number; ends: 1 | 2 }[] }
export interface FuseData {
  variant: 'fuse';
  /** When the first fuse was lit, minutes after midnight. */
  lit: number;
  fuses: { name: string; minutes: number }[];
  steps: FuseStep[];
  /** The fuse that runs into the drum: the fire starts when it burns out. */
  last: number;
}

/**
 * Burns the rig. A fuse burns in `minutes` from one end and in half that from both (it burns unevenly, so nothing else
 * can be read off it). Lighting the other end of a burning fuse halves what is left. Returns the minute each fuse burns
 * out, or null when the rig never lights a fuse, lights a lit end twice, or a time is not a whole minute.
 */
export function burnRig(d: FuseData): number[] | null {
  const n = d.fuses.length;
  const left = d.fuses.map((f) => f.minutes); // one-end minutes left
  const ends = new Array(n).fill(0);
  const out = new Array<number | null>(n).fill(null);
  let now = 0;
  const lightFor = (after: number | null) => {
    for (const s of d.steps.filter((s) => s.after === after)) for (const l of s.light) {
      if (out[l.fuse] !== null || ends[l.fuse] + l.ends > 2) return false;
      ends[l.fuse] += l.ends;
    }
    return true;
  };
  if (!lightFor(null)) return null;
  for (;;) {
    const burning = [...Array(n).keys()].filter((i) => ends[i] > 0 && out[i] === null);
    if (!burning.length) break;
    const step = Math.min(...burning.map((i) => left[i] / ends[i]));
    if (!Number.isInteger(step)) return null;
    now += step;
    burning.forEach((i) => (left[i] -= step * ends[i]));
    const done = burning.filter((i) => left[i] === 0);
    for (const i of done) out[i] = now;
    for (const i of done) if (!lightFor(i)) return null;
  }
  return out.every((t) => t !== null) ? (out as number[]) : null;
}

/* ------------------------------------------------------------------ sweep */

export interface SweepData {
  variant: 'sweep';
  rows: number;
  cols: number;
  /** One per crate in reading order: the tag's number on an opened crate, null on a shut one. */
  tags: (number | null)[];
  /** How many crates hold contraband in all. */
  total: number;
}

const crateName = (i: number, cols: number) => `${String.fromCharCode(65 + Math.floor(i / cols))}${(i % cols) + 1}`;
const neighbours = (i: number, rows: number, cols: number) => {
  const r = Math.floor(i / cols);
  const c = i % cols;
  const out: number[] = [];
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
    if (!dr && !dc) continue;
    const rr = r + dr;
    const cc = c + dc;
    if (rr >= 0 && rr < rows && cc >= 0 && cc < cols) out.push(rr * cols + cc);
  }
  return out;
};

/** Every placement of the contraband in the shut crates that fits every tag and the total, up to `limit` of them. */
export function sweepPlacements(d: SweepData, limit = 2): number[][] {
  const shut = d.tags.map((t, i) => (t === null ? i : -1)).filter((i) => i >= 0);
  const tagged = d.tags.map((t, i) => (t !== null ? i : -1)).filter((i) => i >= 0);
  const nb = d.tags.map((_, i) => neighbours(i, d.rows, d.cols));
  const state = new Array<number>(d.tags.length).fill(0); // 0 unknown, 1 contraband, 2 empty (opened crates are empty)
  tagged.forEach((i) => (state[i] = 2));
  const out: number[][] = [];
  const ok = () => tagged.every((t) => {
    let full = 0;
    let open = 0;
    for (const j of nb[t]) { if (state[j] === 1) full++; else if (state[j] === 0) open++; }
    return full <= d.tags[t]! && full + open >= d.tags[t]!;
  });
  const go = (k: number, placed: number) => {
    if (out.length >= limit) return;
    if (placed > d.total || placed + (shut.length - k) < d.total) return;
    if (!ok()) return;
    if (k === shut.length) { out.push(shut.filter((i) => state[i] === 1)); return; }
    for (const v of [1, 2]) { state[shut[k]] = v; go(k + 1, placed + (v === 1 ? 1 : 0)); }
    state[shut[k]] = 0;
  };
  go(0, 0);
  return out;
}

/** The floor as the stock sheet draws it: one line per row, `?` for a shut crate. */
export const sweepRows = (d: SweepData): string[] => Array.from({ length: d.rows }, (_, r) =>
  `${String.fromCharCode(65 + r)}  ${d.tags.slice(r * d.cols, (r + 1) * d.cols).map((t) => (t === null ? '?' : String(t))).join(' ')}`);

/* ------------------------------------------------------------------ shared */

export type FieldData = SafeData | InformantsData | CrossingData | FuseData | SweepData;

const hhmm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}${String(m % 60).padStart(2, '0')}`;
const clock = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/** A person's short name, as the player would type it: titles and quotes dropped, the first name kept. */
export const shortName = (name: string): string => {
  const words = name.replace(/["“”]/g, '').split(/\s+/).filter((w) => w && !/^(sgt|capt|dr|officer|mr|mrs|ms|inspector|chief)\.?$/i.test(w));
  return (words[0] ?? name).toUpperCase().replace(/[^A-Z]/g, '');
};

/** Recomputes the answer from the data alone; '' when there is not exactly one. */
export function solveField(d: FieldData): string {
  switch (d.variant) {
    case 'safe': {
      if (d.length < 3 || d.length > 6) return '';
      const fits = codesOf(d.length).filter((c) => d.rules.every((r) => safeRuleHolds(r, c)));
      return fits.length === 1 ? fits[0].join('') : '';
    }
    case 'informants': {
      const culprits = new Set(informantWorlds(d).map((w) => w.culprit));
      return culprits.size === 1 ? shortName(d.names[[...culprits][0]]) : '';
    }
    case 'crossing':
      return d.crew.length >= 3 && d.crew.every((c) => c.minutes > 0) ? String(crossingMinutes(d.crew.map((c) => c.minutes))) : '';
    case 'fuse': {
      const t = burnRig(d);
      return t ? hhmm(d.lit + t[d.last]) : '';
    }
    case 'sweep': {
      const ps = sweepPlacements(d);
      return ps.length === 1 ? ps[0].map((i) => crateName(i, d.cols)).join(' ') : '';
    }
  }
}

/** The exhibit lines that carry the data, so a puzzle is worded from it. */
export function fieldLines(d: FieldData, carry?: number[]): string[] {
  switch (d.variant) {
    case 'safe':
      return ['No digit is used twice.', ...d.rules.map((r, i) => safeRuleLine(r, carry, carry && i < 2 ? i : undefined))];
    case 'informants':
      return d.names.map((n, p) => `${said(n)}: "${d.lines[p].map((c) => informantLine(c, d.names, p)).join(' ')}"`);
    case 'crossing':
      return d.crew.map((c, i) => `${c.name} crosses in ${showCarried(carry, i, c.minutes)} minutes.`);
    case 'fuse':
      return [
        `The first fuse was lit at ${clock(d.lit)}.`,
        ...d.fuses.map((f) => `Fuse ${f.name}: burns end to end in ${f.minutes} minutes.`),
        ...d.steps.map((s) => `${s.after === null ? 'At the start' : `When fuse ${d.fuses[s.after].name} burns out`}: ${s.light.map((l) => `light ${l.ends === 2 ? 'both ends of' : 'one end of'} fuse ${d.fuses[l.fuse].name}`).join(', and ')}.`),
        `Fuse ${d.fuses[d.last].name} runs into the drum.`,
      ];
    case 'sweep':
      return [`   ${Array.from({ length: d.cols }, (_, c) => c + 1).join(' ')}`, ...sweepRows(d), `Stock sheet: ${d.total} crates hold the goods.`];
  }
}

/** The carried numbers' places in the data, for `carryMatters`: the data with carried number `i` set to `v`. */
export function fieldWithCarry(d: SafeData | CrossingData, i: number, v: number): FieldData {
  // a safe's rule 0 is "the 1st digit is", rule 1 "count on k from the 1st digit"
  if (d.variant === 'safe') return { ...d, rules: d.rules.map((r, j) => (j !== i ? r : ({ ...r, [i === 0 ? 'v' : 'k']: v } as SafeRule))) };
  return { ...d, crew: d.crew.map((c, j) => (j === i ? { ...c, minutes: v } : c)) };
}
/** The numbers in the carried slots of the data. */
export function fieldCarried(d: SafeData | CrossingData): number[] {
  if (d.variant === 'safe') return d.rules.slice(0, 2).map((r) => (r as { v?: number; k?: number }).v ?? (r as { k: number }).k);
  return d.crew.slice(0, 2).map((c) => c.minutes);
}

type Built = { data: FieldData; exhibits: { title: string; lines: string[] }[]; question: string };

/** People to use when the lead names none: harbor folk with no part in the case. */
const FOLK = ['Umer', 'Bharath', 'Latha', 'Murali', 'Revathi', 'Kumaran', 'Saroja', 'Velan'];

/** `n` people for a puzzle: the lead's own first, then harbor folk, never two with the same short name. */
function peopleFor(n: number, rng: Rng, names?: string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const name of [...rng.shuffle((names ?? []).slice()), ...rng.shuffle(FOLK.slice())]) {
    const s = shortName(name);
    if (!s || seen.has(s)) continue;
    seen.add(s);
    out.push(name);
    if (out.length === n) break;
  }
  return out;
}

/** Carried numbers (two): the 1st digit, and how far round 0-9 the last digit is counted on from it. */
export function genSafe(level: number, rng: Rng, carry?: number[]): Built {
  const n = [4, 4, 5, 6][level - 1];
  const kinds: SafeRule['kind'][] = level === 1 ? ['sum', 'more', 'even', 'bigger', 'is'] : level === 2 ? ['sum', 'more', 'even', 'bigger', 'total', 'not'] : ['sum', 'more', 'even', 'bigger', 'total', 'divides', 'not'];
  const maxRules = [5, 6, 7, 9][level - 1];
  for (;;) {
    // always draw, so the same seed gives the same puzzle whatever is carried in
    const drawn = [rng.int(1, 9), rng.int(1, 9)];
    const first = carry ? carry[0] : drawn[0];
    const k = carry ? carry[1] : drawn[1];
    const lastDigit = (first + k) % 10;
    const rest = rng.shuffle([...Array(10).keys()].filter((x) => x !== first && x !== lastDigit)).slice(0, n - 2);
    const code = [first, ...rest, lastDigit];
    const rules: SafeRule[] = [{ kind: 'is', i: 0, v: first }, { kind: 'wrap', i: n - 1, j: 0, k }];
    let fits = codesOf(n).filter((c) => rules.every((r) => safeRuleHolds(r, c)));
    let tries = 0;
    while (fits.length > 1 && rules.length < maxRules + 4 && tries++ < 200) {
      const kind = rng.pick(kinds);
      const i = rng.int(0, n - 1);
      let j = rng.int(0, n - 2);
      if (j >= i) j++;
      let r: SafeRule;
      if (kind === 'sum') r = { kind, i, j, v: code[i] + code[j] };
      else if (kind === 'more') r = code[i] > code[j] ? { kind, i, j, k: code[i] - code[j] } : { kind, i: j, j: i, k: code[j] - code[i] };
      else if (kind === 'bigger') r = code[i] > code[j] ? { kind, i, j } : { kind, i: j, j: i };
      else if (kind === 'even') r = { kind, i, even: code[i] % 2 === 0 };
      else if (kind === 'total') r = { kind, v: code.reduce((a, b) => a + b, 0) };
      else if (kind === 'divides') {
        const num = Number(code.join(''));
        const ds = [3, 4, 7, 9, 11].filter((x) => num % x === 0);
        if (!ds.length) continue;
        r = { kind, d: rng.pick(ds) };
      } else if (kind === 'not') r = { kind, v: rng.pick([...Array(10).keys()].filter((x) => !code.includes(x))) };
      else r = { kind: 'is', i, v: code[i] };
      if (r.kind === 'is' && (r.i === 0 || level > 1)) continue;
      const next = fits.filter((c) => safeRuleHolds(r, c));
      if (next.length === fits.length) continue;
      rules.push(r);
      fits = next;
    }
    /* v8 ignore next -- the rules run out before one code is left only on a rare draw; the next draw works */
    if (fits.length !== 1) continue;
    // drop rules the code does not need (never the two carried ones), so every line on the note does work
    for (let x = rules.length - 1; x >= 2; x--) {
      const without = rules.filter((_, y) => y !== x);
      if (codesOf(n).filter((c) => without.every((r) => safeRuleHolds(r, c))).length === 1) rules.splice(x, 1);
    }
    if (rules.length > maxRules || rules.length < 4) continue;
    const data: SafeData = { variant: 'safe', length: n, rules };
    /* v8 ignore next -- the filter above already left only this code; a guard against a future rule kind */
    if (solveField(data) !== code.join('')) continue;
    return {
      data,
      exhibits: [
        { title: "The owner's reminder card", lines: fieldLines(data, carry) },
        { title: 'The lock', lines: [`${n} digits, each 0 to 9.`] },
      ],
      question: `Only one ${n}-digit code keeps every rule on the card. Type it.`,
    };
  }
}

export function genInformants(level: number, rng: Rng, names?: string[]): Built {
  const n = [3, 4, 4, 5][level - 1];
  const twoFaced = level >= 3;
  const people = peopleFor(n, rng, names);
  for (;;) {
    const culprit = rng.int(0, n - 1);
    const kinds: Kind[] = people.map(() => (rng.next() < 0.45 ? 'crooked' : 'straight'));
    if (twoFaced) {
      const straight = kinds.map((k, i) => (k === 'straight' ? i : -1)).filter((i) => i >= 0);
      if (!straight.length) continue;
      kinds[rng.pick(straight)] = 'two-faced';
    }
    if (!kinds.includes('crooked')) continue;
    const per = level >= 3 ? 2 : 1;
    const claimFor = (p: number): InformantClaim => {
      let who = rng.int(0, n - 2);
      if (who >= p) who++;
      const pick = rng.int(0, 3);
      if (pick === 0) return { kind: 'is', who, type: rng.next() < 0.5 ? 'straight' : 'crooked' };
      if (pick === 1) return { kind: 'did', who: rng.int(0, n - 1) };
      if (pick === 2) return { kind: 'didnt', who: rng.int(0, n - 1) };
      return { kind: 'same', who };
    };
    const lines: InformantClaim[][] = [];
    let stuck = false;
    for (let p = 0; p < n && !stuck; p++) {
      const ls: InformantClaim[] = [];
      for (let t = 0; t < 200 && !(ls.length === per && linesFit(ls, p, kinds, culprit)); t++) {
        if (ls.length === per) ls.length = 0;
        ls.push(claimFor(p));
      }
      /* v8 ignore next -- a fitting line is found within a few draws */
      if (!(ls.length === per && linesFit(ls, p, kinds, culprit))) stuck = true;
      lines.push(ls);
    }
    /* v8 ignore next -- a fitting line is found within a few draws */
    if (stuck) continue;
    const data: InformantsData = { variant: 'informants', names: people, lines, twoFaced, ...(level === 1 ? { crookedCount: kinds.filter((k) => k === 'crooked').length } : {}) };
    if (solveField(data) !== shortName(people[culprit])) continue;
    const told = level === 1
      ? [`${data.crookedCount} of them ${data.crookedCount === 1 ? 'is' : 'are'} crooked: every word a crooked one says is false. The rest are straight: every word true.`]
      : ['Each of them is straight (every word true) or crooked (every word false).', ...(twoFaced ? ['One of them is two-faced: of their two lines, one is true and one is false. A two-faced one is neither straight nor crooked.'] : [])];
    return {
      data,
      exhibits: [
        { title: 'What each of them told you', lines: fieldLines(data) },
        { title: 'What you know about them', lines: [...told, 'Exactly one of them did it.'] },
      ],
      question: 'Who did it? Type their name.',
    };
  }
}

/** Carried numbers (two): how many minutes the first two of the crew take to cross. */
export function genCrossing(level: number, rng: Rng, carry?: number[], names?: string[]): Built {
  const n = [3, 4, 4, 5][level - 1];
  const people = peopleFor(n, rng, names);
  for (;;) {
    const drawn = [rng.int(1, 9), rng.int(1, 9)];
    const a = carry ? carry[0] : drawn[0];
    const b = carry ? carry[1] : drawn[1];
    const hi = [12, 15, 20, 25][level - 1];
    const others = Array.from({ length: n - 2 }, () => rng.int(Math.max(a, b) + 1, hi));
    const times = [a, b, ...others];
    // the drawn paces differ from each other (they are all slower than the first two); the two carried in may be equal,
    // so a carry of two equal numbers never leaves this loop drawing for ever
    if (new Set(others).size !== others.length || (!carry && a === b)) continue;
    const best = crossingMinutes(times);
    // from Inspector up, the plan most people try first must be a trap
    if (level >= 3 && best >= escortMinutes(times)) continue;
    const crew = people.map((name, i) => ({ name, minutes: times[i] }));
    const data: CrossingData = { variant: 'crossing', crew };
    return {
      data,
      exhibits: [
        { title: 'The crew, timed on the gangway', lines: fieldLines(data, carry) },
        { title: 'The gangway at night', lines: ['It holds two at once. They have one lantern, and nobody crosses without it, so someone has to bring it back each time.', 'Two crossing together walk at the slower one\'s pace.'] },
      ],
      question: 'What is the fewest minutes the whole crew needed to get across? Type the number.',
    };
  }
}

const FUSE_NAMES = ['A', 'B', 'C', 'D'];

export function genFuse(level: number, rng: Rng): Built {
  for (;;) {
    const lit = rng.int(22 * 60, 23 * 60 + 50);
    const even = (lo: number, hi: number) => rng.int(lo / 4, hi / 4) * 4;
    let fuses: { minutes: number }[];
    let steps: FuseStep[];
    let last: number;
    if (level === 1) {
      // one fuse lit at both ends, then the next from one end
      fuses = [{ minutes: even(20, 60) }, { minutes: even(8, 40) }];
      steps = [{ after: null, light: [{ fuse: 0, ends: 2 }] }, { after: 0, light: [{ fuse: 1, ends: 1 }] }];
      last = 1;
    } else if (level === 2) {
      const pick = rng.int(0, 1);
      fuses = [{ minutes: even(20, 60) }, { minutes: even(20, 60) }, { minutes: even(8, 40) }];
      steps = [{ after: null, light: [{ fuse: 0, ends: pick ? 1 : 2 }] }, { after: 0, light: [{ fuse: 1, ends: pick ? 2 : 1 }] }, { after: 1, light: [{ fuse: 2, ends: 2 }] }];
      last = 2;
    } else {
      // two side by side: A from both ends and B from one; when A is out, B's other end is lit
      fuses = [{ minutes: even(20, 60) }, { minutes: even(24, 80) }, { minutes: even(8, 40) }];
      steps = [{ after: null, light: [{ fuse: 0, ends: 2 }, { fuse: 1, ends: 1 }] }, { after: 0, light: [{ fuse: 1, ends: 1 }] }, { after: 1, light: [{ fuse: 2, ends: rng.next() < 0.5 ? 1 : 2 }] }];
      last = 2;
      if (level === 4) {
        fuses.push({ minutes: even(8, 40) });
        // one more fuse after the third, lit from both ends, runs into the drum
        steps.push({ after: 2, light: [{ fuse: 3, ends: 2 }] });
        last = 3;
      }
    }
    const order = rng.shuffle([...fuses.keys()]);
    // name the fuses in a shuffled order, so the letters do not give away the order they burn in
    const named = fuses.map((f, i) => ({ name: FUSE_NAMES[order.indexOf(i)], minutes: f.minutes }));
    const data: FuseData = { variant: 'fuse', lit, fuses: named, steps, last };
    const t = burnRig(data);
    if (!t) continue;
    return {
      data,
      exhibits: [
        { title: 'The rig, drawn from what was left of it', lines: fieldLines(data) },
        { title: 'Note from the fire officer', lines: ['These fuses burn unevenly: half the length is not half the time. Lit at both ends, a fuse burns out in half its time. Lighting the other end of a burning fuse halves what it has left.'] },
      ],
      question: 'At what time did the fire start? Type it as four digits (24-hour clock).',
    };
  }
}

export function genSweep(level: number, rng: Rng): Built {
  const [rows, cols] = [[4, 4], [5, 5], [6, 6], [7, 7]][level - 1];
  const keepShut = [5, 9, 14, 20][level - 1];
  for (;;) {
    const cells = rows * cols;
    const goods = rng.int(Math.round(cells * 0.14), Math.round(cells * 0.2));
    const where = new Set(rng.shuffle([...Array(cells).keys()]).slice(0, goods));
    const count = (i: number) => neighbours(i, rows, cols).filter((j) => where.has(j)).length;
    const tags: (number | null)[] = [...Array(cells).keys()].map((i) => (where.has(i) ? null : count(i)));
    const d: SweepData = { variant: 'sweep', rows, cols, tags, total: goods };
    // shut more crates while the tags still leave one placement
    for (const i of rng.shuffle([...Array(cells).keys()].filter((i) => !where.has(i)))) {
      if (tags.filter((t) => t === null).length - goods >= keepShut) break;
      tags[i] = null;
      if (sweepPlacements(d).length !== 1) tags[i] = count(i);
    }
    /* v8 ignore next -- a floor whose tags give too much away is drawn again */
    if (tags.filter((t) => t === null).length - goods < keepShut - 2) continue;
    const answer = [...where].sort((a, b) => a - b).map((i) => crateName(i, cols)).join(' ');
    /* v8 ignore next -- every shut crate was kept shut only while one placement was left */
    if (solveField(d) !== answer) continue;
    return {
      data: d,
      exhibits: [
        { title: 'The crate floor (rows A, B, ...; columns 1, 2, ...)', lines: fieldLines(d) },
        { title: 'How the tags work', lines: ['An opened crate is empty. Its tag says how many of the crates touching it (sides and corners) hold the goods. A ? is a crate nobody has opened.'] },
      ],
      question: 'Which crates hold the goods? Type them in reading order, row by row, separated by spaces (for example A2 C4).',
    };
  }
}

export { carryToken };
