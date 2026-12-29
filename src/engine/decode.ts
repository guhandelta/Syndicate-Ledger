/**
 * Decode puzzles: read the exhibits, apply a rule, type the answer.
 *
 * DESIGN NOTE
 * What it is: one engine for the "code" family. A puzzle has a `variant` (which rule), a few `exhibits`
 * (short documents the player reads, as plain lines of text), a `question`, and one `answer` the player types.
 * Every variant is a pure rule over its exhibits, so the answer is always exactly one string:
 *   book   - page-line-word triples looked up in a book page set, the words read in order.
 *   keypad - a string of phone-keypad digits; exactly one name on the contact list spells it.
 *   shift  - a message whose letters are moved on by a repeating numeric key (a badge number).
 *   daybook - the twin ledger as a clerk's day book with the Tamil signs ௷ in, ௶ out, ௸ as above (daybook.ts).
 *   kallan  - the slip game கள்ளன் போலீஸ்: who holds the Thief slip, when the Thief lies and the rest tell the truth (kallan.ts).
 *   thambalam - கிச்சுக் கிச்சுத் தாம்பாளம்: follow a token moved along a row of sand heaps, when one witness lies (thambalam.ts).
 *   kuzhuu  - குழூஉக்குறி: the gang's flower-name code for digits, worked out from coded sums (kuzhuu.ts).
 *   uyirmei - the same idea on the Tamil letter chart: row-column places whose rows were moved on (uyirmei.ts).
 *   date   - a circled calendar date moved on or back by a number of days; the PIN is the new month and day.
 *   check  - five serial numbers; the rule on a sticky note holds for all but one forged serial.
 *   dial   - a safe dial with wrap-around; the code is where the dial stops after each turn.
 *
 * Why it has exactly one answer: `solveDecode` recomputes the answer from the structured `data` using only the
 * rule (not the generator's choices) and `verifyDecode` checks it equals the stored answer, that the exhibits
 * were built from the same data, and the variant's own uniqueness check (one contact spells the digits, one
 * serial breaks the rule). Nothing in a decode puzzle is a guess: the answer follows from reading.
 *
 * Difficulty is `level` 1 to 4 (Junior to Chief): more triples, longer words and keys, more serials checked by a
 * harder rule, more turns of the dial and a date that crosses month and year ends.
 *
 * The answer is `answer`: capital letters, digits and single spaces, compared after `normalizeAnswer`.
 */
import { bookAnswerTa } from './bookTa';
import { calcLines, genCooling, genDice, genReceipt, genTriangulate, genZone, solveCalc, type CalcData } from './calc';
import { daybookCarried, daybookLines, daybookWithCarry, genDaybook, solveDaybook, type DaybookData } from './daybook';
import { genKallan, kallanAlso, kallanLines, solveKallan, type KallanData } from './kallan';
import { genThambalam, solveThambalam, thambalamLines, type ThambalamData } from './thambalam';
import { genKuzhuu, kuzhuuCarried, kuzhuuLines, kuzhuuWithCarry, solveKuzhuu, type KuzhuuData } from './kuzhuu';
import { genUyirmei, solveUyirmei, tamilWordProblem, uyirmeiCarried, uyirmeiFits, uyirmeiWithCarry, type UyirmeiData } from './uyirmei';
import { tamilLetters } from './tamilLetters';
import { almanacCarried, almanacFits, almanacWithCarry, genNazhigai, genTamilDate, solveAlmanac, type AlmanacData } from './almanac';
import { carryToken, showCarried } from './carry';
import { confusionLines, genMirror, genOpposite, solveConfusion, type ConfusionData } from './confusion';
import { fieldCarried, fieldLines, fieldWithCarry, genCrossing, genFuse, genInformants, genSafe, genSweep, solveField, type FieldData } from './field';
import { genPattern, genTimetable, solveTrail, trailLines, type TrailData } from './trail';
import { genFraming, opticalLines, solveOptical, type OpticalData } from './optical';
import { genBenford, genDilemma, genPin, profilingLines, solveProfiling, type ProfilingData } from './profiling';
import { genAnchor, genOffset, genTwin, memoryLines, solveMemory, type MemoryData } from './memory';
import { genNonogram, gridLines, solveGrid, type GridData } from './grid';
import { genBulls, genScale, genSmudge, guessLines, solveGuess, type GuessData } from './guess';
import { makeRng, type Rng } from './rng';
import type { Via } from './via';

