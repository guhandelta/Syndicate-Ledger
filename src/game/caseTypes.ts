import type { CipherClaim, CipherPuzzle } from '../engine/cipher';
import type { DecodePuzzle, DecodeVariant } from '../engine/decode';
import type { NetClaim, NetworkPuzzle } from '../engine/network';
import type { StakeClaim, StakeoutPuzzle } from '../engine/stakeout';
import type { HourRange } from './clock';
import type { TimeClaim, TimelinePuzzle } from '../engine/timeline';
import type { Claim } from '../engine/types';
import type { GeneratedPuzzle, GridType } from '../engine/types';

/** The kinds of puzzle a lead can hold: the two number grids, a timeline of moments to put in order, a network of who was in contact with whom, a cipher, or a stakeout map. */
export type LeadType = GridType | 'timeline' | 'network' | 'cipher' | 'stakeout' | 'decode';
export const LEAD_TYPES: LeadType[] = ['ledger', 'surveillance', 'timeline', 'network', 'cipher', 'stakeout', 'decode'];

/** What a witness can say, in any kind of lead. */
export type AnyClaim = Claim | TimeClaim | NetClaim | CipherClaim | StakeClaim;

export type Preset = 'junior' | 'detective' | 'inspector' | 'chief';
export const PRESETS: Preset[] = ['junior', 'detective', 'inspector', 'chief'];

/** Player-facing text with an optional friendly (Junior) version. */
/** A line in one register: the crime story, and optionally the friendly (Junior) telling. */
export type Toned = string | { crime: string; friendly?: string };
/**
 * Story text. `ta` is the Tamil version, written for the Tamil reader (not a word-for-word copy);
 * whatever has no Tamil yet reads in English. See src/game/lang.ts.
 */
export type Text = string | { crime: string; friendly?: string; ta?: Toned };

export type Reliability = 'honest' | 'liar' | 'mistaken' | 'double-agent';
export type Role = 'suspect' | 'witness' | 'informant' | 'ally' | 'boss' | 'mastermind';
export type Ability = 'forensics' | 'accountant' | 'undercover' | 'partner';

/**
 * How a line is said. The UI draws each one as a different comic bubble (outline, colour, portrait expression);
 * see src/ui/voices.ts.
 */
export type Voice = 'speech' | 'calm' | 'thought' | 'shout' | 'whisper' | 'nervous' | 'suspicious' | 'lying';
export const VOICES: Voice[] = ['speech', 'calm', 'thought', 'shout', 'whisper', 'nervous', 'suspicious', 'lying'];

/**
 * The faces a person can make. The first three are drawn for everyone; the rest fall back to the nearest one
 * until their art exists (src/ui/portraits.ts).
 */
export type Face = 'neutral' | 'suspicious' | 'caught-lying' | 'nervous' | 'angry' | 'smug' | 'scared';
export const FACES: Face[] = ['neutral', 'suspicious', 'caught-lying', 'nervous', 'angry', 'smug', 'scared'];

/**
 * When a line can be said, from what the player has done so far. Every listed part must hold.
 * Flags are the ones the game sets: an accepted offer's id, "<id>-exposed", "refuses:<id>".
 */
export interface Condition {
  solved?: string[];
  unsolved?: string[];
  flags?: string[];
  notFlags?: string[];
  /** People the player has accused, at least once. */
  accused?: string[];
  notAccused?: string[];
  /** People the player has caught lying (their trust is "caught"). */
  caught?: string[];
  /** Who the player is playing as. */
  character?: string[];
  /** Only at these ranks. Ranks open in order, so at a higher rank the parts below are already uncovered. */
  rank?: Preset[];
}

/** Something a person says out loud, and how they say it (default "speech"). */
export interface Line {
  /** "..." is a pause and *word* is stressed when the line is spoken. */
  text: Text;
  voice?: Voice;
  /** The face they make while saying it. Left out, it follows the voice, then what the player knows of them. */
  face?: Face;
  /** A short stage direction shown with the line, such as "glances at Crane first". A hint, never proof. */
  tell?: Text;
  /** Said only when this holds. */
  when?: Condition;
}

