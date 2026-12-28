import { getLang } from './lang';
import { clockSteps, clockWords, endWords, hourAt, inHours, rangesWords, realClock, spanShort, spanWords, stepsUntilIn, timeLabel } from './clock';
import { evalClaim } from '../engine/claims';
import { randomClaim } from '../engine/generator';
import { enumerate } from '../engine/solver';
import { makeRng } from '../engine/rng';
import { fittingCodes, freshTrueCipherClaim, type CipherClaim, type CipherPuzzle } from '../engine/cipher';
import { isDecodeCorrect, normalizeAnswer } from '../engine/decode';
import { fittingPlacements, freshTrueStakeClaim, type StakeClaim, type StakeoutPuzzle } from '../engine/stakeout';
import { fittingNetworks, freshTrueNetClaim, type NetClaim, type NetworkPuzzle } from '../engine/network';
import { fittingOrders, freshTrueTimeClaim, type TimeClaim, type TimelinePuzzle } from '../engine/timeline';
import type { Claim, GeneratedPuzzle, Grid } from '../engine/types';
import type { AnyClaim, AnyPuzzle, CaseEvent, CaseFile, Ending, Lead, Preset, PuzzleBook, Text } from './caseTypes';
import { PRESET_RULES } from './presets';
import { carriedEvidence } from './rankStory';

export type Mark = 'unknown' | 'true' | 'lie';

export interface LeadProgress {
  started: boolean;
  solved: boolean;
  grid: Grid;
  /** pencil marks as bitmasks */
  notes: number[][];
  marks: Mark[];
  extraCost: number;
  /** extra statements bought from the informant (always true) */
  paidTips: { speaker: string; claim: AnyClaim }[];
  /** speakers removed by an event and not yet recovered */
  missingSpeakers: string[];
  revealed: [number, number][];
  /** Timeline leads: the time slot (1..N) the player put each moment at, 0 = not placed. Grid leads have none. */
  order?: number[];
  /** Timeline leads: moments shown in place by an ally or after a witness left. */
  shownMoments?: number[];
  /** Network leads: what the player decided about each pair of people (in `pairs` order): 0 undecided, 1 in contact, 2 never in contact. */
  links?: number[];
  /** Network leads: pairs shown as decided by an ally or after a witness left. */
  shownPairs?: number[];
  /** Cipher leads: the digit the player put at each position of the code, 0 = empty. */
  digits?: number[];
  /** Cipher leads: positions shown by an ally or after a witness left. */
  shownDigits?: number[];
  /** Stakeout leads: the column + 1 the player put the watcher at in each row of the map, 0 = none. */
  spots?: number[];
  /** Stakeout leads: rows whose watcher was shown by an ally or after a witness left. */
  shownSpots?: number[];
  /** Decode leads: what the player has typed as the answer. */
  typed?: string;
}

export interface GameState {
  version: 1;
  caseId: string;
  preset: Preset;
  hoursUsed: number;
  favors: number;
  flags: string[];
  firedEvents: string[];
  offersSeen: string[];
  leads: Record<string, LeadProgress>;
  log: string[];
  hintsUsed: number;
  accused?: string;
  endingId?: string;
  /** Every accusation made so far, and whether it held up. */
  accuseLog?: { person: string; ok: boolean }[];
  /** Set when the case is lost: the clock ran out, or nobody who could win it is left to accuse. */
  lost?: 'time' | 'limits';
  /** Story shots already played in the town. */
  shotsSeen?: string[];
  /** Town objects the player has looked at, by id. Only a record for the Notebook: nothing ever waits on it (rule E3). */
  found?: string[];
  /** Payoff changes in the town the player has already seen appear, by id. */
  payoffsSeen?: string[];
  /** Keepsakes the player has pocketed, and objects whose torn pieces they have put together. A record only: nothing waits on either. */
  keepsakes?: string[];
  pieced?: string[];
  /** Missed-clue nudges already shown. */
  cluesShown?: string[];
  /** Who the player is playing as (a PlayableCharacter id). Older saves have none: the detective. */
  character?: string;
  /** Opinions the player has heard, as "<speaker>:<about>". */
  heard?: string[];
  /** Findings of the rank below the player bought back from its case file, as lead ids. */
  recovered?: string[];
  /** The seed this game's puzzles were built from. Absent: the shipped puzzles. */
  seed?: number;
  /** The side lead(s) that pay out in this game, picked at random when the game starts. Absent: from an older save, all pay. */
  sideHelps?: string[];
  /** This game's own puzzles, kept in the save so a reload (or an update of the game) can't change them under the player's notes. */
  puzzles?: PuzzleBook;
}

export interface Game {
  cf: CaseFile;
  book: PuzzleBook;
  s: GameState;
}