export type DecodeVariant = 'book' | 'keypad' | 'shift' | 'date' | 'check' | 'dial' | 'bulls' | 'smudge' | 'scale' | 'receipt' | 'zone' | 'cooling' | 'triangulate' | 'dice' | 'nonogram' | 'twin' | 'anchor' | 'offset' | 'mirror' | 'opposite' | 'pin' | 'benford' | 'dilemma' | 'framing' | 'timetable' | 'pattern' | 'safe' | 'informants' | 'crossing' | 'fuse' | 'sweep' | 'tamilDate' | 'nazhigai' | 'uyirmei' | 'daybook' | 'kallan' | 'thambalam' | 'kuzhuu';
export const DECODE_VARIANTS: DecodeVariant[] = ['book', 'keypad', 'shift', 'date', 'check', 'dial', 'bulls', 'smudge', 'scale', 'receipt', 'zone', 'cooling', 'triangulate', 'dice', 'nonogram', 'twin', 'anchor', 'offset', 'mirror', 'opposite', 'pin', 'benford', 'dilemma', 'framing', 'timetable', 'pattern', 'safe', 'informants', 'crossing', 'fuse', 'sweep', 'tamilDate', 'nazhigai', 'uyirmei', 'daybook', 'kallan', 'thambalam', 'kuzhuu'];

export interface Exhibit {
  title: string;
  lines: string[];
}

/** The structured facts behind each variant; the exhibits are only their wording. */
export type DecodeData =
  | { variant: 'book'; pages: string[][][]; picks: [number, number, number][] }
  | { variant: 'keypad'; digits: string; names: string[] }
  | { variant: 'shift'; cipher: string; key: number[] }
  | { variant: 'date'; month: number; day: number; days: number; direction: 1 | -1 }
  | { variant: 'check'; serials: string[]; rule: CheckRule }
  | { variant: 'dial'; size: number; moves: { dir: 'R' | 'L'; steps: number }[] }
  | GuessData
  | CalcData
  | MemoryData
  | ConfusionData
  | ProfilingData
  | OpticalData
  | TrailData
  | GridData
  | FieldData
  | AlmanacData
  | UyirmeiData
  | DaybookData
  | KallanData
  | ThambalamData
  | KuzhuuData;

/** A weighted rule counts every 2nd digit `weight` times (3 unless the rule says otherwise); the check digit is what is left after dividing by `mod`. */
export type CheckRule = { kind: 'sum'; mod: number } | { kind: 'weighted'; mod: number; weight?: number };

export interface DecodePuzzle {
  type: 'decode';
  variant: DecodeVariant;
  level: number;
  exhibits: Exhibit[];
  question: string;
  data: DecodeData;
  answer: string;
  /** Other spellings taken as right too: a Tamil name's Latin spelling. */
  also?: string[];
  seed: number;
  /** The characters in the answer, so a decode lead sizes like the other leads. */
  size: number;
  /**
   * Numbers carried in from earlier leads. Slot i appears in the exhibits as the token `carryToken(i)`, which the game
   * words as a pointer back ("the 2nd digit of the code in ..."); `via` says where each came from.
   */
  carry?: number[];
  via?: Via[];
  /** A decode puzzle has no witnesses, so no statements to mark; these keep it shaped like the other puzzles. */
  statements: never[];
  truth: never[];
  liarCounts: number[];
}

/** Capital letters, Tamil letters, digits, one space between words; everything else dropped. */
export const normalizeAnswer = (s: string): string => s.normalize('NFC').toUpperCase().replace(/[^A-Z0-9 \u0B80-\u0BFF]/g, '').replace(/\s+/g, ' ').trim();

/** The stand-in for carried number `i` (counted from 0) in the exhibits. */
export { carryToken };
const show = showCarried;

/** The variants whose rule can take carried numbers, and the range each slot accepts. */
export function carrySlots(variant: DecodeVariant, level: number): [number, number][] {
  switch (variant) {
    case 'shift':
    case 'uyirmei':
    case 'dial':
    case 'date':
      return [[1, 9], [1, 9]];
    case 'book':
      return [[1, 3 + level * 2], [1, 3 + level]];
    case 'check': // how many times every 2nd digit counts, and what the total is divided by
      return [[2, 9], [2, 9]];
    case 'zone': // the two zones' hours ahead of UTC
      return [[1, 9], [1, 9]];
    case 'receipt': // the prices of the first two items
      return [[2, 9], [2, 9]];
    case 'cooling': // degrees lost an hour, minutes the clock runs fast
      return [[2, 9], [1, 9]];
    case 'triangulate': // where the first tower stands
      return [[1, 9], [1, 9]];
    case 'smudge': // two of the smudged keys
      return [[1, 9], [1, 9]];
    case 'pin': // the first two digits of the first week's PIN
      return [[1, 9], [1, 9]];
    case 'kuzhuu': // the digits of the two code words the scrap gives
    case 'twin': // the leading digits of the first two lines of the ledger
    case 'daybook':
      return [[1, 9], [1, 9]];
    case 'safe': // the 1st digit, and how far round 0-9 the last digit is counted on from it
      return [[1, 9], [1, 9]];
    case 'crossing': // the minutes the first two of the crew take on the gangway
      return [[1, 9], [1, 9]];
    case 'tamilDate': // the circled month and day
      return [[1, 9], [1, 9]];
    case 'nazhigai': // the நாழிகை waited, and the minutes sunrise came after six
      return [[1, 9], [0, 9]];
    default:
      return [];
  }
}