/** One line of a scene: a person's line, or narration when nobody speaks. */
export interface SceneLine extends Line {
  /** Cast id of the speaker; left out for narration. */
  who?: string;
}

/**
 * How one rank's story hands over to the next: a short scene shown after the part is uncovered, and one
 * object that travels on to the next rank's board.
 */
export interface Handover {
  scene: SceneLine[];
  /** `changed` complicates what the rank just solved; `open` is the new question the next rank starts with. */
  carried?: { title: Text; fact: Text; changed?: Text; open?: Text; /** People this object points at; with it, the player can lean on it in an accusation. */ pointsTo?: string[] };
}

/** What one person says about another. Opinions can be biased or wrong. */
export interface Opinion extends Line {
  about: string;
}

export interface CastMember {
  id: string;
  name: string;
  role: Role;
  reliability: Reliability;
  ability?: Ability;
  protects?: string;
  color: string;
  blurb: Text;
  /** What they say when the player walks up to them in the town. */
  greeting?: Line;
  /** Greetings that depend on what the player has done; the first one whose condition holds wins over `greeting`. */
  greetings?: Line[];
  /** What they think of the others, asked about one person at a time. */
  opinions?: Opinion[];
  /** How they usually talk; their statements use it. Default "speech". */
  voice?: Voice;
  /** Only in the case of these ranks: a person nobody has met yet at lower ranks never shows on the board or the accusation list. Left out, every rank. */
  ranks?: Preset[];
  /** Never seen in the town or in the flesh (a voice on the phone, a name on a letter): no town figure and no portrait faces needed, and the board shows initials. */
  unseen?: boolean;
}

/** A newspaper scrap. In the body, a run of ▒ is torn-away text. */
export interface Clipping {
  paper: Text;
  headline: Text;
  body: Text;
}

/** One link clue of a lead. */
export interface LinkSpec {
  /** The earlier lead whose answer is quoted. It must come before this lead in the chain. `"@story"` when `fact` is set. */
  from: string;
  /**
   * A decode lead only: a fixed number from the story (a plate number, a count from the rank below's handover) in
   * place of an earlier answer. `story` names it the way a clue would ("the door number stamped on the brass plate").
   * Fixed facts link ranks, because the rank below's puzzles are made fresh each game and may not exist yet.
   */
  fact?: { value: number; story: Text };
  /** What is quoted: a number from that answer, or a person. */
  take: 'number' | 'person';
  /**
   * How it is used in this lead: "is" (a cell, digit or moment equals it), "sum" (two cells add up to it),
   * "apart" (two moments or digits differ by it), "linked" (a person was in contact with the quoted person),
   * "key" (a decode lead only: the number fills a slot of the puzzle's rule, such as a page number or a dial turn).
   */
  use: 'is' | 'sum' | 'apart' | 'linked' | 'key';
  /**
   * A person link only: the number that picks the person is itself quoted from this other earlier lead, so the clue
   * needs two earlier answers put together ("whoever moved, at 8 PM, as many coins as ...").
   */
  valueFrom?: string;
  /** Only these ranks get the clue. Default: every rank. */
  ranks?: Preset[];
  /** Who says it. Default: the first witness of the lead who tells no lie at that rank. */
  speaker?: string;
  /** A true clue the puzzle does not need. It costs time, never correctness. */
  herring?: boolean;
  /**
   * The clue worded through the story (a margin note, a whisper). {q} is where the earlier answer is quoted; {a}, {b} and
   * {when} are the people, moments, digits or hour the clue is about. Only the wording changes, never what the clue says.
   */
  story?: { crime: string; friendly?: string; ta?: Toned };
}

