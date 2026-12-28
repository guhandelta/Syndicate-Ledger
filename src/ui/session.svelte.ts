import { nextStep } from '../engine/logic';
import { cipherStep, wrongDigit } from '../engine/cipher';
import { isDecodeCorrect, normalizeAnswer, type DecodePuzzle } from '../engine/decode';
import { stakeoutStep, wrongSpot } from '../engine/stakeout';
import { networkStep, pairs, wrongPair } from '../engine/network';
import { timelineStep, wrongMoment } from '../engine/timeline';
import type { Cell } from '../engine/types';
import { clockWords, hourAt, rangesWords } from '../game/clock';
import type { AnyClaim, CaseEvent, CaseFile, CastMember, Lead, MissedClue, Preset, PuzzleBook, Text, Voice } from '../game/caseTypes';
import { recoverClue, recoverFile } from '../game/caseFiles';
import { sound } from './audio.svelte';
import { newlyCompleted } from './cues';
import { markCluesShown, markMistakes, pendingClues } from '../game/missedClues';
import {
  accuseStatus, accusedPeople, addFlag, buyTip, checkLead, clockOn, hoursShort, hoursWords, currentStep, evidenceLeads, leadName, leadTitle, saveFits, stepOf, healSave, leadOpen, cipherOf, stakeoutOf, gridOf, networkOf, newGame, puzzleOf, recoverSpeaker, rules, solveLead, spendFavors, spendHours, startLead, waitForWindow, windowState,
  timelineOf,
  submitAccusation,
  proofProblems,
  type Game, type GameState,
} from '../game/state';
import { ui, uiList } from './i18n';
import { getLang } from '../game/lang';
import { leadCode, wordTa } from '../game/tamil';
import { carriedMarks, caseForRank, langLocked, nextRank, parseProgress, progressKey, rankUnlocked, recordMarks, recordPart, type CaseProgress } from '../game/rankStory';
import { PROGRESS_PREFIX } from '../sync/merge';
import { describeStatement, gridLabels, networkPeople, stakeoutLabels, t, timelineLabels, type Tone } from '../game/text';
import { wordExhibits, wordStatement, type Answers } from '../game/links';
import { buildInWorker, FRESH_RANKS, type WorkerLike } from '../game/rankClient';
import RankWorker from '../game/rankWorker?worker&inline';
import { homeName, homeOf, townForRank, type Pose } from '../town/townLogic';
import { timetableOf } from '../town/timetable';
import type { ClueObject, KeepsakeObject, Town } from '../town/townTypes';
import { idleHint, IDLE_MS, type IdleHint } from './idleHint';
import { findWrong, zoneCombos } from './puzzleHelpers';

export type Screen = 'title' | 'intro' | 'board' | 'town' | 'puzzle' | 'accuse' | 'verdict' | 'lost';
/** The two places leads are opened from: the evidence board and the walkable town. */
export type Hub = 'board' | 'town';

export interface ModalAction {
  label: string;
  primary?: boolean;
  run: () => void;
}

export interface Modal {
  title: string;
  paragraphs: string[];
  /** Shown in a larger font, for the fact a solved lead gives. */
  fact?: string;
  note?: string;
  /** Shows the text as this person's dialogue, in a bubble beside their face (offers). */
  speaker?: CastMember;
  /** Shows the text as the detective's own thought bubble (no speaker). */
  thought?: boolean;
  /** How the speaker says it; defaults to how they usually talk. */
  voice?: Voice;
  /** Use the Junior portraits. */
  friendly?: boolean;
  /** A red rubber stamp that lands on the card (a lead closing). */
  stamp?: string;
  /** People whose lies the player just exposed, shown with their caught-lying face. */
  exposed?: CastMember[];
  /** Escape closes it. */
  dismissible: boolean;
  actions: ModalAction[];
}

export interface PuzzleUi {
  sel: Cell | null;
  pencil: boolean;
  undo: string[];
  redo: string[];
  hint: { cell: Cell; text: string } | null;
  flashWrong: boolean;
  zoneInfo: { text: string; combos: number[][] } | null;
  pickStatementFor: 'undercover' | null;
  message: string | null;
  /** Timeline leads: the moment the player picked (for allies that look at one moment). */
  moment: number | null;
  /** Network leads: the pair of people (index in `pairs`) the player picked, for allies. */
  pair: number | null;
  /** Cipher leads: the position of the code the player picked. */
  pos: number | null;
}

/** A worker that builds a rank's puzzles, or none where workers don't exist. */
const makeWorker = (): WorkerLike | null => (typeof Worker === 'undefined' ? null : (new RankWorker() as unknown as WorkerLike));

/**
 * The seed for a new game: a fresh one each time. The address can pin it for testing: `?seed=0` plays the shipped puzzles,
 * `?seed=N` replays one build.
 */
function pickSeed(): number {
  const q = new URLSearchParams(location.search).get('seed');
  if (q !== null && /^\d+$/.test(q)) return Number(q);
  return 1 + Math.floor(Math.random() * 2_000_000_000);
}

export const SAVE_KEY = 'syndicate-ledger:save:v1';

const freshPui = (): PuzzleUi => ({
  sel: null, pencil: false, undo: [], redo: [], hint: null, flashWrong: false, zoneInfo: null, pickStatementFor: null, message: null, moment: null, pair: null, pos: null,
});

/** Reads a saved game. v1 saves (version 1) load as they are. */
export function loadSave(cf: CaseFile): GameState | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as GameState;
    if (s.version !== 1 || s.caseId !== cf.id) return null;
    return s;
  } catch {
    return null;
  }
}

/** Reads which rank stories of a case are solved. */
export function loadProgress(cf: CaseFile): CaseProgress {
  try {
    return parseProgress(cf, localStorage.getItem(progressKey(cf.id)));
  } catch {
    return parseProgress(cf, null);
  }
}

/** The `mark:carry:` flags that side tasks in other cases earned, for this case to start with. */
export function loadCarried(cf: CaseFile): string[] {
  try {
    const raws: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith(PROGRESS_PREFIX)) raws.push(localStorage.getItem(k) ?? '');
    }
    return carriedMarks(cf.id, raws);
  } catch {
    return [];
  }
}

/**
 * All UI state for one case. Game rules stay in src/game/state.ts: this class only calls them
 * on the reactive game state and keeps track of screens, dialogs and the puzzle cursor.
 */
export class Session {
  /** The case file as written. Play uses `cf`, the rank's own story over it. */
  readonly base: CaseFile;
  /** The puzzles shipped with the case (seed 0): the fallback whenever fresh ones can't be built. */
  readonly shipped: PuzzleBook;
  /** The puzzles in play: the shipped ones, with this game's own rank over them. */
  book: PuzzleBook;
  /** Fresh puzzles are being built for a new game. */
  building = $state(false);
  /** The walkable place for this case, if it has one. */
  private readonly baseTown: Town | null;
  private townCache = new Map<Preset, Town>();
  /** Where the player was standing in the town, so they return to the same spot. */
  townPose: Pose | null = null;