export const BOOK_WORDS = [
  'ANCHOR', 'LANTERN', 'HARBOR', 'COPPER', 'SHUTTER', 'BEACON', 'CARGO', 'ROPE', 'TIMBER', 'WINDOW', 'BRIDGE', 'FERRY', 'GRAVEL', 'KETTLE', 'MARKET', 'NEEDLE',
  'ORCHARD', 'PEPPER', 'QUARRY', 'RIBBON', 'SADDLE', 'TUNNEL', 'UMBRELLA', 'VELVET', 'WHARF', 'YELLOW', 'ZIPPER', 'BASKET', 'CANDLE', 'DOCKET', 'ENGINE', 'FOSSIL',
  'GARDEN', 'HAMMER', 'IRON', 'JACKET', 'KEYHOLE', 'LEDGER', 'MIRROR', 'NAPKIN', 'OYSTER', 'PADLOCK', 'RADIO', 'SALMON', 'TICKET', 'VALVE', 'WAGON', 'BARREL',
];
const SHORT = BOOK_WORDS.filter((w) => w.length <= 6);
const NAMES = ['MARK', 'JOHN', 'ANNA', 'LENA', 'RAJA', 'SEVA', 'MEERA', 'KAVIN', 'DEVA', 'NOOR', 'TARA', 'ISHA', 'OMAR', 'BELA', 'HARI', 'VIKA', 'ROSE', 'CODY', 'LUCA', 'PIA'];

const KEYS: Record<string, string> = { A: '2', B: '2', C: '2', D: '3', E: '3', F: '3', G: '4', H: '4', I: '4', J: '5', K: '5', L: '5', M: '6', N: '6', O: '6', P: '7', Q: '7', R: '7', S: '7', T: '8', U: '8', V: '8', W: '9', X: '9', Y: '9', Z: '9' };
/** The phone-keypad digits a word is typed with. */
export const keypadDigits = (word: string): string => [...word].map((c) => KEYS[c]).join('');

const A = 65;
const shiftBy = (ch: string, by: number) => String.fromCharCode(A + ((((ch.charCodeAt(0) - A + by) % 26) + 26) % 26));
export const encodeShift = (plain: string, key: number[]) => [...plain].map((c, i) => shiftBy(c, key[i % key.length])).join('');
export const decodeShift = (cipher: string, key: number[]) => [...cipher].map((c, i) => shiftBy(c, -key[i % key.length])).join('');

const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const pad2 = (n: number) => String(n).padStart(2, '0');
/** Moves a month/day (in a year of 365 days) on by `days`, wrapping past the year's ends. */
export function moveDate(month: number, day: number, days: number): [number, number] {
  let doy = day;
  for (let m = 1; m < month; m++) doy += MONTH_DAYS[m - 1];
  doy = ((((doy - 1 + days) % 365) + 365) % 365) + 1;
  let m = 1;
  while (doy > MONTH_DAYS[m - 1]) doy -= MONTH_DAYS[m++ - 1];
  return [m, doy];
}

/** True for a serial that obeys the rule: its last digit is the check digit of the digits before it. */
export function serialHolds(serial: string, rule: CheckRule): boolean {
  const ds = [...serial].map(Number);
  const body = ds.slice(0, -1);
  return checkDigit(body, rule) === ds[ds.length - 1];
}
const checkDigit = (body: number[], rule: CheckRule) => (rule.kind === 'sum' ? body.reduce((a, b) => a + b, 0) : body.reduce((a, b, i) => a + b * (i % 2 === 0 ? 1 : (rule.weight ?? 3)), 0)) % rule.mod;

/** Where the dial stops after each move, starting at 0. */
export const dialStops = (size: number, moves: { dir: 'R' | 'L'; steps: number }[]): number[] => {
  const out: number[] = [];
  let at = 0;
  for (const m of moves) {
    at = (((at + (m.dir === 'R' ? m.steps : -m.steps)) % size) + size) % size;
    out.push(at);
  }
  return out;
};

const wordAt = (pages: string[][][], [p, l, w]: [number, number, number]) => pages[p - 1][l - 1][w - 1];

/** Recomputes the answer from the data alone, by the rule. */
export function solveDecode(d: DecodeData): string {
  switch (d.variant) {
    case 'book':
      return d.picks.map((t) => wordAt(d.pages, t)).join(' ');
    case 'keypad': {
      const hits = d.names.filter((n) => keypadDigits(n) === d.digits);
      return hits.length === 1 ? hits[0] : '';
    }
    case 'shift':
      return decodeShift(d.cipher, d.key);
    case 'date': {
      const [m, day] = moveDate(d.month, d.day, d.direction * d.days);
      return pad2(m) + pad2(day);
    }
    case 'check': {
      const bad = d.serials.filter((s) => !serialHolds(s, d.rule));
      return bad.length === 1 ? bad[0] : '';
    }
    case 'dial':
      return dialStops(d.size, d.moves).map(pad2).join('');
    case 'receipt':
    case 'zone':
    case 'cooling':
    case 'triangulate':
    case 'dice':
      return solveCalc(d);
    case 'twin':
    case 'anchor':
    case 'offset':
      return solveMemory(d);
    case 'daybook':
      return solveDaybook(d);
    case 'kallan':
      return solveKallan(d);
    case 'thambalam':
      return solveThambalam(d);
    case 'kuzhuu':
      return solveKuzhuu(d);
    case 'mirror':
    case 'opposite':
      return solveConfusion(d);
    case 'pin':
    case 'benford':
    case 'dilemma':
      return solveProfiling(d);
    case 'framing':
      return solveOptical(d);
    case 'timetable':
    case 'pattern':
      return solveTrail(d);
    case 'nonogram':
      return solveGrid(d);
    case 'safe':
    case 'informants':
    case 'crossing':
    case 'fuse':
    case 'sweep':
      return solveField(d);
    case 'tamilDate':
    case 'nazhigai':
      return solveAlmanac(d);
    case 'uyirmei':
      return solveUyirmei(d);
    default:
      return solveGuess(d);
  }
}