export interface Lead {
  id: string;
  type: LeadType;
  cost: number;
  opensAfter: string[];
  hard?: boolean;
  title: Text;
  intro: Text;
  /** Most important first; smaller grids take the first N. */
  columns: string[];
  rows: string[];
  rooms?: string[];
  /**
   * Timeline leads: the moments to put in order, most important first (smaller ranks take the first N).
   * `rows` are the times they can go at, and `columns` is empty.
   */
  moments?: Text[];
  /** Timeline leads: the moments are stops on a floorplan, and the night is a walk along its corridors. */
  map?: boolean;
  /** Timeline leads: what one step between times is called in "two hours apart". Default "hour". */
  step?: string;
  /**
   * Stakeout leads: the districts of the map, most important first (smaller ranks take the first N). `rows` and `columns`
   * are empty; the map is as big as the rank's stakeout size (5 to 8).
   */
  districts?: Text[];
  /**
   * Cipher leads: a word hidden under the code. Capital letters A to Z, as many as the code has places (the rank that
   * has that many places gets it; the others play the plain digit code). The right code reads it back, and the fact says it.
   */
  message?: string;
  /** The same message in Tamil letters, as many letters as the code has places; a Tamil player's scrap reads this. */
  messageTa?: string;
  /**
   * Cipher leads told as a riddle: each place of the code is one of these people (cast ids, most important first; a
   * smaller code takes the first N), and the digit is their number, e.g. noun "berth" gives "Kane’s berth number is 3".
   * The clues, the lie count and the single answer work exactly as they do for a code. A riddle carries no `message`.
   */
  riddle?: { people: string[]; noun: string };
  /** Stakeout leads: what stands in each district, e.g. { one: "patrol", many: "patrols" }. Default "watcher". */
  watchers?: { one: string; many: string; ta?: { one: string; many: string } };
  /**
   * Decode leads: which code puzzle this is (book, keypad, shift, date, check, dial). There are no witnesses: the player reads the
   * exhibits and types one answer. `rows` and `columns` are empty and `speakers` is empty.
   */
  /** A decode lead's puzzle kind, and optionally the story's own words its answers and exhibits are drawn from. */
  decode?: {
    variant: DecodeVariant;
    words?: string[];
    /** How hard this puzzle is (the decode engine's level, 1 to 4). Left out, the rank's level; a chain raises it step by step. */
    level?: number;
    /** Cast ids of the people this moment is about, most important first: the informants and the gangway crew are drawn from them. */
    people?: string[];
    /**
     * The puzzle dressed as the story's own things: `titles` renames the exhibits in order (the owner's reminder card
     * becomes "Crane's desk blotter"), `question` replaces the question ("Who leaked the duty roster? Type the name.").
     * Only the wording changes, never the data or the answer.
     */
    scene?: { titles?: string[]; question?: string };
    /** The உயிர்மெய் cipher's hidden word when the fact names it (the key is still fresh each game). */
    answer?: string;
    /** The day book: which way the genuine copy's money goes in all, when the fact says ("out": paid out more than it took in). */
    net?: 'in' | 'out';
  };
  speakers: string[];
  liars: Record<Preset, string[]>;
  fact: Text;
  /** Who this lead's fact points at. An accusation may only lean on facts that point at the accused. */
  pointsTo?: string[];
  /** Facts the answer must have, planted first: a time and a person in the grid, and the number the fact names. */
  anchors?: { time: string; person: string; value: number }[];
  /** Torn newspaper scraps shown above the puzzle. Words torn away are runs of ▒. Keep what they say true to the answer. */
  clippings?: Clipping[];
  /**
   * Link clues: statements in this lead that quote an earlier lead's answer (docs/LINKED-PUZZLES.md). Each is built from
   * the earlier answer when this puzzle is generated, so the puzzle still has exactly one answer.
   */
  links?: LinkSpec[];
  /** Flags set when this lead is solved, for a lead (such as a decode lead) that has no witness whose exposure would set them. */
  flagsOnSolve?: string[];
  /** Quiet help from an earlier trail extra: with this flag (a `mark:` flag, which survives into later ranks) the lead costs fewer hours, never below 1. */
  discount?: { flag: string; hours: number };
  /**
   * A side lead: not part of the case's main chain. It stays hidden until every flag or solved lead in `opensOn` is there
   * (an offer's id is a flag once the player accepts it), no proof, ending or "leads solved" count ever depends on it, and
   * solving it pays a reward. It has no door in the town; the board is where it is worked.
   */
  side?: { opensOn: string[]; reward: { hours?: number; favors?: number }; /** A trail extra: it pays nothing up front and the board never says what it is for. Its flag may quietly change a later line. */ quiet?: boolean };
  /** The lead that follows this one at once: closing this lead offers to go straight on to it (a two-step finale). */
  then?: string;
  /**
   * A lead worked as a chain of puzzles. The lead's own puzzle is the LAST step, and `stages` lists the steps before it in
   * order (each a lead with `stageOf` set to this lead's id). The lead closes, and everything that waits on it (the next lead,
   * the proof, the endings) moves on, only when the last step is solved. Every step's answer can be quoted by a later step.
   */
  stages?: string[];
  /** This lead is a step of the chain that ends in this lead. It has no card or door of its own and never counts as a lead. */
  /**
   * In Tamil, the numbers of this lead's exhibit (or grid amounts) are written in Tamil digits (`tamil`) or the old
   * numerals with ௰ ௱ ௲ (`old`), with a key beside it. The puzzle itself is unchanged. See src/game/tamilNumbers.ts.
   */
  numerals?: import('./tamilNumbers').NumeralForm;
  stageOf?: string;
  /**
   * Where this puzzle comes from in the town (rule E1): the id of a clue object, a door or a building. A step of a chain
   * takes the home of the lead it belongs to unless it names its own.
   */
  home?: string;
  /** A chain's name on the board, in the notes and in the proof list. Left out, the last step's title. */
  heading?: Text;
  /**
   * When this puzzle can be started, on a time-of-day clock (ignored where the clock is off). It is checked when the puzzle
   * is first opened: the first puzzle of a chain carries the lead's window, a later step has its own only when it is somewhere else.
   * Outside it the player can wait for it to open, or, with `talk`, spend a favor and be let in.
   */
  window?: { hours: HourRange[]; /** Why it is shut outside these hours. */ why: Text; /** How the player gets in anyway, for a favor. Left out, the only way is to wait. */ talk?: Text; /** The board does not say when it opens until the player has found it shut once (a hidden window, Chief). */ hidden?: boolean };
}