/** A lead's progress before the player has touched it. */
export function freshLead(p: AnyPuzzle): LeadProgress {
  const common = { started: false, solved: false, marks: p.statements.map((): Mark => 'unknown'), extraCost: 0, paidTips: [], missingSpeakers: [], revealed: [] };
  if (p.type === 'timeline') {
    const order = p.solution.map(() => 0);
    for (const gv of p.givens) order[gv.m] = gv.slot;
    return { ...common, grid: [], notes: [], order, shownMoments: [] };
  }
  if (p.type === 'decode') return { ...common, grid: [], notes: [], typed: '' };
  if (p.type === 'cipher') {
    const digits = p.code.map(() => 0);
    for (const gv of p.givens) digits[gv.p] = gv.d;
    return { ...common, grid: [], notes: [], digits, shownDigits: [] };
  }
  if (p.type === 'stakeout') {
    const spots = p.cols.map(() => 0);
    for (const gv of p.givens) spots[gv.r] = gv.c + 1;
    return { ...common, grid: [], notes: [], spots, shownSpots: [] };
  }
  if (p.type === 'network') return { ...common, grid: [], notes: [], links: p.links.map(() => 0), shownPairs: [] };
  const lp: LeadProgress = { ...common, grid: p.solution.map((row) => row.map(() => 0)), notes: p.solution.map((row) => row.map(() => 0)) };
  for (const g of p.givens) lp.grid[g.cell[0]][g.cell[1]] = g.value;
  return lp;
}

/** `marks` are the quiet `mark:` flags the player earned in the ranks below; they start this game already set. */
export function newGame(cf: CaseFile, book: PuzzleBook, preset: Preset, character?: string, marks: string[] = []): Game {
  const rules = PRESET_RULES[preset];
  const leads: Record<string, LeadProgress> = {};
  for (const lead of cf.leads) leads[lead.id] = freshLead(book[`${lead.id}:${preset}`]);
  // One side lead of the rank pays out, picked at random for each game. The others are optional and pay nothing.
  const sides = cf.leads.filter((l) => l.side && !l.stageOf).map((l) => l.id);
  const sideHelps = sides.length ? [sides[Math.floor(Math.random() * sides.length)]] : [];
  return {
    cf,
    book,
    s: { version: 1, caseId: cf.id, preset, hoursUsed: 0, favors: rules.startFavors, flags: [...marks], firedEvents: [], offersSeen: [], leads, log: [], hintsUsed: 0, sideHelps, ...(character ? { character } : {}) },
  };
}

/**
 * A save made before a lead was added to the story has no progress for it. Give each such lead a fresh start, so the
 * board and the town never meet a lead the save does not know. Leads whose puzzle is missing from the book stay out
 * (nothing to play), and are not listed again. Returns the ids that were added.
 */
export function healSave(cf: CaseFile, book: PuzzleBook, s: GameState): string[] {
  const added: string[] = [];
  for (const lead of cf.leads) {
    const p = book[`${lead.id}:${s.preset}`];
    if (s.leads[lead.id] || !p) continue;
    s.leads[lead.id] = freshLead(p);
    added.push(lead.id);
  }
  return added;
}

export const puzzleOf = (g: Game, leadId: string): AnyPuzzle => g.book[`${leadId}:${g.s.preset}`];
/** A grid lead's puzzle (ledger or camera log). */
export const gridOf = (g: Game, leadId: string) => puzzleOf(g, leadId) as GeneratedPuzzle;
/** A timeline lead's puzzle. */
export const timelineOf = (g: Game, leadId: string) => puzzleOf(g, leadId) as TimelinePuzzle;
/** A network lead's puzzle. */
export const networkOf = (g: Game, leadId: string) => puzzleOf(g, leadId) as NetworkPuzzle;
/** A cipher lead's puzzle. */
export const cipherOf = (g: Game, leadId: string) => puzzleOf(g, leadId) as CipherPuzzle;
/** A stakeout lead's puzzle. */
export const stakeoutOf = (g: Game, leadId: string) => puzzleOf(g, leadId) as StakeoutPuzzle;
export const rules = (g: Game) => PRESET_RULES[g.s.preset];
export const clockOn = (g: Game) => rules(g).clock !== 'off';
export const totalHours = (g: Game) => clockSteps(g.cf.clock) + rules(g).extraHours;
export const hoursLeft = (g: Game) => Math.max(0, totalHours(g) - g.s.hoursUsed);

/** Where the clock is now: "Day 2 · 10 AM" on a time-of-day clock, "Day 2" on the old one. */
export const dayLabel = (g: Game): string => timeLabel(g.cf.clock, Math.min(g.s.hoursUsed, totalHours(g)));

/** Clock steps as story hours, in words ("8 hours") or short ("8 h"). */
export const hoursWords = (g: Game, steps: number): string => spanWords(g.cf.clock, steps);
export const hoursShort = (g: Game, steps: number): string => spanShort(g.cf.clock, steps);

/** The hour of the day now on a running time-of-day clock (18 is 6 PM on Day 1, 34 is 10 AM on Day 2), else undefined. */
export const clockHour = (g: Game): number | undefined =>
  clockOn(g) && realClock(g.cf.clock) ? hourAt(g.cf.clock, Math.min(g.s.hoursUsed, totalHours(g))) : undefined;