/** The numbers a calculation puzzle's rule takes in its carried slots (none for the variants that take none). */
const carriedByCalc = (d: CalcData): number[] => {
  if (d.variant === 'receipt') return d.items.slice(0, 2).map((i) => i.price ?? 0);
  if (d.variant === 'cooling') return [d.perHour, d.fast ?? 0];
  if (d.variant === 'triangulate') return [d.towers[0].x, d.towers[0].y];
  if (d.variant === 'zone') return [d.from.offset, d.to.offset];
  return [];
};

/** Do the carried numbers, if any, sit in the slots of the data they stand for? */
const carryHolds = (p: DecodePuzzle, slots: number[]): boolean => !p.carry || (p.carry.length === slots.length && p.carry.every((v, i) => v === slots[i]));

/**
 * Does every carried number matter? Reading any one of them wrongly (the next number along, wrapping within its
 * slot's range) must give a different answer, so a player who skips the link cannot land on the right answer.
 */
export function carryMatters(p: DecodePuzzle): boolean {
  const carry = p.carry ?? [];
  const slots = carrySlots(p.variant, p.level);
  const wrong = (i: number) => (carry[i] === slots[i][1] ? slots[i][0] : carry[i] + 1);
  return carry.every((_, i) => {
    const d = p.data;
    let other: DecodeData;
    if (d.variant === 'shift') other = { ...d, key: d.key.map((k, j) => (j === i ? wrong(i) : k)) };
    else if (d.variant === 'dial') other = { ...d, moves: d.moves.map((m, j) => (j === i ? { ...m, steps: wrong(i) } : m)) };
    else if (d.variant === 'date') other = { ...d, month: i === 0 ? wrong(0) : d.month, day: i === 1 ? wrong(1) : d.day };
    else if (d.variant === 'book') {
      const [page, line, word] = d.picks[0];
      other = { ...d, picks: [i === 0 ? [wrong(0), line, word] : [page, wrong(1), word], ...d.picks.slice(1)] };
    } else if (d.variant === 'check' && d.rule.kind === 'weighted') other = { ...d, rule: { ...d.rule, ...(i === 0 ? { weight: wrong(0) } : { mod: wrong(1) }) } };
    else if (d.variant === 'zone') other = i === 0 ? { ...d, from: { ...d.from, offset: wrong(0) } } : { ...d, to: { ...d.to, offset: wrong(1) } };
    else if (d.variant === 'receipt') other = { ...d, items: d.items.map((it, j) => (j === i ? { ...it, price: wrong(i) } : it)) };
    else if (d.variant === 'cooling') other = i === 0 ? { ...d, perHour: wrong(0) } : { ...d, fast: wrong(1) };
    else if (d.variant === 'triangulate') {
      // the other towers alone must not give the hideout away, and moving the first tower must break the fit
      if (solveDecode({ ...d, towers: d.towers.slice(1) }) === p.answer) return false;
      other = { ...d, towers: d.towers.map((t, j) => (j === 0 ? { ...t, [i === 0 ? 'x' : 'y']: wrong(i) } : t)) };
    } else if (d.variant === 'pin') other = { ...d, history: [[...d.history[0]].map((c, j) => (j === i ? String(wrong(i)) : c)).join(''), ...d.history.slice(1)] };
    else if (d.variant === 'twin') {
      const lead = (v: number[]) => v.map((x, j) => (j === i ? Number(String(wrong(i)) + String(x).slice(1)) : x));
      other = { ...d, a: lead(d.a), b: lead(d.b) };
    } else if (d.variant === 'smudge') other = { ...d, keys: d.keys.map((k) => (k === carry[i] ? wrong(i) : k)) };
    else if (d.variant === 'safe' || d.variant === 'crossing') other = fieldWithCarry(d, i, wrong(i));
    else if (d.variant === 'tamilDate' || d.variant === 'nazhigai') other = almanacWithCarry(d, i, wrong(i));
    else if (d.variant === 'uyirmei') other = uyirmeiWithCarry(d, i, wrong(i));
    else if (d.variant === 'daybook') other = daybookWithCarry(d, i, wrong(i));
    else if (d.variant === 'kuzhuu') other = kuzhuuWithCarry(d, i, wrong(i));
    else return false;
    return solveDecode(other) !== p.answer;
  });
}