  s = $state<GameState | null>(null);
  screen = $state<Screen>('title');
  leadId = $state<string | null>(null);
  modals = $state<Modal[]>([]);
  pui = $state<PuzzleUi>(freshPui());
  titlePreset = $state<Preset>('junior');
  /** Who the player will play as in a new case. */
  titleCharacter = $state('detective');
  /** Where closing a lead or backing out returns to. */
  hub = $state<Hub>('board');
  /** Who the player is about to accuse, and the proven facts they have picked to back it. */
  accuseTarget = $state<CastMember | null>(null);
  evidence = $state<string[]>([]);
  helpOpen = $state(false);
  /** The evidence panel: every solved lead's answer, to look back at while reading a linked clue. */
  evidenceOpen = $state(false);
  helpTab = $state<'play' | 'rank' | 'case' | 'controls'>('play');
  /** The corner tip shown after the player has been still for a while (src/ui/idleHint.ts). */
  idleTip = $state<IdleHint | null>(null);
  /** The tip was asked for (What now? button), so it also lists what the player can do here. */
  tipAsked = $state(false);
  lastActive = Date.now();
  /** Which rank stories of this case are solved, kept across games (src/game/rankStory.ts). */
  progress = $state<CaseProgress>({ caseId: '', parts: {} });

  constructor(cf: CaseFile, book: PuzzleBook, town: Town | null = null) {
    this.base = cf;
    this.shipped = book;
    this.book = { ...book };
    this.baseTown = town;
    this.s = loadSave(cf);
    // a save from before a lead became a chain of puzzles has no progress for its steps: it cannot be continued
    if (this.s && !saveFits(caseForRank(cf, this.s.preset), this.s)) this.s = null;
    // a saved game plays the puzzles it was built with
    if (this.s?.puzzles) Object.assign(this.book, this.s.puzzles);
    // a save made before a lead was added to the story starts that lead fresh, so the board never meets one it does not know
    if (this.s) healSave(caseForRank(cf, this.s.preset), this.book, this.s);
    this.progress = loadProgress(cf);
    this.titlePreset = this.s ? this.s.preset : nextRank(cf, this.progress);
    this.titleCharacter = this.s?.character ?? cf.characters?.find((c) => c.ready)?.id ?? 'detective';
  }

  /** The town as the current rank plays it (its own lead doors). */
  get town(): Town | null {
    if (!this.baseTown) return null;
    const preset = this.s?.preset ?? this.titlePreset;
    let t = this.townCache.get(preset);
    if (!t) this.townCache.set(preset, (t = townForRank(this.baseTown, this.cf.leads, preset, this.cf.events.map((e) => e.id))));
    return t;
  }

  /** Ranks open in order: is this one open yet? */
  unlocked = (preset: Preset) => rankUnlocked(this.base, this.progress, preset);
  /** Whether the language is fixed for now: past Junior and until the case is closed. */
  get langLocked(): boolean {
    return langLocked(this.base, this.progress);
  }

  /** The case as the current rank plays it: the running game's rank, or the one picked on the title screen. */
  get cf(): CaseFile {
    return caseForRank(this.base, this.s?.preset ?? this.titlePreset);
  }

  get game(): Game | null {
    return this.s ? { cf: this.cf, book: this.book, s: this.s } : null;
  }

  /** The game, for screens that only render once a case has started. */
  get g(): Game {
    return this.game!;
  }

  get tone(): Tone {
    return this.game ? (rules(this.game).tone as Tone) : 'crime';
  }

  T = (x: Text) => t(x, this.tone);
  person = (id: string) => this.cf.cast.find((c) => c.id === id)!;

  save() {
    try {
      // a lost case leaves no save behind; the notes are kept for the next game
      if (this.s?.lost) localStorage.removeItem(SAVE_KEY);
      else if (this.s) localStorage.setItem(SAVE_KEY, JSON.stringify($state.snapshot(this.s)));
    } catch {
      /* storage unavailable: play continues without saving */
    }
  }

  /** Where a puzzle comes from in the town (rule E1), for the line above it. Nothing is lost by not going there (E3). */
  homeLabel(lead: Lead): string | undefined {
    const home = this.town && homeOf(this.cf.leads, lead);
    const name = home ? homeName(this.town!, home) : undefined;
    // the town names its things in English; the case's word list gives their Tamil names
    return name && getLang() === 'ta' ? wordTa(this.cf, name) : name;
  }

  /** Remembers that a town story shot has played, so it never plays twice. */
  seeShot(id: string) {
    if (!this.s) return;
    this.s.shotsSeen = [...(this.s.shotsSeen ?? []), id];
    this.save();
  }

  /** Remembers that these payoff changes have appeared in the town, so they pop in only once. */
  seePayoffs(ids: string[]) {
    if (!this.s || !ids.length) return;
    this.s.payoffsSeen = [...new Set([...(this.s.payoffsSeen ?? []), ...ids])];
    this.save();
  }

  /** Puts a keepsake in the satchel. A quiet reward: nothing waits on it (rules E3 and E6). */
  pocket(k: KeepsakeObject) {
    if (!this.s || this.s.keepsakes?.includes(k.id)) return;
    this.s.keepsakes = [...(this.s.keepsakes ?? []), k.id];
    this.save();
    this.note(ui('msg.pocketed', { name: k.name, line: this.T(k.line) }));
  }

  /** The torn pieces of an object have been put in order: what they read goes into the Notebook once. */
  joinPieces(o: ClueObject) {
    if (!this.s || !o.joined || this.s.pieced?.includes(o.id)) return;
    this.s.pieced = [...(this.s.pieced ?? []), o.id];
    this.save();
    this.note(ui('msg.pieced', { name: o.name, text: this.T(o.joined) }));
  }

  /** A line for the Notebook. It is a courtesy, so a failure here only means a missing note. */
  private note(line: string) {
    try {
      window.dispatchEvent(new CustomEvent('notepad-add', { detail: line }));
    } catch {
      /* the note is a courtesy */
    }
  }

  /**
   * The player has looked at a town object: its note goes into the Notebook the first time, and never again.
   * Nothing in the game waits on this (rule E3), so a failure here only means a missing note.
   */
  findObject(o: ClueObject) {
    if (!this.s || this.s.found?.includes(o.id)) return;
    this.s.found = [...(this.s.found ?? []), o.id];
    this.save();
    this.note(`${o.name}: ${this.T(o.note)}`);
  }

  // ---------- help and idle tips ----------

  openHelp = (tab?: Session['helpTab']) => {
    if (tab) this.helpTab = tab;
    this.idleTip = null;
    this.tipAsked = false;
    this.helpOpen = true;
  };