/** The hour of the day the case ends at (the sailing), on a time-of-day clock, else undefined. */
export const sailHour = (g: Game): number | undefined => (clockOn(g) && realClock(g.cf.clock) ? ((hourAt(g.cf.clock, totalHours(g)) % 24) + 24) % 24 : undefined);

/** When the case ends, on a time-of-day clock: "dusk on Day 3". Empty on the old clock. */
export const endLabel = (g: Game): string => (realClock(g.cf.clock) ? endWords(g.cf.clock, totalHours(g)) : '');

export function leadOpen(g: Game, leadId: string): boolean {
  const lead = g.cf.leads.find((l) => l.id === leadId)!;
  const has = (req: string) => g.s.flags.includes(req) || !!g.s.leads[req]?.solved;
  return lead.opensAfter.every((id) => g.s.leads[id].solved) && (lead.side?.opensOn ?? []).every(has);
}

/** The leads of the main chain: side leads never count toward progress, proof or endings, and neither do the steps of a chain. */
export const mainLeads = (cf: CaseFile) => cf.leads.filter((l) => !l.side && !l.stageOf);

/** The leads the board shows: the main chain, plus a side lead once it has opened (and for good once solved). A chain shows once, as the lead it ends in. */
export const shownLeads = (g: Game) => g.cf.leads.filter((l) => !l.stageOf && (!l.side || g.s.leads[l.id].solved || leadOpen(g, chainOf(g.cf, l.id)[0].id)));

/** The lead a puzzle belongs to: the lead itself, or the lead its chain ends in. */
export const headOf = (cf: CaseFile, id: string): Lead => {
  const lead = cf.leads.find((l) => l.id === id)!;
  return lead.stageOf ? cf.leads.find((l) => l.id === lead.stageOf)! : lead;
};

/** Every puzzle of a lead in the order they are played: its steps, then the lead's own puzzle. A lead without steps is one puzzle. */
export const chainOf = (cf: CaseFile, id: string): Lead[] => {
  const head = headOf(cf, id);
  return [...(head.stages ?? []).map((s) => cf.leads.find((l) => l.id === s)!), head];
};

/** A lead's name for the board, the notes and the proof list. */
export const leadTitle = (lead: Lead): Text => lead.heading ?? lead.title;
export const leadName = (cf: CaseFile, id: string): Text => leadTitle(cf.leads.find((l) => l.id === id)!);

/** The puzzle to work on now in a lead: its first puzzle that is not solved yet, or the lead's own (last) puzzle once the lead is solved. */
export const currentStep = (g: Game, id: string): Lead => {
  const chain = chainOf(g.cf, id);
  const head = chain[chain.length - 1];
  return g.s.leads[head.id].solved ? head : chain.find((l) => !g.s.leads[l.id].solved)!;
};

/**
 * A save made before a lead became a chain has no progress for its steps, and its puzzles are another story's: it cannot be
 * continued. (A save that only lacks a whole lead is healed instead, see `healSave`.)
 */
export const saveFits = (story: CaseFile, s: GameState): boolean => story.leads.every((l) => !l.stageOf || !!s.leads[l.id]);

/** Which step of its chain a puzzle is, counted from 1, and how many steps the chain has. */
export const stepOf = (cf: CaseFile, id: string) => {
  const chain = chainOf(cf, id);
  return { step: chain.findIndex((l) => l.id === id) + 1, of: chain.length };
};

/** A lead as the board and the town show it: a chain is locked until its first puzzle can open, and in progress once any of it is started. */
export function leadStatus(g: Game, id: string): 'solved' | 'locked' | 'started' | 'open' {
  const chain = chainOf(g.cf, id);
  const head = chain[chain.length - 1];
  if (g.s.leads[head.id].solved) return 'solved';
  if (!leadOpen(g, chain[0].id)) return 'locked';
  return chain.some((l) => g.s.leads[l.id].started) ? 'started' : 'open';
}

export function leadCost(g: Game, leadId: string): number {
  const lead = g.cf.leads.find((l) => l.id === leadId)!;
  const help = lead.discount && g.s.flags.includes(lead.discount.flag) ? lead.discount.hours : 0;
  // the first puzzle of a chain carries the whole lead's cost and the others cost nothing; a lead that costs time never costs less than an hour
  const least = lead.cost > 0 ? 1 : 0;
  return Math.max(least, lead.cost - help) + g.s.leads[leadId].extraCost;
}

/** What a puzzle's window says right now: open (or it has none), or shut with how many steps until it opens (null: not before the case ends). */
export type WindowState = { open: true } | { open: false; window: NonNullable<Lead['window']>; wait: number | null };

/**
 * Is this puzzle inside its window? A window only holds a puzzle that is not started yet, on a running time-of-day clock;
 * once a puzzle is begun it can always be picked up again.
 */