/** Does this puzzle's stored answer follow from its data, and are its exhibits worded from that data? */
export function verifyDecode(p: DecodePuzzle): boolean {
  const solved = solveDecode(p.data);
  if (solved === '' || normalizeAnswer(solved) !== normalizeAnswer(p.answer)) return false;
  if (p.data.variant !== p.variant) return false;
  const text = p.exhibits.flatMap((e) => e.lines).join('\n');
  switch (p.data.variant) {
    case 'book':
      return p.data.picks.every(([a, b, c], i) => text.includes(i === 0 && p.carry ? `${carryToken(0)}-${carryToken(1)}-${c}` : `${a}-${b}-${c}`)) && carryHolds(p, [p.data.picks[0][0], p.data.picks[0][1]]);
    case 'keypad':
      return text.includes(p.data.digits) && p.data.names.every((n) => text.includes(n));
    case 'shift':
      return text.includes(p.data.cipher) && text.includes(p.data.key.map((k, i) => show(p.carry, i, k)).join('-')) && carryHolds(p, p.data.key.slice(0, 2));
    case 'date':
      return text.includes(p.carry ? `${carryToken(0)}/${carryToken(1)}` : `${p.data.month}/${p.data.day}`) && text.includes(String(p.data.days)) && carryHolds(p, [p.data.month, p.data.day]);
    case 'check':
      return p.data.serials.every((s) => text.includes(s)) && (!p.carry || (p.data.rule.kind === 'weighted' && text.includes(`${carryToken(0)} times`) && text.includes(carryToken(1)))) && carryHolds(p, p.data.rule.kind === 'weighted' ? [p.data.rule.weight ?? 3, p.data.rule.mod] : []);
    case 'dial':
      return p.data.moves.every((m, i) => text.includes(`${m.dir} ${show(p.carry, i, m.steps)}`)) && carryHolds(p, p.data.moves.slice(0, 2).map((m) => m.steps));
    case 'receipt':
    case 'zone':
    case 'cooling':
    case 'triangulate':
    case 'dice':
      return calcLines(p.data, p.carry).every((line) => text.includes(line)) && carryHolds(p, carriedByCalc(p.data));
    case 'twin':
      return memoryLines(p.data, p.carry).every((line) => text.includes(line)) && carryHolds(p, [Number(String(p.data.a[0])[0]), Number(String(p.data.a[1])[0])]);
    case 'kallan':
      return kallanLines(p.data).every((line) => text.includes(line));
    case 'thambalam':
      return thambalamLines(p.data).every((line) => text.includes(line));
    case 'kuzhuu':
      return kuzhuuLines(p.data, p.carry).every((line) => text.includes(line)) && carryHolds(p, kuzhuuCarried(p.data));
    case 'daybook':
      return daybookLines(p.data, p.carry).every((line) => text.includes(line)) && carryHolds(p, daybookCarried(p.data));
    case 'anchor':
    case 'offset':
      return memoryLines(p.data).every((line) => text.includes(line));
    case 'mirror':
    case 'opposite':
      return confusionLines(p.data).every((line) => text.includes(line));
    case 'pin':
      return profilingLines(p.data, p.carry).every((line) => text.includes(line)) && carryHolds(p, [Number(p.data.history[0][0]), Number(p.data.history[0][1])]);
    case 'benford':
    case 'dilemma':
      return profilingLines(p.data).every((line) => text.includes(line));
    case 'framing':
      return opticalLines(p.data).every((line) => text.includes(line));
    case 'timetable':
    case 'pattern':
      return trailLines(p.data).every((line) => text.includes(line));
    case 'tamilDate':
    case 'nazhigai':
      return almanacFits(p.data, p.carry, text) && carryHolds(p, almanacCarried(p.data));
    case 'uyirmei':
      return uyirmeiFits(p.data, p.carry, text) && carryHolds(p, uyirmeiCarried(p.data));
    case 'nonogram':
      return gridLines(p.data).every((line) => text.includes(line));
    case 'safe':
    case 'crossing':
      return fieldLines(p.data, p.carry).every((line) => text.includes(line)) && carryHolds(p, fieldCarried(p.data));
    case 'informants':
    case 'fuse':
    case 'sweep':
      return fieldLines(p.data).every((line) => text.includes(line));
    default: {
      const d = p.data;
      return guessLines(d, p.carry).every((line) => text.includes(line)) && (!p.carry || (d.variant === 'smudge' && p.carry.every((k) => d.keys.includes(k))));
    }
  }
}

/** The checks a player's typed answer is held to. */
export const isDecodeCorrect = (p: DecodePuzzle, typed: string) =>
  [p.answer, ...(p.also ?? []), ...(p.variant === 'book' ? [bookAnswerTa(p.answer)] : [])].some((a) => normalizeAnswer(typed) === normalizeAnswer(a));