export type EventEffect =
  | { type: 'removeSpeaker'; lead: string; speaker: string; recover: { hours: number; favors: number } }
  | { type: 'addCost'; lead: string; hours: number }
  | { type: 'endCase' };

export interface CaseEvent {
  id: string;
  /** Step on the clock the event fires at (0 = when the case opens; on a time-of-day clock, step N is `start + N * stepHours`). */
  at: number;
  ifFlag?: string;
  unlessSolved?: string;
  effect: EventEffect;
  rumor: Text;
  message: Text;
}

export interface Offer {
  id: string;
  from: string;
  after: string;
  /** Zero favors is allowed: an offer that only opens a side lead costs the player nothing up front. */
  cost: { favors: number };
  text: Text;
  /** How the offer is said. Defaults to the speaker's voice. */
  voice?: Voice;
  accept: Text;
  decline: Text;
}

export interface Ending {
  id: string;
  /** Who the player accuses to reach this ending. */
  accuse: string[];
  /** Solved lead ids or flags like "tip-exposed" needed; endings are checked in order. */
  requires?: string[];
  title: Text;
  text: Text;
}

/** What the game observed, matched against a clue's `when`. */
export type ClueEvent =
  | { kind: 'wrong-mark'; lead: string; speaker: string; marked: 'true' | 'lie' }
  | { kind: 'unmarked'; lead: string; speaker: string }
  | { kind: 'event'; event: string }
  | { kind: 'accuse'; person: string };

/** Condition for a clue. Every field present must hold. */
export type ClueWhen =
  | { kind: 'wrong-mark'; lead: string; speaker: string; marked: 'true' | 'lie' }
  | { kind: 'unmarked'; lead: string; speaker: string }
  | { kind: 'event'; event: string; flag?: string }
  | {
      kind: 'accuse';
      person?: string;
      /** The lead must still be unsolved. */
      unsolved?: string;
      /** The lead must be solved. */
      solved?: string;
      /** The flag must not be set yet. */
      missingFlag?: string;
      /** The accused has no statement in any solved lead. */
      unchecked?: boolean;
    };