export function windowState(g: Game, leadId: string): WindowState {
  const w = g.cf.leads.find((l) => l.id === leadId)!.window;
  const hour = clockHour(g);
  if (!w || hour === undefined || g.s.leads[leadId].started || inHours(hour, w.hours)) return { open: true };
  const wait = stepsUntilIn(g.cf.clock, g.s.hoursUsed, w.hours, hoursLeft(g));
  return { open: false, window: w, wait };
}

/** A window as the board says it: "Open now, 6 PM to 10 AM" or "Opens at 10 PM (in 8 hours)". Empty when the puzzle has none or the clock is off. */
export function windowNote(g: Game, leadId: string): string {
  const w = g.cf.leads.find((l) => l.id === leadId)!.window;
  if (!w || clockHour(g) === undefined || (w.hidden && !g.s.flags.includes(`seen-window:${leadId}`))) return '';
  const st = windowState(g, leadId);
  const ta = getLang() === 'ta';
  if (st.open) return ta ? `இப்போது திறந்திருக்கிறது (${rangesWords(w.hours)})` : `Open now (${rangesWords(w.hours)})`;
  if (st.wait === null) return ta ? `கப்பல் புறப்படும் வரை மூடியிருக்கும் (${rangesWords(w.hours)})` : `Shut until the ship has sailed (${rangesWords(w.hours)})`;
  const at = clockWords(hourAt(g.cf.clock, g.s.hoursUsed + st.wait));
  return ta ? `${at} திறக்கும் (இன்னும் ${hoursWords(g, st.wait)})` : `Opens at ${at} (in ${hoursWords(g, st.wait)})`;
}

/** Wait out a shut window: the clock runs on until it opens. Returns the events that fire meanwhile. */
export function waitForWindow(g: Game, leadId: string): CaseEvent[] | 'cant' {
  const st = windowState(g, leadId);
  if (st.open || st.wait === null) return 'cant';
  return spendHours(g, st.wait);
}

export function caseOver(g: Game) {
  return !!g.s.endingId || !!g.s.lost;
}

/** Spend clock time; returns events that fired as a result. */
export function spendHours(g: Game, hours: number): CaseEvent[] {
  if (!clockOn(g)) return [];
  g.s.hoursUsed += hours;
  return fireEvents(g);
}

/**
 * Cells that must be shown once some witnesses are gone, so the lead still has exactly one answer.
 * Greedy: each added cell is the one that rules out the most grids that still fit.
 */
export function gapCells(g: Game, leadId: string): [number, number][] {
  const p = gridOf(g, leadId);
  const lp = g.s.leads[leadId];
  const said = p.statements.filter((s) => !lp.missingSpeakers.includes(s.speaker));
  const shown = [...p.givens.map((x) => x.cell), ...lp.revealed];
  const base = enumerate({ size: p.size, zones: p.zones, givens: p.givens }, 10_000);
  let fits = base.filter((grid) => {
    if (shown.some(([r, c]) => grid[r][c] !== p.solution[r][c])) return false;
    return p.liarCounts.includes(said.filter((s) => !evalClaim(s.claim, grid)).length);
  });
  const added: [number, number][] = [];
  while (fits.length > 1) {
    let best: [number, number] | null = null;
    let bestLeft = fits.length;
    for (let r = 0; r < p.size; r++)
      for (let c = 0; c < p.size; c++) {
        if (shown.some(([sr, sc]) => sr === r && sc === c) || added.some(([sr, sc]) => sr === r && sc === c)) continue;
        const left = fits.filter((grid) => grid[r][c] === p.solution[r][c]).length;
        if (left < bestLeft) {
          bestLeft = left;
          best = [r, c];
        }
      }
    const [r, c] = best!;
    fits = fits.filter((grid) => grid[r][c] === p.solution[r][c]);
    added.push([r, c]);
  }
  return added;
}

/** When a witness leaves, show the cells that keep the lead solvable (no hint is spent). */
function fillGapLeft(g: Game, leadId: string) {
  const lp = g.s.leads[leadId];
  if (puzzleOf(g, leadId).type === 'timeline') {
    const p = timelineOf(g, leadId);
    for (const m of gapMoments(g, leadId)) {
      lp.order![m] = p.solution[m];
      lp.shownMoments!.push(m);
    }
    return;
  }
  if (puzzleOf(g, leadId).type === 'cipher') {
    const p = cipherOf(g, leadId);
    for (const k of gapDigits(g, leadId)) {
      lp.digits![k] = p.code[k];
      lp.shownDigits!.push(k);
    }
    return;
  }
  if (puzzleOf(g, leadId).type === 'stakeout') {
    const p = stakeoutOf(g, leadId);
    for (const r of gapRows(g, leadId)) {
      lp.spots![r] = p.cols[r] + 1;
      lp.shownSpots!.push(r);
    }
    return;
  }
  if (puzzleOf(g, leadId).type === 'network') {
    const p = networkOf(g, leadId);
    for (const k of gapPairs(g, leadId)) {
      lp.links![k] = 2 - p.links[k]; // 1 in contact, 2 never in contact
      lp.shownPairs!.push(k);
    }
    return;
  }
  const p = gridOf(g, leadId);
  for (const [r, c] of gapCells(g, leadId)) {
    lp.grid[r][c] = p.solution[r][c];
    lp.revealed.push([r, c]);
  }
}