const make = (variant: DecodeVariant, level: number, seed: number, data: DecodeData, exhibits: Exhibit[], question: string): DecodePuzzle => {
  const answer = solveDecode(data);
  const tamil = variant === 'uyirmei' || variant === 'kallan';
  const also = data.variant === 'kallan' ? { also: kallanAlso(data, answer) } : {};
  return { type: 'decode', variant, level, exhibits, question, data, answer, ...also, seed, size: tamil ? tamilLetters(answer)!.length : answer.length, statements: [], truth: [], liarCounts: [0] };
};

function genBook(level: number, seed: number, rng: Rng, carry?: number[], words?: string[]): DecodePuzzle {
  const pagesN = 3 + level * 2;
  const pages: string[][][] = [];
  for (let p = 0; p < pagesN; p++) {
    const lines: string[][] = [];
    for (let l = 0; l < 3 + level; l++) lines.push(Array.from({ length: 4 + level }, () => rng.pick(BOOK_WORDS)));
    pages.push(lines);
  }
  const k = level + 1;
  const seen = new Set<string>();
  const picks: [number, number, number][] = [];
  while (picks.length < k) {
    const first = picks.length === 0 && carry;
    const dp = rng.int(1, pagesN);
    const dl = rng.int(1, pages[dp - 1].length);
    const p = first ? carry[0] : dp;
    const l = first ? carry[1] : dl;
    const w = rng.int(1, pages[p - 1][l - 1].length);
    // the word the note points at comes from the story's own words when the lead has them
    const told = rng.pick(words ?? BOOK_WORDS);
    if (words) pages[p - 1][l - 1][w - 1] = told;
    const id = `${p}-${l}-${w}`;
    if (seen.has(id)) continue;
    seen.add(id);
    picks.push([p, l, w]);
  }
  const data: DecodeData = { variant: 'book', pages, picks };
  const bookLines = pages.flatMap((lines, pi) => lines.map((ws, li) => `p${pi + 1} l${li + 1}: ${ws.join(' ')}`));
  return make('book', level, seed, data, [
    { title: 'The cryptic note', lines: [picks.map((t, i) => (i === 0 && carry ? `${carryToken(0)}-${carryToken(1)}-${t[2]}` : t.join('-'))).join(', ')] },
    { title: 'The book on the desk (page, line: words)', lines: bookLines },
  ], 'Each triple is page-line-word. Look up each word and type them in order, separated by spaces.');
}

function genKeypad(level: number, seed: number, rng: Rng, _carry?: number[], words?: string[]): DecodePuzzle {
  const own = (words ?? []).filter((w) => w.length <= 8);
  const pool = own.length >= 8 ? own : words ? [...own, ...NAMES] : [...NAMES, ...SHORT.filter((w) => w.length <= 5)];
  const names: string[] = [];
  const digitsSeen = new Set<string>();
  const count = 4 + level;
  for (const n of rng.shuffle(pool.slice())) {
    const d = keypadDigits(n);
    if (digitsSeen.has(d)) continue;
    digitsSeen.add(d);
    names.push(n);
    if (names.length === count) break;
  }
  const target = names[rng.int(0, names.length - 1)];
  const digits = keypadDigits(target);
  const data: DecodeData = { variant: 'keypad', digits, names };
  return make('keypad', level, seed, data, [
    { title: 'Scrawled on a napkin', lines: [digits.length > 4 ? `${digits.slice(0, 4)}-${digits.slice(4)}` : digits, `(raw digits: ${digits})`] },
    { title: 'Names in the suspect\'s phone', lines: names },
    { title: 'Keypad', lines: ['2 ABC', '3 DEF', '4 GHI', '5 JKL', '6 MNO', '7 PQRS', '8 TUV', '9 WXYZ'] },
  ], 'Each digit is a key on an old phone. Which name on the list is the napkin spelling? Type it.');
}

function genShift(level: number, seed: number, rng: Rng, carry?: number[], words?: string[]): DecodePuzzle {
  const fit = (words ?? BOOK_WORDS).filter((w) => w.length >= 4 + level && w.length <= 5 + level * 2);
  const plain = rng.pick(fit.length ? fit : (words as string[])); // the generic list always has a fit, so a pool is the only way to get here
  const key = Array.from({ length: 2 + Math.min(level, 3) }, (_, i) => {
    // always draw, so the same seed gives the same puzzle whatever is carried in
    const drawn = rng.int(1, 9);
    return carry && i < 2 ? carry[i] : drawn;
  });
  const cipher = encodeShift(plain, key);
  const data: DecodeData = { variant: 'shift', cipher, key };
  return make('shift', level, seed, data, [
    { title: 'The scrambled message', lines: [cipher] },
    { title: "Badge number on the desk", lines: [key.map((k, i) => show(carry, i, k)).join('-')] },
    { title: 'Note in the margin', lines: ['Letter 1 moves back by the first number, letter 2 by the second, and so on. When the numbers run out, start again.'] },
  ], 'Undo the shifts and type the hidden word.');
}