/** A nudge shown when the player misses a clue. Shown at most once, except accusation nudges. */
export interface MissedClue {
  id: string;
  presets: Preset[];
  when: ClueWhen;
  message: Text;
}

/** What it takes to convict someone: facts from these solved leads (or the object handed over from the rank below, as `carried:<rank>`), and no fact that points elsewhere. */
export interface Proof {
  needs: string[];
}

/** Shown when the case is lost. Nothing here may say who did it. */
export interface LostCase {
  title: Text;
  /** The clock ran out before an accusation held up. */
  time: Text;
  /** Everyone who could still be accused has been, or is out of tries. */
  limits: Text;
}

/**
 * The case clock. Either a time-of-day clock (`start`, `stepHours`, `steps`: the case opens at hour `start` of Day 1,
 * each step the player spends is `stepHours` hours, and the case ends after `steps` steps), or the old abstract budget of
 * `days` x `hoursPerDay` hours with no time of day. See src/game/clock.ts.
 */
export interface CaseClock {
  days?: number;
  hoursPerDay?: number;
  /** Hour of Day 1 the case opens at (0 to 24). */
  start?: number;
  /** Story hours in one step of the clock. */
  stepHours?: number;
  /** Steps before the case ends (before a rank's extra steps). */
  steps?: number;
}

export interface CaseFile {
  id: string;
  title: Text;
  setup: Text;
  /** Number format, "#" is replaced by the value. */
  unit: Text;
  clock: CaseClock;
  cast: CastMember[];
  leads: Lead[];
  events: CaseEvent[];
  offers: Offer[];
  endings: Ending[];
  /** Who can be convicted, and on what. Anyone not listed can never be proven guilty. */
  proof?: Record<string, Proof>;
  lost?: LostCase;
  missedClues?: MissedClue[];
  /**
   * Each rank's own story around the case's main crime. A rank story replaces only the fields it sets;
   * the rest comes from the case file above. See docs/RULEBOOK.md section 11.
   */
  rankStories?: Partial<Record<Preset, RankStory>>;
  /** Shown once every rank's part of the case is uncovered. */
  closing?: { title: Text; text: Text };
  /** Who the player can be. The first ready one is picked by default. */
  characters?: PlayableCharacter[];
  /**
   * Tamil forms of the words generated clues put into sentences: rooms, rows, districts, nouns and people's
   * names. A word not listed is written as it is. See src/game/tamil.ts.
   */
  tamilWords?: Record<string, string>;
}

/** Someone the player can play as. Each brings their own view of every rank story (plan: Playable Characters). */
export interface PlayableCharacter {
  /** "detective", or the id of a cast member. */
  id: string;
  name: string;
  blurb: Text;
  /** False until their own story is written: shown, but can't be picked yet. */
  ready: boolean;
}

/** The piece of the main crime one rank story uncovers. The case closes when every rank's part is uncovered. */
export interface CasePart {
  title: Text;
  /** The question this rank's part answers, e.g. "Who did it?". */
  question: Text;
  /** What the player learns when they solve it. */
  reveal: Text;
}

/** The story-level fields a rank story may replace. */
export const STORY_FIELDS = ['title', 'setup', 'leads', 'events', 'offers', 'endings', 'proof', 'lost', 'missedClues'] as const;
export type StoryField = (typeof STORY_FIELDS)[number];

/** One rank's story: its part of the crime, plus any story fields it replaces. */
export type RankStory = { part: CasePart } & Partial<Pick<CaseFile, StoryField>> & {
  /** Shown after this rank's part is uncovered. */
  handover?: Handover;
  /** Shown on this rank's briefing page, before the board. */
  opening?: SceneLine[];
  /** The newspaper front page about the crime, shown on the briefing page before anything else. */
  incident?: Clipping;
};

/** puzzles.json: key is `${leadId}:${preset}`. */
export type AnyPuzzle = GeneratedPuzzle | TimelinePuzzle | NetworkPuzzle | CipherPuzzle | StakeoutPuzzle | DecodePuzzle;
export type PuzzleBook = Record<string, AnyPuzzle>;
/** A book of grid puzzles only (Case 1 today). */
export type GridBook = Record<string, GeneratedPuzzle>;