/** Cipher version of gapCells: positions to show so the statements left still give one code. */
export function gapDigits(g: Game, leadId: string): number[] {
  const p = cipherOf(g, leadId);
  const lp = g.s.leads[leadId];
  const said = p.statements.filter((s) => !lp.missingSpeakers.includes(s.speaker)).map((s) => s.claim);
  const shown = [...p.givens.map((x) => x.p), ...lp.shownDigits!];
  const pin = (ps: number[]) => ({ ...p, givens: ps.map((k) => ({ p: k, d: p.code[k] })) });
  let fits = fittingCodes(pin(shown), said);
  const added: number[] = [];
  while (fits.length > 1) {
    let best = -1;
    let bestLeft = fits.length;
    for (let k = 0; k < p.size; k++) {
      if (shown.includes(k) || added.includes(k)) continue;
      const left = fits.filter((c) => c[k] === p.code[k]).length;
      if (left < bestLeft) {
        bestLeft = left;
        best = k;
      }
    }
    fits = fits.filter((c) => c[best] === p.code[best]);
    added.push(best);
  }
  return added;
}

/** Stakeout version of gapCells: rows whose watcher to show so the statements left still give one layout. */
export function gapRows(g: Game, leadId: string): number[] {
  const p = stakeoutOf(g, leadId);
  const lp = g.s.leads[leadId];
  const said = p.statements.filter((s) => !lp.missingSpeakers.includes(s.speaker)).map((s) => s.claim);
  const shown = [...p.givens.map((x) => x.r), ...lp.shownSpots!];
  const pin = (rs: number[]) => ({ ...p, givens: rs.map((r) => ({ r, c: p.cols[r] })) });
  let fits = fittingPlacements(pin(shown), said);
  const added: number[] = [];
  while (fits.length > 1) {
    let best = -1;
    let bestLeft = fits.length;
    for (let r = 0; r < p.size; r++) {
      if (shown.includes(r) || added.includes(r)) continue;
      const left = fits.filter((o) => o[r] === p.cols[r]).length;
      if (left < bestLeft) {
        bestLeft = left;
        best = r;
      }
    }
    fits = fits.filter((o) => o[best] === p.cols[best]);
    added.push(best);
  }
  return added;
}

/** Network version of gapCells: pairs to show as decided so the statements left still give one network. */
export function gapPairs(g: Game, leadId: string): number[] {
  const p = networkOf(g, leadId);
  const lp = g.s.leads[leadId];
  const said = p.statements.filter((s) => !lp.missingSpeakers.includes(s.speaker)).map((s) => s.claim);
  const shown = lp.shownPairs!;
  let fits = fittingNetworks(p, said).filter((l) => shown.every((k) => l[k] === p.links[k]));
  const added: number[] = [];
  while (fits.length > 1) {
    let best = -1;
    let bestLeft = fits.length;
    for (let k = 0; k < p.links.length; k++) {
      if (shown.includes(k) || added.includes(k)) continue;
      const left = fits.filter((l) => l[k] === p.links[k]).length;
      if (left < bestLeft) {
        bestLeft = left;
        best = k;
      }
    }
    fits = fits.filter((l) => l[best] === p.links[best]);
    added.push(best);
  }
  return added;
}

/** Timeline version of gapCells: moments to show in place so the statements left still give one order. */
export function gapMoments(g: Game, leadId: string): number[] {
  const p = timelineOf(g, leadId);
  const lp = g.s.leads[leadId];
  const said = p.statements.filter((s) => !lp.missingSpeakers.includes(s.speaker)).map((s) => s.claim);
  const shown = [...p.givens.map((x) => x.m), ...lp.shownMoments!];
  const pin = (ms: number[]) => ({ ...p, givens: ms.map((m) => ({ m, slot: p.solution[m] })) });
  let fits = fittingOrders(pin(shown), said);
  const added: number[] = [];
  while (fits.length > 1) {
    let best = -1;
    let bestLeft = fits.length;
    for (let m = 0; m < p.size; m++) {
      if (shown.includes(m) || added.includes(m)) continue;
      const left = fits.filter((o) => o[m] === p.solution[m]).length;
      if (left < bestLeft) {
        bestLeft = left;
        best = m;
      }
    }
    fits = fits.filter((o) => o[best] === p.solution[best]);
    added.push(best);
  }
  return added;
}