function genDate(level: number, seed: number, rng: Rng, carry?: number[]): DecodePuzzle {
  // always draw, so the same seed gives the same puzzle whatever is carried in
  const drawnMonth = level >= 3 ? rng.pick([1, 2, 11, 12]) : rng.int(1, 12);
  const drawnDay = rng.int(1, MONTH_DAYS[drawnMonth - 1]);
  const month = carry ? carry[0] : drawnMonth;
  const day = carry ? carry[1] : drawnDay;
  const days = rng.int(5, 20 + level * 30);
  const direction: 1 | -1 = level >= 2 && rng.next() < 0.5 ? -1 : 1;
  const data: DecodeData = { variant: 'date', month, day, days, direction };
  return make('date', level, seed, data, [
    { title: 'Wall calendar', lines: [`${carry ? `${carryToken(0)}/${carryToken(1)}` : `${month}/${day}`} is circled in red. (Months have 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31 days; no leap year.)`] },
    { title: 'Sticky note on the safe', lines: [`Move ${direction === 1 ? 'forward' : 'back'} by the victim's age: ${days}. The PIN is the new month then the new day, two digits each.`] },
  ], 'Work out the new date and type the four-digit PIN.');
}

/** Carried numbers (two): from rank 3 up, how many times every 2nd digit counts and what the total is divided by. */
function genCheck(level: number, seed: number, rng: Rng, carry?: number[]): DecodePuzzle {
  const rule: CheckRule = carry ? { kind: 'weighted', weight: carry[0], mod: carry[1] } : level >= 3 ? { kind: 'weighted', mod: 10 } : { kind: 'sum', mod: 10 };
  const len = 4 + level;
  const count = 4 + Math.min(level, 2);
  const serials: string[] = [];
  const fake = rng.int(0, count - 1);
  while (serials.length < count) {
    const body = Array.from({ length: len }, () => rng.int(0, 9));
    const good = checkDigit(body, rule);
    const last = serials.length === fake ? (good + rng.int(1, 9)) % 10 : good;
    const s = body.join('') + last;
    serials.push(s);
  }
  const ruleText = carry
    ? `Add the digits before the last, counting the 2nd, 4th, ... digits ${carryToken(0)} times. Divide that total by ${carryToken(1)}: what is left over is the last digit.`
    : rule.kind === 'sum' ? 'The last digit is the sum of all the other digits, ignoring tens (only the ones digit counts).' : 'Add the digits before the last, counting the 2nd, 4th, ... digits three times. The ones digit of that total is the last digit.';
  const data: DecodeData = { variant: 'check', serials, rule };
  return make('check', level, seed, data, [
    { title: 'Serial numbers in the stack', lines: serials },
    { title: 'Sticky note on the desk', lines: [ruleText] },
  ], 'One serial breaks the rule: it was forged. Type it.');
}

function genDial(level: number, seed: number, rng: Rng, carry?: number[]): DecodePuzzle {
  const size = level >= 3 ? 60 : 40;
  const n = 2 + level;
  const moves = Array.from({ length: n }, (_, i) => ({ dir: (i % 2 === 0 ? 'R' : 'L') as 'R' | 'L', steps: i < 2 && carry ? carry[i] : 0 }));
  moves.forEach((m, i) => { const drawn = rng.int(5, size - 5); if (!(i < 2 && carry)) m.steps = drawn; });
  const data: DecodeData = { variant: 'dial', size, moves };
  return make('dial', level, seed, data, [
    { title: "Scribbled on the safe's lid", lines: ['Start at 0.', ...moves.map((m, i) => `${m.dir} ${show(carry, i, m.steps)}`)] },
    { title: 'The dial', lines: [`Numbers 0 to ${size - 1}, then back to 0. R turns up, L turns down. The code is where the dial stops after each turn, two digits each.`] },
  ], 'Work out where it stops each time and type the code.');
}

const fromGuess = (variant: DecodeVariant, gen: (level: number, rng: Rng, carry?: number[]) => { data: DecodeData; exhibits: Exhibit[]; question: string }) => (level: number, seed: number, rng: Rng, carry?: number[]): DecodePuzzle => {
  const g = gen(level, rng, carry);
  return make(variant, level, seed, g.data, g.exhibits, g.question);
};

/** The field-work puzzles take the lead's own people as well as carried numbers. */
const fromField = (variant: DecodeVariant, gen: (level: number, rng: Rng, carry?: number[], names?: string[]) => { data: DecodeData; exhibits: Exhibit[]; question: string }) => (level: number, seed: number, rng: Rng, carry?: number[], _words?: string[], names?: string[]): DecodePuzzle => {
  const g = gen(level, rng, carry, names);
  return make(variant, level, seed, g.data, g.exhibits, g.question);
};