  /** Any key, click or tap: the player is active, so the idle countdown starts again. */
  poke() {
    this.lastActive = Date.now();
  }

  dismissIdle() {
    this.idleTip = null;
    this.tipAsked = false;
    this.poke();
  }

  /** The What now? button: shows the tip for this screen straight away, or hides it if it is showing. */
  askForTip = () => {
    if (this.idleTip) return this.dismissIdle();
    this.helpOpen = false;
    this.tipAsked = true;
    this.idleTip = this.tipNow();
    this.poke();
  };

  private tipNow(): IdleHint {
    return idleHint({
      game: this.game, screen: this.screen, leadId: this.leadId, town: this.town, dialog: this.modals.length > 0, tone: this.tone,
    });
  }

  /** Called on a timer: shows a tip for the current screen once the player has been still for IDLE_MS. */
  checkIdle(now = Date.now()) {
    if (this.idleTip || this.helpOpen || now - this.lastActive < IDLE_MS) return;
    this.tipAsked = false;
    this.idleTip = this.tipNow();
  }

  // ---------- navigation ----------

  route(): string {
    if (this.screen === 'puzzle' && this.leadId) return `#/lead/${this.leadId}`;
    return this.screen === 'title' ? '#/' : `#/${this.screen}`;
  }

  /** Applies a URL hash (back button, reload), falling back to a screen the game allows. */
  applyRoute(hash: string) {
    const [, name, arg] = hash.replace(/^#/, '').split('/');
    const g = this.game;
    this.modals = [];
    if (!g || !name) return this.show('title');
    if (g.s.lost) return this.show('lost');
    if (g.s.endingId) return this.show(name === 'verdict' ? 'verdict' : 'title');
    if (name === 'lead' && arg && g.s.leads[arg]?.started) return this.openLead(arg);
    if (name === 'town' && this.town) return this.show('town');
    if (name === 'intro' || name === 'board' || name === 'accuse') return this.show(name);
    this.show('board');
  }

  show(screen: Exclude<Screen, 'puzzle'>) {
    this.screen = screen;
    this.idleTip = null;
    this.leadId = null;
    if (screen === 'board' || screen === 'town') this.hub = screen;
  }

  private openLead(id: string) {
    this.leadId = id;
    this.idleTip = null;
    this.screen = 'puzzle';
    this.pui = freshPui();
  }

  goBoard = () => {
    this.modals = [];
    this.show(this.s?.endingId ? 'verdict' : this.hub);
  };

  goAccuse = () => {
    this.modals = [];
    this.show('accuse');
  };

  goTitle = () => {
    this.modals = [];
    this.show('title');
  };

  closeModal = () => {
    this.modals.shift();
  };

  private info(title: string, paragraphs: string[], label = ui('msg.continue')) {
    this.modals.push({ title, paragraphs, dismissible: true, actions: [{ label, primary: true, run: this.closeModal }] });
  }

  private eventModals(evs: CaseEvent[] | 'no-time' | 'cant') {
    if (!Array.isArray(evs)) return;
    for (const ev of evs) {
      if (ev.effect.type === 'endCase')
        this.modals.push({ title: ui('msg.timeUp'), paragraphs: [this.T(ev.message)], dismissible: false, actions: [{ label: ui('msg.accuseNow'), primary: true, run: this.goAccuse }] });
      else {
        this.info(ui('msg.news'), [this.T(ev.message)], ui('msg.gotIt'));
        this.clueModals(pendingClues(this.g, { kind: 'event', event: ev.id }));
      }
    }
  }

  /** Nudges for clues the player missed. Each one shows once, except accusation nudges. */
  private clueModals(clues: MissedClue[]) {
    if (!clues.length) return;
    markCluesShown(this.g, clues);
    for (const c of clues) {
      this.modals.push({
        title: ui('msg.instinct'),
        paragraphs: [this.T(c.message)],
        thought: true,
        dismissible: true,
        actions: [{ label: ui('msg.gotIt'), primary: true, run: this.closeModal }],
      });
    }
  }

  // ---------- title and board ----------

  async newCase() {
    if (!this.unlocked(this.titlePreset) || this.building) return;
    const preset = this.titlePreset;
    const seed = pickSeed();
    // fresh puzzles from a worker; when they can't be had in time the shipped ones play, so starting never fails
    let fresh = null;
    if (seed && FRESH_RANKS.includes(preset)) {
      this.building = true;
      fresh = await buildInWorker({ cf: this.base, preset, seed }, makeWorker);
      this.building = false;
    }
    this.book = { ...this.shipped, ...(fresh?.book ?? {}) };
    const game = newGame(caseForRank(this.base, preset), this.book, preset, this.titleCharacter, [...(this.progress.marks ?? []), ...loadCarried(this.base)]);
    if (fresh) {
      game.s.seed = fresh.seed;
      game.s.puzzles = fresh.book;
    }
    this.s = game.s;
    this.townPose = null;
    this.hub = 'board';
    this.show('intro');
  }

  continueCase() {
    this.show('board');
  }

  work(leadId: string) {
    // a lead that is a chain opens on its first puzzle not yet solved
    const id = currentStep(this.g, leadId).id;
    const win = windowState(this.g, id);
    if (!win.open) {
      this.shutWindow(id, win.window, win.wait);
      return;
    }
    this.begin(id);
  }

  /** Start the puzzle: pay its cost, then open it. */
  private begin(id: string) {
    const res = startLead(this.g, id);
    if (res === 'no-time') {
      this.modals.push({
        title: ui('msg.noTime'),
        paragraphs: [ui('msg.noTimeText')],
        dismissible: true,
        actions: [{ label: ui('msg.accuse'), primary: true, run: this.goAccuse }, { label: ui('msg.back'), run: this.closeModal }],
      });
      return;
    }
    this.openLead(id);
    this.eventModals(res);
  }

  /** A lead whose time has not come: say why, and offer to wait for it (or to talk the way in). */
  private shutWindow(id: string, w: NonNullable<Lead['window']>, wait: number | null) {
    const g = this.g;
    // a hidden window is on the board from now on
    addFlag(g, `seen-window:${id}`);
    this.save();
    const actions: Modal['actions'] = [];
    const paragraphs = [this.T(w.why)];
    if (wait === null) paragraphs.push(ui('msg.openNever', { hours: rangesWords(w.hours) }));
    else {
      const when = clockWords(hourAt(g.cf.clock, g.s.hoursUsed + wait));
      paragraphs.push(ui('msg.openWait', { hours: rangesWords(w.hours), when, wait: hoursWords(g, wait) }));
      actions.push({ label: ui('msg.waitUntil', { when, cost: hoursShort(g, wait) }), primary: true, run: () => this.waitThenWork(id) });
    }
    if (w.talk) {
      const can = g.s.favors >= 1;
      paragraphs.push(this.T(w.talk));
      if (can) actions.push({ label: ui('msg.talkIn'), run: () => { this.closeModal(); spendFavors(g, 1); this.begin(id); } });
      else paragraphs.push(ui('msg.noFavors'));
    }
    actions.push({ label: ui('msg.back'), run: this.closeModal });
    this.modals.push({ title: ui('msg.notYet'), paragraphs, dismissible: true, actions });
  }

  /** The harbor clock tower: its timetable board says what is open, who is away and what is waiting on its hour, and lets you wait for it. */
  openClockTower() {
    const g = this.g;
    const t = this.town && timetableOf(g, this.town);
    if (!t) {
      this.info(ui('tower.plain'), [ui('tower.plainText')], ui('msg.gotIt'));
      return;
    }
    const shut = t.shops.filter((s) => !s.open);
    const open = t.shops.filter((s) => s.open);
    const paragraphs = [
      ui('tower.now', { now: t.now, sails: t.sails }),
      open.length ? ui('tower.open', { list: open.map((s) => ui('tower.till', { name: s.name, when: s.change })).join(', ') }) : ui('tower.allShut'),
      shut.length ? ui('tower.shut', { list: shut.map((s) => ui('tower.opens', { name: s.name, when: s.change })).join(', ') }) : '',
      t.away.length ? ui('tower.away', { list: t.away.map((id) => this.person(id).name).join(', ') }) : '',
      ...t.leads.map((l) => `${leadCode(l.id, getLang() === 'ta')} ${this.T(l.title)}: ${l.open ? ui('tower.leadOpen') : t.waits.length ? ui('tower.leadOpensAt', { when: clockWords(hourAt(g.cf.clock, g.s.hoursUsed + (l.wait ?? 0))) }) : ui('tower.leadShut')}, ${l.hoursWords}.`),
    ].filter(Boolean);
    // the tower is where a hidden window shows up
    for (const l of t.leads) if (l.hidden) addFlag(g, `seen-window:${l.id}`);
    this.save();
    const actions: Modal['actions'] = t.waits.map((w) => ({
      label: ui('tower.wait', { when: w.label, cost: hoursShort(g, w.steps), leads: w.leads.join(', ') }),
      run: () => {
        this.closeModal();
        const res = spendHours(g, w.steps);
        this.save();
        this.eventModals(res);
      },
    }));
    actions.push({ label: ui('msg.back'), primary: true, run: this.closeModal });
    this.modals.push({ title: ui('tower.title'), paragraphs, dismissible: true, actions });
  }

  private waitThenWork(id: string) {
    this.closeModal();
    const res = waitForWindow(this.g, id);
    this.save();
    this.eventModals(res);
    if (Array.isArray(res) && !res.some((e) => e.effect.type === 'endCase')) this.begin(id);
  }

  // ---------- puzzle ----------

  /** The open lead's puzzle, whatever kind it is. */
  get anyPuzzle() {
    return puzzleOf(this.g, this.leadId!);
  }

  /** The open grid lead's puzzle (the grid screens only open for grid leads). */
  get puzzle() {
    return gridOf(this.g, this.leadId!);
  }

  /** The open timeline lead's puzzle. */
  get timeline() {
    return timelineOf(this.g, this.leadId!);
  }

  get isTimeline() {
    return this.anyPuzzle.type === 'timeline';
  }

  /** The open stakeout lead's puzzle. */
  get stakeout() {
    return stakeoutOf(this.g, this.leadId!);
  }

  get isStakeout() {
    return this.anyPuzzle.type === 'stakeout';
  }

  /** Stakeout: names of the districts and the watchers. */
  get stakeLabels() {
    return stakeoutLabels(this.lead, this.stakeout.size, this.tone, this.cf);
  }

  /** Stakeout: is this row's watcher fixed (a given, shown by an ally or after a witness left, or the lead is solved)? */
  spotLocked(r: number) {
    return this.lp.solved || this.stakeout.givens.some((x) => x.r === r) || !!this.lp.shownSpots?.includes(r);
  }

  /** Stakeout: puts the row's watcher on a column (0 takes it off). Choosing the same square again takes it off. */
  placeSpot(r: number, c: number) {
    if (this.spotLocked(r)) return;
    this.pushUndo();
    const lp = this.lp;
    lp.spots![r] = lp.spots![r] === c ? 0 : c;
    sound.play(lp.spots![r] ? 'ink' : 'erase');
    this.pui.pos = r;
    this.pui.hint = null;
    this.pui.message = null;
  }

  /** The open cipher lead's puzzle. */
  get cipher() {
    return cipherOf(this.g, this.leadId!);
  }

  get isCipher() {
    return this.anyPuzzle.type === 'cipher';
  }

  /** The open decode lead's puzzle. */
  get decode() {
    return this.anyPuzzle as DecodePuzzle;
  }

  get isDecode() {
    return this.anyPuzzle.type === 'decode';
  }

  /** Decode: what the player has typed so far. */
  setTyped(v: string) {
    if (this.lp.solved) return;
    this.lp.typed = v;
    this.pui.flashWrong = false;
    this.pui.message = null;
  }

  /** Cipher: is this position fixed (a given, shown by an ally or after a witness left, or the lead is solved)? */
  digitLocked(k: number) {
    return this.lp.solved || this.cipher.givens.some((x) => x.p === k) || !!this.lp.shownDigits?.includes(k);
  }

  /** Cipher: puts a digit at a position (0 clears it). */
  placeDigit(k: number, d: number) {
    if (this.digitLocked(k)) return;
    this.pushUndo();
    this.lp.digits![k] = d;
    sound.play(d ? 'ink' : 'erase');
    this.pui.pos = k;
    this.pui.hint = null;
    this.pui.message = null;
  }

  pickPos(k: number) {
    this.pui.pos = this.pui.pos === k ? null : k;
    this.pui.message = null;
  }

  /** The open network lead's puzzle. */
  get network() {
    return networkOf(this.g, this.leadId!);
  }

  get isNetwork() {
    return this.anyPuzzle.type === 'network';
  }

  /** The people of the open network lead, by name. */
  get netPeople() {
    return networkPeople(this.cf, this.lead, this.anyPuzzle.size);
  }

  /** Network: is this pair's answer fixed (shown by an ally or after a witness left, or the lead is solved)? */
  pairLocked(k: number) {
    return this.lp.solved || !!this.lp.shownPairs?.includes(k);
  }

  /** Network: decides a pair (1 in contact, 2 never in contact). Choosing the same answer again clears it. */
  setLink(k: number, v: number) {
    if (this.pairLocked(k)) return;
    this.pushUndo();
    this.lp.links![k] = this.lp.links![k] === v ? 0 : v;
    this.pui.pair = k;
    this.pui.hint = null;
    this.pui.message = null;
  }

  pickPair(k: number) {
    this.pui.pair = this.pui.pair === k ? null : k;
    this.pui.message = null;
  }

  get timeLabels() {
    return timelineLabels(this.lead, this.anyPuzzle.size, this.tone);
  }

  /** This rank's answers so far, by lead id: what a linked clue quotes. */
  get answers(): Answers {
    const out: Answers = {};
    if (!this.s) return out;
    for (const l of this.cf.leads) out[l.id] = this.book[`${l.id}:${this.s.preset}`];
    return out;
  }

  /** The decode lead's exhibits, with each carried number worded as the earlier finding it comes from. */
  get decodeExhibits() {
    return wordExhibits(this.cf, this.decode, this.answers, this.tone, this.numerals);
  }

  /** How this lead's exhibit writes its numbers in Tamil, if it is one of the old ledgers; English shows plain digits. */
  get numerals() {
    return getLang() === 'ta' ? this.lead.numerals : undefined;
  }

  /** A statement in plain words; a linked clue quotes the earlier puzzle it comes from. */
  say(st: { claim: AnyClaim; via?: import('../engine/via').Via }): string {
    return wordStatement(this.cf, this.lead, this.anyPuzzle, st, this.answers, this.tone);
  }

  /** A statement in plain words, for either kind of puzzle. */
  describe(claim: AnyClaim): string {
    return describeStatement(this.cf, this.lead, this.anyPuzzle, claim, this.tone);
  }

  /** Timeline: is this moment fixed in place (given, shown by an ally, or the lead is solved)? */
  momentLocked(m: number) {
    const lp = this.lp;
    return lp.solved || this.timeline.givens.some((x) => x.m === m) || !!lp.shownMoments?.includes(m);
  }

  /** Timeline: puts a moment at a time (0 takes it off). A moment already there goes back to the pile. */
  placeMoment(m: number, slot: number) {
    if (this.momentLocked(m)) return;
    const order = this.lp.order!;
    const other = slot ? order.findIndex((s, k) => k !== m && s === slot) : -1;
    if (other >= 0 && this.momentLocked(other)) {
      this.pui.message = ui('tl.fixed', { moment: this.timeLabels.moments[other], time: this.timeLabels.times[slot - 1] });
      return;
    }
    this.pushUndo();
    if (other >= 0) order[other] = 0;
    order[m] = slot;
    sound.play(slot ? 'ink' : 'erase');
    this.pui.moment = m;
    this.pui.hint = null;
    this.pui.message = null;
  }

  pickMoment(m: number) {
    this.pui.moment = this.pui.moment === m ? null : m;
    this.pui.message = null;
  }

  get lp() {
    return this.g.s.leads[this.leadId!];
  }

  get lead() {
    return this.cf.leads.find((l) => l.id === this.leadId)!;
  }

  get labels() {
    return gridLabels(this.cf, this.lead, this.puzzle.size, this.tone);
  }

  isLocked(r: number, c: number) {
    const p = this.puzzle;
    const lp = this.lp;
    return lp.solved || p.givens.some((x) => x.cell[0] === r && x.cell[1] === c) || lp.revealed.some((x) => x[0] === r && x[1] === c);
  }

  select(cell: Cell) {
    this.pui.sel = cell;
    this.pui.message = null;
  }

  move(dr: number, dc: number) {
    const n = this.puzzle.size;
    const [r, c] = this.pui.sel ?? [0, 0];
    this.pui.sel = [(r + dr + n) % n, (c + dc + n) % n];
  }

  private snapshot() {
    const lp = this.lp;
    return JSON.stringify({ grid: lp.grid, notes: lp.notes, order: lp.order, links: lp.links, digits: lp.digits, spots: lp.spots });
  }

  private pushUndo() {
    this.pui.undo.push(this.snapshot());
    if (this.pui.undo.length > 200) this.pui.undo.shift();
    this.pui.redo = [];
  }

  private restore(snap: string) {
    const o = JSON.parse(snap);
    this.lp.grid = o.grid;
    this.lp.notes = o.notes;
    if (o.order) this.lp.order = o.order;
    if (o.links) this.lp.links = o.links;
    if (o.digits) this.lp.digits = o.digits;
    if (o.spots) this.lp.spots = o.spots;
  }

  undo() {
    if (!this.pui.undo.length) return;
    this.pui.redo.push(this.snapshot());
    this.restore(this.pui.undo.pop()!);
    sound.play('erase');
  }

  redo() {
    if (!this.pui.redo.length) return;
    this.pui.undo.push(this.snapshot());
    this.restore(this.pui.redo.pop()!);
    sound.play('tick');
  }

  /** Enters a number (or a pencil mark) in the selected cell; 0 erases. */
  enter(v: number) {
    if (!this.pui.sel) return;
    const [r, c] = this.pui.sel;
    if (this.isLocked(r, c)) return;
    const lp = this.lp;
    this.pushUndo();
    const before = lp.grid.map((row) => [...row]);
    if (this.pui.pencil && v) {
      if (!lp.grid[r][c]) lp.notes[r][c] ^= 1 << v;
    } else {
      lp.grid[r][c] = lp.grid[r][c] === v ? 0 : v;
      if (v) {
        // clear this number from notes in the same row and column
        const n = lp.grid.length;
        for (let k = 0; k < n; k++) {
          lp.notes[r][k] &= ~(1 << v);
          lp.notes[k][c] &= ~(1 << v);
        }
      }
    }
    if (!v) {
      lp.grid[r][c] = 0;
      lp.notes[r][c] = 0;
    }
    const done = newlyCompleted(before, lp.grid);
    if (done) sound.play('chime', done);
    else sound.play(!v ? 'erase' : this.pui.pencil ? 'tick' : 'ink');
    this.pui.hint = null;
    this.pui.message = null;
  }

  togglePencil() {
    this.pui.pencil = !this.pui.pencil;
  }

  mark(i: number, m: 'true' | 'lie') {
    const lp = this.lp;
    lp.marks[i] = lp.marks[i] === m ? 'unknown' : m;
    sound.play('flip');
  }

  checkGrid() {
    this.pui.flashWrong = true;
    let off = false;
    if (this.isDecode) {
      const typed = normalizeAnswer(this.lp.typed ?? '');
      off = !!typed && !isDecodeCorrect(this.decode, typed);
      this.pui.message = ui(!typed ? 'chk.typeFirst' : isDecodeCorrect(this.decode, typed) ? 'chk.right' : 'chk.notYet');
    } else if (this.isStakeout) {
      const bad = wrongSpot(this.stakeout, this.lp.spots!) >= 0;
      off = bad;
      this.pui.message = ui(bad ? 'chk.spotsBad' : 'chk.spotsOk');
    } else if (this.isCipher) {
      const bad = wrongDigit(this.cipher, this.lp.digits!) >= 0;
      off = bad;
      this.pui.message = ui(bad ? 'chk.digitsBad' : 'chk.digitsOk');
    } else if (this.isNetwork) {
      const bad = wrongPair(this.network, this.lp.links!) !== null;
      off = bad;
      this.pui.message = ui(bad ? 'chk.pairsBad' : 'chk.pairsOk');
    } else if (this.isTimeline) {
      const bad = wrongMoment(this.timeline, this.lp.order!) >= 0;
      off = bad;
      this.pui.message = ui(bad ? 'chk.momentsBad' : 'chk.momentsOk');
    } else {
      const wrong = findWrong(this.puzzle, this.lp.grid);
      off = !!wrong;
      this.pui.message = ui(wrong ? 'chk.gridBad' : 'chk.gridOk');
    }
    sound.play(off ? 'thud' : 'tick');
    setTimeout(() => (this.pui.flashWrong = false), 2500);
  }

  /** Allies on a stakeout: forensics confirms the picked row's watcher, the partner points the way. */
  private useAllyOnStakeout(ally: CastMember) {
    const g = this.g;
    const p = this.stakeout;
    const lp = this.lp;
    const pui = this.pui;
    const L = this.stakeLabels;
    const rowName = (r: number) => ui('ally.row', { n: r + 1 });
    if (ally.ability === 'forensics') {
      const r = pui.pos;
      if (r === null || this.spotLocked(r)) {
        pui.message = ui('ally.pickRow', { name: ally.name });
        return;
      }
      if (!spendFavors(g, 1)) return;
      this.pushUndo();
      lp.spots![r] = p.cols[r] + 1;
      lp.shownSpots!.push(r);
      g.s.hintsUsed++;
      pui.message = ui('ally.confirms', { name: ally.name, district: L.districts[p.regions[r][p.cols[r]]], one: L.one, row: rowName(r), col: p.cols[r] + 1 });
      return;
    }
    // partner
    if (!spendFavors(g, 1)) return;
    g.s.hintsUsed++;
    const wrong = wrongSpot(p, lp.spots!);
    if (wrong >= 0) {
      pui.pos = wrong;
      pui.message = ui('ally.holdOn', { name: ally.name, what: rowName(wrong) });
      return;
    }
    const step = stakeoutStep(p, lp.spots!);
    if (!step) {
      pui.message = ui('ally.mapDone', { name: ally.name, one: L.one });
      return;
    }
    pui.pos = step.row;
    pui.message = ui('ally.lookAt', { name: ally.name, what: rowName(step.row), who: this.person(p.statements[step.statement].speaker).name });
  }

  /** Allies on a cipher: forensics fills the picked position, the partner points the way. */
  private useAllyOnCipher(ally: CastMember) {
    const g = this.g;
    const p = this.cipher;
    const lp = this.lp;
    const pui = this.pui;
    const th = (k: number) => ui('ally.digit', { nth: getLang() === 'ta' ? `${k + 1}-வது` : ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th'][k] });
    if (ally.ability === 'forensics') {
      const k = pui.pos;
      if (k === null || this.digitLocked(k)) {
        pui.message = ui('ally.pickDigit', { name: ally.name });
        return;
      }
      if (!spendFavors(g, 1)) return;
      this.pushUndo();
      lp.digits![k] = p.code[k];
      lp.shownDigits!.push(k);
      g.s.hintsUsed++;
      pui.message = ui('ally.confirmsDigit', { name: ally.name, what: th(k), v: p.code[k] });
      return;
    }
    // partner
    if (!spendFavors(g, 1)) return;
    g.s.hintsUsed++;
    const wrong = wrongDigit(p, lp.digits!);
    if (wrong >= 0) {
      pui.pos = wrong;
      pui.message = ui('ally.holdOn', { name: ally.name, what: th(wrong) });
      return;
    }
    const step = cipherStep(p, lp.digits!);
    if (!step) {
      pui.message = ui('ally.codeDone', { name: ally.name });
      return;
    }
    pui.pos = step.pos;
    pui.message = ui('ally.lookAt', { name: ally.name, what: th(step.pos), who: this.person(p.statements[step.statement].speaker).name });
  }

  /** Allies on a network: forensics settles the picked pair, the partner points the way. */
  private useAllyOnNetwork(ally: CastMember) {
    const g = this.g;
    const p = this.network;
    const lp = this.lp;
    const names = this.netPeople;
    const ps = pairs(p.size);
    const pui = this.pui;
    const both = (k: number) => uiList([names[ps[k][0]], names[ps[k][1]]]);
    if (ally.ability === 'forensics') {
      const k = pui.pair;
      if (k === null || this.pairLocked(k)) {
        pui.message = ui('ally.pickPair', { name: ally.name });
        return;
      }
      if (!spendFavors(g, 1)) return;
      this.pushUndo();
      lp.links![k] = p.links[k] ? 1 : 2;
      lp.shownPairs!.push(k);
      g.s.hintsUsed++;
      pui.message = ui(p.links[k] ? 'ally.confirmsPair' : 'ally.confirmsNever', { name: ally.name, what: both(k) });
      return;
    }
    // partner
    if (!spendFavors(g, 1)) return;
    g.s.hintsUsed++;
    const wrong = wrongPair(p, lp.links!);
    if (wrong) {
      const k = ps.findIndex(([a, b]) => a === wrong[0] && b === wrong[1]);
      pui.pair = k;
      pui.message = ui('ally.holdOn', { name: ally.name, what: both(k) });
      return;
    }
    const step = networkStep(p, lp.links!);
    if (!step) {
      pui.message = ui('ally.pairDone', { name: ally.name });
      return;
    }
    const k = ps.findIndex(([a, b]) => a === step.pair[0] && b === step.pair[1]);
    pui.pair = k;
    pui.message =
      step.statement >= 0
        ? ui('ally.pairSaid', { name: ally.name, what: both(k), who: this.person(p.statements[step.statement].speaker).name })
        : ui('ally.lookAtPair', { name: ally.name, what: both(k) });
  }

  /** Allies on a timeline: forensics pins the picked moment, the partner points the way. */
  private useAllyOnTimeline(ally: CastMember) {
    const g = this.g;
    const p = this.timeline;
    const lp = this.lp;
    const L = this.timeLabels;
    const pui = this.pui;
    if (ally.ability === 'forensics') {
      const m = pui.moment;
      if (m === null || this.momentLocked(m)) {
        pui.message = ui('ally.pickMoment', { name: ally.name });
        return;
      }
      if (!spendFavors(g, 1)) return;
      this.pushUndo();
      const order = lp.order!;
      const other = order.findIndex((s, k) => k !== m && s === p.solution[m]);
      if (other >= 0) order[other] = 0;
      order[m] = p.solution[m];
      lp.shownMoments!.push(m);
      g.s.hintsUsed++;
      pui.message = ui('ally.confirmsMoment', { name: ally.name, what: L.moments[m], when: L.at(p.solution[m]) });
      return;
    }
    // partner
    if (!spendFavors(g, 1)) return;
    g.s.hintsUsed++;
    const wrong = wrongMoment(p, lp.order!);
    if (wrong >= 0) {
      pui.moment = wrong;
      pui.message = ui('ally.holdOnTime', { name: ally.name, what: L.moments[wrong] });
      return;
    }
    const step = timelineStep(p, lp.order!);
    if (!step) {
      pui.message = ui('ally.timeDone', { name: ally.name });
      return;
    }
    pui.moment = step.m;
    const who = this.person(p.statements[step.statement].speaker);
    pui.message = ui('ally.lookAtTime', { name: ally.name, what: L.moments[step.m], who: who.name });
  }

  useAlly(ally: CastMember) {
    if (this.isStakeout && ally.ability !== 'undercover') return this.useAllyOnStakeout(ally);
    if (this.isCipher && ally.ability !== 'undercover') return this.useAllyOnCipher(ally);
    if (this.isNetwork && ally.ability !== 'undercover') return this.useAllyOnNetwork(ally);
    if (this.isTimeline && ally.ability !== 'undercover') return this.useAllyOnTimeline(ally);
    const g = this.g;
    const p = this.puzzle;
    const lp = this.lp;
    const L = this.labels;
    const pui = this.pui;
    pui.zoneInfo = null;
    pui.hint = null;
    const sel = pui.sel;
    if (ally.ability === 'forensics') {
      if (!sel || this.isLocked(sel[0], sel[1])) {
        pui.message = ui('ally.pickCell', { name: ally.name });
        return;
      }
      if (!spendFavors(g, 1)) return;
      const [r, c] = sel;
      this.pushUndo();
      lp.grid[r][c] = p.solution[r][c];
      lp.revealed.push([r, c]);
      g.s.hintsUsed++;
      pui.message = ui('ally.confirmsCell', { name: ally.name, who: L.people[c], time: L.times[r], v: L.value(p.solution[r][c]) });
    } else if (ally.ability === 'accountant') {
      if (!sel) {
        pui.message = ui('ally.pickZone', { name: ally.name });
        return;
      }
      const zone = p.zones.find((z) => z.cells.some(([r, c]) => r === sel[0] && c === sel[1]));
      if (!zone) return;
      if (!spendFavors(g, 1)) return;
      g.s.hintsUsed++;
      pui.zoneInfo = {
        text: ui('ally.zone', { name: ally.name, sum: L.value(zone.sum), n: zone.cells.length }),
        combos: zoneCombos(p.size, lp.grid, zone.cells, zone.sum),
      };
    } else if (ally.ability === 'undercover') {
      if (g.s.favors < 2) return;
      pui.pickStatementFor = 'undercover';
    } else if (ally.ability === 'partner') {
      const wrong = findWrong(p, lp.grid);
      if (!spendFavors(g, 1)) return;
      g.s.hintsUsed++;
      if (wrong) {
        pui.hint = { cell: wrong, text: ui('ally.cellWrong', { who: L.people[wrong[1]], time: L.times[wrong[0]] }) };
        return;
      }
      const step = nextStep(p, p.truth, lp.grid.map((row) => row.slice()));
      if (!step) {
        pui.message = ui('ally.gridDone', { name: ally.name });
        return;
      }
      pui.sel = step.cell;
      pui.hint = { cell: step.cell, text: ui('ally.cellLook', { who: L.people[step.cell[1]], time: L.times[step.cell[0]], reason: step.reason }) };
    }
  }

  cancelPick() {
    this.pui.pickStatementFor = null;
  }

  pickStatement(i: number) {
    if (this.pui.pickStatementFor !== 'undercover') return;
    const g = this.g;
    const p = this.anyPuzzle;
    if (!spendFavors(g, 2)) return;
    g.s.hintsUsed++;
    this.pui.pickStatementFor = null;
    this.lp.marks[i] = p.truth[i] ? 'true' : 'lie';
    const cop = this.cf.cast.find((c) => c.ability === 'undercover');
    this.pui.message = ui(p.truth[i] ? 'ally.checkedTrue' : 'ally.checkedLie', { name: cop?.name ?? ui('ally.contact') });
  }

  buyTip() {
    const informant = this.cf.cast.find((c) => c.role === 'informant')!;
    const res = buyTip(this.g, this.leadId!, informant.id);
    this.pui.message = ui(res === 'cant' ? 'tip.nothing' : 'tip.pockets', { name: informant.name });
  }

  /** Buys one finding (a favor) or the whole file (more favors) back from the rank below's case file. */
  fromFile(leadId: string | null) {
    const res = leadId ? recoverClue(this.g, this.base, leadId) : recoverFile(this.g, this.base);
    if (res === 'cant') this.info(ui('file.title'), [ui(this.tone === 'friendly' ? 'file.cant.friendly' : 'file.cant.crime')], ui('msg.gotIt'));
    if (typeof res === 'string') return;
    this.info(ui('file.title'), res.map((l) => `${this.T(leadTitle(l))}: ${this.T(l.fact)}`), ui('file.add'));
    this.save();
  }

  recover(speaker: string) {
    const res = recoverSpeaker(this.g, this.leadId!, speaker);
    if (res === 'cant') this.pui.message = ui('rec.cant');
    else this.eventModals(res);
  }

  closeLead() {
    const g = this.g;
    const id = this.leadId!;
    const res = checkLead(g, id);
    const tl = this.isTimeline;
    const nw = this.isNetwork;
    const cp = this.isCipher;
    const sk = this.isStakeout;
    const dc = this.isDecode;
    const msgs: Record<string, string> = {
      'grid-incomplete': ui(dc ? 'close.typeFirst' : sk ? 'close.spotsEmpty' : cp ? 'close.digitsEmpty' : nw ? 'close.pairsEmpty' : tl ? 'close.momentsEmpty' : 'close.gridEmpty'),
      'grid-wrong': ui(dc ? 'close.answerWrong' : sk ? 'close.spotsWrong' : cp ? 'close.digitsWrong' : nw ? 'close.pairsWrong' : tl ? 'close.momentsWrong' : 'close.gridWrong'),
      'marks-incomplete': ui('close.marksEmpty'),
      'marks-wrong': ui(sk ? 'close.marksMap' : cp ? 'close.marksCode' : nw ? 'close.marksNet' : tl ? 'close.marksTime' : 'close.marksGrid'),
    };
    if (res === 'marks-wrong' || res === 'marks-incomplete') {
      const kind = res === 'marks-wrong' ? 'wrong-mark' : 'unmarked';
      this.clueModals(markMistakes(g, id).filter((ev) => ev.kind === kind).flatMap((ev) => pendingClues(g, ev)));
    }
    if (res !== 'solved') {
      sound.play('thud');
      this.pui.message = msgs[res];
      return;
    }
    const lead = this.lead;
    solveLead(g, id);
    const { step, of } = stepOf(this.cf, id);
    if (lead.stageOf) {
      // a step of a longer lead: the finding is in the notes and the next puzzle opens, with no time spent
      const after = currentStep(g, id);
      sound.play('page');
      this.modals.push({
        title: ui('close.stepSolved', { i: step, n: of }),
        paragraphs: [],
        fact: this.T(lead.fact),
        dismissible: true,
        actions: [{ label: ui('close.onStep', { i: step + 1, title: this.T(after.title) }), primary: true, run: () => { this.closeModal(); this.work(id); } }, { label: ui('msg.later'), run: this.closeModal }],
      });
      this.show(this.hub);
      return;
    }
    const next = this.cf.leads.find((l) => l.id === lead.then && leadOpen(g, l.id) && !g.s.leads[l.id].started);
    const solvedPuzzle = puzzleOf(g, id);
    const lies = solvedPuzzle.truth.filter((x) => !x).length;
    // who lied, once each, in the order they spoke (the lead is closed, so the player has already marked them)
    const liarIds = [...new Set(solvedPuzzle.statements.filter((_, i) => !solvedPuzzle.truth[i]).map((st) => st.speaker))];
    sound.play('stamp');
    if (lies) sound.play('sting');
    this.modals.push({
      title: ui('close.closed', { title: this.T(leadName(this.cf, lead.id)) }),
      stamp: ui('close.stamp'),
      exposed: liarIds.map((cid) => this.person(cid)).filter(Boolean),
      friendly: this.tone === 'friendly',
      paragraphs: [],
      fact: this.T(lead.fact),
      note: [
        lies ? ui(lies === 1 ? 'close.favorOne' : 'close.favorMany') : '',
      ].filter(Boolean).join(' ') || undefined,
      dismissible: true,
      actions: next
        ? [{ label: ui('close.onTo', { title: this.T(next.title) }), primary: true, run: () => { this.closeModal(); this.work(next.id); } }, { label: ui('msg.later'), run: this.closeModal }]
        : [{ label: ui('msg.continue'), primary: true, run: this.closeModal }],
    });
    this.show(this.hub);
    const offer = this.cf.offers.find((o) => o.after === id && !g.s.offersSeen.includes(o.id));
    if (!offer) return;
    const from = this.person(offer.from);
    const answer = (yes: boolean) => () => {
      g.s.offersSeen.push(offer.id);
      this.modals.shift();
      if (yes) {
        spendFavors(g, offer.cost.favors);
        addFlag(g, offer.id);
      }
      this.info(from.name, [this.T(yes ? offer.accept : offer.decline)]);
    };
    this.modals.push({
      title: ui('offer.title', { name: from.name }),
      paragraphs: [this.T(offer.text)],
      speaker: from,
      voice: offer.voice,
      friendly: this.tone === 'friendly',
      note: offer.cost.favors ? ui('offer.cost', { n: offer.cost.favors, have: g.s.favors }) : ui('offer.free'),
      dismissible: false,
      actions: [
        { label: ui('offer.decline'), run: answer(false) },
        ...(g.s.favors >= offer.cost.favors ? [{ label: ui('offer.accept'), primary: true, run: answer(true) }] : []),
      ],
    });
  }

  // ---------- accusation ----------

  /** Picks the person to accuse; the next step is choosing the facts that prove it. */
  pickAccused(who: CastMember) {
    if (accuseStatus(this.g, who.id) !== 'ok') return;
    this.accuseTarget = who;
    this.evidence = [];
  }

  backToPeople() {
    this.accuseTarget = null;
    this.evidence = [];
  }

  toggleEvidence(leadId: string) {
    this.evidence = this.evidence.includes(leadId) ? this.evidence.filter((id) => id !== leadId) : [...this.evidence, leadId];
  }

  /** Nudges about this accusation, shown above the evidence list. */
  accuseNudges(who: CastMember): string[] {
    return pendingClues(this.g, { kind: 'accuse', person: who.id }).map((c) => this.T(c.message));
  }

  /** Makes the accusation with the chosen facts. It holds only if the proof is valid. */
  submitAccuse() {
    const who = this.accuseTarget;
    if (!who || !this.evidence.length) return;
    const g = this.g;
    const res = submitAccusation(g, who.id, this.evidence);
    this.modals = [];
    if (res.kind === 'accepted') {
      // only the full bust uncovers this rank's part of the case
      if (g.s.endingId === g.cf.endings[0].id) this.savePart(g.s.preset, g.s.endingId, g.s.character, g.s.flags);
      return this.show('verdict');
    }
    if (res.kind === 'blocked') return;
    if (res.lost) return this.loseCase();
    const clocked = rules(g).clock !== 'off';
    const paragraphs = [
      ...this.proofFeedback(who),
      res.locked
        ? ui('nope.noTries')
        : ui(res.triesLeft === 1 ? 'nope.triesOne' : 'nope.triesMany', { n: res.triesLeft }),
      ui('nope.accused', { n: accusedPeople(g).length, max: rules(g).accuse.people }),
    ];
    if (res.refuses)
      paragraphs.push(
        clocked
          ? ui('nope.furious', { name: who.name, cost: hoursWords(g, 1) })
          : ui('nope.upset', { name: who.name }),
      );
    this.show('accuse');
    this.modals.push({ title: ui('nope.title'), paragraphs, dismissible: true, actions: [{ label: ui('msg.gotIt'), primary: true, run: this.closeModal }] });
  }

  /** Says what is wrong with a rejected proof, without revealing who a fact points at. */
  proofFeedback(who: CastMember): string[] {
    const { wrong, incomplete } = proofProblems(this.g, who.id, this.evidence);
    const title = (id: string) => {
      const l = this.g.cf.leads.find((x) => x.id === id);
      return l ? this.T(l.title) : id;
    };
    const out = [ui('proof.no')];
    if (wrong.length)
      out.push(ui('proof.wrong', { name: who.name, facts: wrong.map(title).join(', ') }));
    if (incomplete) out.push(ui('proof.gaps', { name: who.name }));
    if (!wrong.length && !incomplete) out.push(ui('proof.look'));
    return out;
  }

  /** Records this rank's part of the case as uncovered. */
  savePart(preset: Preset, ending: string, character?: string, flags: string[] = []) {
    this.progress = recordMarks(recordPart(this.base, this.progress, preset, ending, character), flags);
    this.titlePreset = nextRank(this.base, this.progress);
    try {
      localStorage.setItem(progressKey(this.base.id), JSON.stringify($state.snapshot(this.progress)));
    } catch {
      /* storage unavailable: the part counts for this visit only */
    }
  }

  /** The case is lost: the save goes and the player starts again, but the notes stay. */
  loseCase() {
    this.modals = [];
    this.save();
    this.show('lost');
  }

  /** Leaves the lost-case screen for a fresh start. */
  afterLost() {
    this.s = null;
    this.townPose = null;
    this.show('title');
  }

}