export function fireEvents(g: Game): CaseEvent[] {
  const fired: CaseEvent[] = [];
  for (const ev of g.cf.events) {
    if (g.s.firedEvents.includes(ev.id)) continue;
    const at = ev.effect.type === 'endCase' ? totalHours(g) : ev.at;
    if (g.s.hoursUsed < at) continue;
    g.s.firedEvents.push(ev.id);
    if (ev.ifFlag && !g.s.flags.includes(ev.ifFlag)) continue;
    if (ev.unlessSolved && g.s.leads[ev.unlessSolved].solved) continue;
    const e = ev.effect;
    // once a lead is being worked, its evidence and witnesses are already in hand
    // (for a chain, "the lead" is its first puzzle: that is where the lead's cost is paid)
    const target = e.type === 'endCase' ? '' : chainOf(g.cf, e.lead)[0].id;
    if (e.type !== 'endCase' && chainOf(g.cf, e.lead).some((l) => g.s.leads[l.id].started)) continue;
    if (e.type === 'removeSpeaker') {
      g.s.leads[e.lead].missingSpeakers.push(e.speaker);
      fillGapLeft(g, e.lead);
    }
    if (e.type === 'addCost') g.s.leads[target].extraCost += e.hours;
    fired.push(ev);
  }
  return fired;
}

export function startLead(g: Game, leadId: string): CaseEvent[] | 'no-time' {
  const lp = g.s.leads[leadId];
  if (lp.started) return [];
  const cost = leadCost(g, leadId);
  if (clockOn(g) && hoursLeft(g) < cost) return 'no-time';
  lp.started = true;
  return spendHours(g, cost);
}

export function recoverSpeaker(g: Game, leadId: string, speaker: string): CaseEvent[] | 'cant' {
  const ev = g.cf.events.find((e) => e.effect.type === 'removeSpeaker' && e.effect.lead === leadId && e.effect.speaker === speaker);
  if (!ev || ev.effect.type !== 'removeSpeaker') return 'cant';
  const { hours, favors } = ev.effect.recover;
  if (g.s.favors < favors || (clockOn(g) && hoursLeft(g) < hours)) return 'cant';
  g.s.favors -= favors;
  g.s.leads[leadId].missingSpeakers = g.s.leads[leadId].missingSpeakers.filter((s) => s !== speaker);
  return spendHours(g, hours);
}

export function spendFavors(g: Game, n: number): boolean {
  if (g.s.favors < n) return false;
  g.s.favors -= n;
  return true;
}

export type CheckResult = 'solved' | 'grid-wrong' | 'grid-incomplete' | 'marks-wrong' | 'marks-incomplete';

export function checkLead(g: Game, leadId: string): CheckResult {
  const p = puzzleOf(g, leadId);
  const lp = g.s.leads[leadId];
  if (p.type === 'timeline') {
    if (lp.order!.some((v) => !v)) return 'grid-incomplete';
    if (lp.order!.some((v, m) => v !== p.solution[m])) return 'grid-wrong';
  } else if (p.type === 'decode') {
    if (!normalizeAnswer(lp.typed!)) return 'grid-incomplete';
    if (!isDecodeCorrect(p, lp.typed!)) return 'grid-wrong';
  } else if (p.type === 'cipher') {
    if (lp.digits!.some((v) => !v)) return 'grid-incomplete';
    if (lp.digits!.some((v, k) => v !== p.code[k])) return 'grid-wrong';
  } else if (p.type === 'stakeout') {
    if (lp.spots!.some((v) => !v)) return 'grid-incomplete';
    if (lp.spots!.some((v, r) => v - 1 !== p.cols[r])) return 'grid-wrong';
  } else if (p.type === 'network') {
    if (lp.links!.some((v) => !v)) return 'grid-incomplete';
    if (lp.links!.some((v, k) => (v === 1) !== (p.links[k] === 1))) return 'grid-wrong';
  } else {
    if (lp.grid.some((row) => row.some((v) => !v))) return 'grid-incomplete';
    if (lp.grid.some((row, r) => row.some((v, c) => v !== p.solution[r][c]))) return 'grid-wrong';
  }
  const visible = p.statements.map((s) => !lp.missingSpeakers.includes(s.speaker));
  if (lp.marks.some((m, i) => visible[i] && m === 'unknown')) return 'marks-incomplete';
  if (lp.marks.some((m, i) => visible[i] && (m === 'lie') !== !p.truth[i])) return 'marks-wrong';
  return 'solved';
}

export function solveLead(g: Game, leadId: string) {
  const p = puzzleOf(g, leadId);
  const lp = g.s.leads[leadId];
  lp.solved = true;
  const solved = g.cf.leads.find((l) => l.id === leadId)!;
  for (const f of solved.flagsOnSolve ?? []) addFlag(g, f);
  // A side lead pays only when it is the one picked for this game (saves from before this rule pay as they always did)
  if (solved.side && (!g.s.sideHelps || g.s.sideHelps.includes(leadId))) {
    g.s.favors += solved.side.reward.favors ?? 0;
    g.s.hoursUsed = Math.max(0, g.s.hoursUsed - (solved.side.reward.hours ?? 0));
  }
  const lies = p.truth.filter((t) => !t).length;
  if (lies) g.s.favors += 1; // exposing a liar earns a favor (rule book section 3)
  for (const [i, s] of p.statements.entries()) {
    const who = g.cf.cast.find((c) => c.id === s.speaker);
    if (!p.truth[i] && who?.reliability === 'double-agent') addFlag(g, `${who.id}-exposed`);
  }
}