const GEN: Record<DecodeVariant, (level: number, seed: number, rng: Rng, carry?: number[], words?: string[], names?: string[], o?: DecodeOptions) => DecodePuzzle> = {
  book: genBook, keypad: genKeypad, shift: genShift, date: genDate, check: genCheck, dial: genDial,
  bulls: fromGuess('bulls', genBulls), smudge: fromGuess('smudge', genSmudge), scale: fromGuess('scale', genScale),
  receipt: fromGuess('receipt', genReceipt), zone: fromGuess('zone', genZone), cooling: fromGuess('cooling', genCooling), triangulate: fromGuess('triangulate', genTriangulate), dice: fromGuess('dice', genDice),
  nonogram: fromGuess('nonogram', genNonogram),
  twin: fromGuess('twin', genTwin), anchor: fromGuess('anchor', genAnchor), offset: fromGuess('offset', genOffset),
  mirror: fromGuess('mirror', genMirror), opposite: fromGuess('opposite', genOpposite),
  pin: fromGuess('pin', genPin), benford: fromGuess('benford', genBenford), dilemma: fromGuess('dilemma', genDilemma),
  framing: fromGuess('framing', genFraming),
  timetable: fromGuess('timetable', genTimetable), pattern: fromGuess('pattern', genPattern),
  safe: fromField('safe', genSafe), informants: fromField('informants', (l, r, _c, n) => genInformants(l, r, n)), crossing: fromField('crossing', genCrossing),
  fuse: fromField('fuse', genFuse), sweep: fromField('sweep', genSweep),
  daybook: (level, seed, rng, carry, _words, _names, o) => {
    const g = genDaybook(level, rng, carry, o?.net);
    return make('daybook', level, seed, g.data, g.exhibits, g.question);
  },
  kallan: fromGuess('kallan', genKallan),
  thambalam: fromGuess('thambalam', genThambalam),
  kuzhuu: fromGuess('kuzhuu', genKuzhuu),
  tamilDate: fromGuess('tamilDate', genTamilDate), nazhigai: fromGuess('nazhigai', genNazhigai),
  uyirmei: (level, seed, rng, carry, words, _names, o) => {
    const g = genUyirmei(level, rng, carry, words, o?.answer);
    return make('uyirmei', level, seed, g.data, g.exhibits, g.question);
  },
};

export interface DecodeOptions {
  variant: DecodeVariant;
  /** 1 (Junior) to 4 (Chief). */
  level: number;
  seed: number;
  /** Numbers carried in from earlier leads, one per slot of `carrySlots`; the puzzle's rule uses them. */
  carry?: number[];
  /** The story's own words (capital letters, 3 to 12 each, at least 6; Tamil words of 3 to 12 letters for the உயிர்மெய் cipher): answers and words in the exhibits are drawn from these before the generic list. */
  words?: string[];
  /** The people of the story moment (display names): the informants and the gangway crew are drawn from these first. */
  names?: string[];
  /**
   * The story's own hidden word, when the case's fact names it (உயிர்மெய் cipher only): the answer is always this word,
   * while the key and the coded places are still drawn fresh. A Tamil word of 3 to 12 chart letters.
   */
  answer?: string;
  /** The day book only: which way the genuine copy's money goes in all, when the case's fact says ("out": it paid out more than it took in). */
  net?: 'in' | 'out';
}

/** Does this word pool suit a puzzle? Null when it does, else why not. The உயிர்மெய் cipher takes Tamil words. */
export function wordPoolProblem(words: string[], variant?: DecodeVariant): string | null {
  if (words.length < 6) return 'needs at least 6 words';
  if (variant === 'uyirmei') {
    const bad = words.map(tamilWordProblem).find((m) => m);
    if (bad) return bad;
  } else {
    const bad = words.find((w) => !/^[A-Z]{3,12}$/.test(w));
    if (bad) return `"${bad}" is not 3 to 12 capital letters`;
  }
  if (new Set(words).size !== words.length) return 'has a word twice';
  return null;
}

/** Builds one decode puzzle. The tests check `verifyDecode` on many seeds of every variant and level. */
export function generateDecode(o: DecodeOptions): DecodePuzzle {
  const level = Math.max(1, Math.min(4, Math.round(o.level)));
  const slots = carrySlots(o.variant, level);
  const carry = o.carry && o.carry.length ? o.carry : undefined;
  if (carry && (carry.length !== slots.length || carry.some((v, i) => v < slots[i][0] || v > slots[i][1]))) throw new Error(`${o.variant}: carry ${carry.join(',')} does not fit its slots`);
  const problem = o.words ? wordPoolProblem(o.words, o.variant) : null;
  if (problem) throw new Error(`word pool ${problem}`);
  if (o.answer !== undefined && o.variant !== 'uyirmei') throw new Error(`${o.variant} takes no fixed answer`);
  const answerProblem = o.answer !== undefined ? tamilWordProblem(o.answer) : null;
  if (answerProblem) throw new Error(`answer ${answerProblem}`);
  if (o.net !== undefined && o.variant !== 'daybook') throw new Error(`${o.variant} takes no "net"`);
  const p = GEN[o.variant](level, o.seed, makeRng(o.seed), carry, o.words, o.names, o);
  return carry ? { ...p, carry } : p;
}