export function addFlag(g: Game, f: string) {
  if (!g.s.flags.includes(f)) g.s.flags.push(f);
}

export type Trust = 'unknown' | 'suspicious' | 'caught' | 'mistaken' | 'verified' | 'refuses';

/** Trust meter (rule book section 3), from solved leads plus the player's current marks. */
export function trustOf(g: Game, personId: string): Trust {
  if (refusing(g, personId)) return 'refuses';
  let saidSomething = false;
  let caught = false;
  let mistaken = false;
  let suspicious = false;
  const person = g.cf.cast.find((c) => c.id === personId);
  for (const lead of g.cf.leads) {
    const p = puzzleOf(g, lead.id);
    const lp = g.s.leads[lead.id];
    p.statements.forEach((s, i) => {
      if (s.speaker !== personId) return;
      if (lp.solved) {
        saidSomething = true;
        if (!p.truth[i]) person?.reliability === 'mistaken' ? (mistaken = true) : (caught = true);
      } else if (lp.started && lp.marks[i] === 'lie') suspicious = true;
    });
  }
  if (caught) return 'caught';
  if (mistaken) return 'mistaken';
  if (suspicious) return 'suspicious';
  return saidSomething ? 'verified' : 'unknown';
}

/** The informant sells one extra (true) statement for the current puzzle. */
export function buyTip(g: Game, leadId: string, informant: string): AnyClaim | 'cant' {
  const any = puzzleOf(g, leadId);
  const lp = g.s.leads[leadId];
  if (g.s.flags.includes(`${informant}-exposed`)) return 'cant';
  if (g.s.favors < 1 || (clockOn(g) && hoursLeft(g) < 1)) return 'cant';
  const rng = makeRng(g.s.hoursUsed * 131 + lp.paidTips.length * 977 + any.seed);
  if (any.type === 'timeline') {
    const have = [...any.statements.map((s) => s.claim), ...(lp.paidTips.map((x) => x.claim) as TimeClaim[])];
    const tc = freshTrueTimeClaim(any, have, rng);
    /* v8 ignore next -- a 4-moment timeline still has fresh true claims left */
    if (!tc) return 'cant';
    g.s.favors -= 1;
    spendHours(g, 1);
    lp.paidTips.push({ speaker: informant, claim: tc });
    return tc;
  }
  if (any.type === 'cipher') {
    const have = [...any.statements.map((s) => s.claim), ...(lp.paidTips.map((x) => x.claim) as CipherClaim[])];
    const cc = freshTrueCipherClaim(any, have, rng);
    /* v8 ignore next -- a 4-digit code still has fresh true claims left */
    if (!cc) return 'cant';
    g.s.favors -= 1;
    spendHours(g, 1);
    lp.paidTips.push({ speaker: informant, claim: cc });
    return cc;
  }
  if (any.type === 'stakeout') {
    const have = [...any.statements.map((s) => s.claim), ...(lp.paidTips.map((x) => x.claim) as StakeClaim[])];
    const sc = freshTrueStakeClaim(any, have, rng);
    /* v8 ignore next -- a 5x5 map still has fresh true claims left */
    if (!sc) return 'cant';
    g.s.favors -= 1;
    spendHours(g, 1);
    lp.paidTips.push({ speaker: informant, claim: sc });
    return sc;
  }
  if (any.type === 'network') {
    const have = [...any.statements.map((s) => s.claim), ...(lp.paidTips.map((x) => x.claim) as NetClaim[])];
    const nc = freshTrueNetClaim(any, have, rng);
    /* v8 ignore next -- a 4-person network still has fresh true claims left */
    if (!nc) return 'cant';
    g.s.favors -= 1;
    spendHours(g, 1);
    lp.paidTips.push({ speaker: informant, claim: nc });
    return nc;
  }
  /* v8 ignore next -- the Evidence panel has no informant for a decode lead */
  if (any.type === 'decode') return 'cant';
  const p = any;
  const known = new Set(p.statements.map((s) => JSON.stringify(s.claim)));
  // draws a few hundred random claims and keeps the first true one the player doesn't already have
  const draws = Array.from({ length: 500 }, () => randomClaim(p.solution, p.type, rng));
  const c = draws.find((d) => evalClaim(d, p.solution) && !known.has(JSON.stringify(d)));
  /* v8 ignore next -- 500 random draws always find a fresh true claim on real puzzles */
  if (!c) return 'cant';
  g.s.favors -= 1;
  spendHours(g, 1);
  lp.paidTips.push({ speaker: informant, claim: c });
  return c;
}

// ---------- accusations (rule book section 3) ----------

export const timeUp = (g: Game) => clockOn(g) && hoursLeft(g) <= 0;
/** Someone who was accused without proof stops helping the player. */
export const refusing = (g: Game, personId: string) => g.s.flags.includes(`refuses:${personId}`);
/** Failed accusations so far, against anyone: the tries are shared across the whole game. */
export const failedTries = (g: Game) => (g.s.accuseLog ?? []).filter((t) => !t.ok).length;
export const accusedPeople = (g: Game) => [...new Set((g.s.accuseLog ?? []).map((t) => t.person))];
/** Tries left for the whole game, shared by everyone the player accuses. */
export const triesLeft = (g: Game) => Math.max(0, rules(g).accuse.tries - failedTries(g));

/** Whether this person can be accused now, and if not, why not. */
export function accuseStatus(g: Game, _personId: string): 'ok' | 'locked' {
  return triesLeft(g) === 0 ? 'locked' : 'ok';
}
export const canAccuse = (g: Game, personId: string) => accuseStatus(g, personId) === 'ok';

/** True while someone who can be convicted is still open to accusation. */
export const canStillWin = (g: Game) => Object.keys(g.cf.proof ?? {}).some((p) => canAccuse(g, p));

/** The proven facts the player can lean on in an accusation: one per solved lead. */
export const evidenceLeads = (g: Game) => g.cf.leads.filter((l) => !l.stageOf && g.s.leads[l.id].solved);

/** Proof holds when it covers everything this person needs and every fact chosen points at them. */
export function proofHolds(g: Game, personId: string, evidence: string[]): boolean {
  const needs = g.cf.proof?.[personId]?.needs;
  if (!needs) return false;
  const chosen = new Set(evidence);
  if (!needs.every((id) => chosen.has(id))) return false;
  return evidence.every((id) => {
    if (id.startsWith('carried:')) {
      const c = carriedEvidence(g.cf, g.s.preset);
      return c?.id === id && !!c.pointsTo?.includes(personId);
    }
    const lead = g.cf.leads.find((l) => l.id === id);
    return !!lead && g.s.leads[id].solved && !!lead.pointsTo?.includes(personId);
  });
}

/** Why a proof fails: facts that don't count against this person, and whether something they need is missing. */
export function proofProblems(g: Game, personId: string, evidence: string[]): { wrong: string[]; incomplete: boolean } {
  const needs = g.cf.proof?.[personId]?.needs ?? [];
  const chosen = new Set(evidence);
  const wrong = evidence.filter((id) => {
    const lead = g.cf.leads.find((l) => l.id === id);
    return !(lead && g.s.leads[id].solved && lead.pointsTo?.includes(personId));
  });
  return { wrong, incomplete: !needs.length || !needs.every((id) => chosen.has(id)) };
}

export type AccuseResult =
  | { kind: 'blocked'; why: 'locked' }
  | { kind: 'accepted'; ending: Ending }
  | { kind: 'rejected'; triesLeft: number; locked: boolean; refuses: boolean; lost?: 'time' | 'limits' };

/**
 * An accusation with the facts the player leans on. It only holds when the proof is valid; otherwise it costs a try.
 * An innocent person who is accused stops helping: leads where they speak cost one more hour.
 */
export function submitAccusation(g: Game, personId: string, evidence: string[]): AccuseResult {
  const status = accuseStatus(g, personId);
  if (status !== 'ok') return { kind: 'blocked', why: status };
  g.s.accuseLog ??= [];
  if (proofHolds(g, personId, evidence)) {
    g.s.accuseLog.push({ person: personId, ok: true });
    return { kind: 'accepted', ending: accuse(g, personId) };
  }
  g.s.accuseLog.push({ person: personId, ok: false });
  const innocent = !g.cf.proof?.[personId];
  if (innocent) {
    addFlag(g, `refuses:${personId}`);
    if (clockOn(g)) {
      for (const lead of g.cf.leads) {
        const lp = g.s.leads[lead.id];
        if (!lp.started && puzzleOf(g, lead.id).statements.some((s) => s.speaker === personId)) lp.extraCost += 1;
      }
    }
  }
  const lost = timeUp(g) ? 'time' : !canStillWin(g) ? 'limits' : undefined;
  if (lost) g.s.lost = lost;
  return { kind: 'rejected', triesLeft: triesLeft(g), locked: triesLeft(g) === 0, refuses: innocent, lost };
}

export function accuse(g: Game, personId: string): Ending {
  g.s.accused = personId;
  const has = (req: string) => g.s.flags.includes(req) || g.s.leads[req]?.solved;
  const ending =
    g.cf.endings.find((e) => e.accuse.includes(personId) && (e.requires ?? []).every(has)) ??
    g.cf.endings.find((e) => e.accuse.includes(personId) && !e.requires) ??
    g.cf.endings[g.cf.endings.length - 1];
  g.s.endingId = ending.id;
  return ending;
}

export function stars(g: Game): number {
  if (g.s.endingId !== g.cf.endings[0].id) return g.s.endingId === g.cf.endings[1]?.id ? 1 : 0;
  return g.s.hintsUsed === 0 ? 3 : g.s.hintsUsed <= 3 ? 2 : 1;
}
