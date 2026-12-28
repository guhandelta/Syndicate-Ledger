import type { Preset, Text } from '../game/caseTypes';

/** A walkable place for a case. Loaded from cases/<case-id>/town.json, so a new case needs no new code. */

export type Vec2 = [x: number, z: number];

/** How a building is built, after the streets of Chennai and Coimbatore. `plain` is the old box. */
export const BUILDING_STYLES = ['plain', 'madras', 'bungalow', 'mill', 'shed'] as const;
export type BuildingStyle = (typeof BUILDING_STYLES)[number];

/**
 * The shops of Port Calder, each built from Guha's sheet of it seen from all four sides (assets/shops), most with a
 * worker busy outside. The Boathouse, Ice house, Warehouse 9, the detective's office and Crane Shipping are built from his sheets too. A building with a trade takes its look from that sheet instead of a style.
 */
export const TRADES = ['bikes', 'flower', 'tailor', 'cycle', 'tea', 'fish', 'harbor', 'outfitter', 'nets', 'atelier', 'marine', 'boathouse', 'ice', 'warehouse', 'office', 'crane'] as const;
export type Trade = (typeof TRADES)[number];

export type { HourRange } from '../game/clock';
import type { HourRange } from '../game/clock';

export interface Building {
  id: string;
  name: string;
  /** Centre of the footprint on the ground. */
  at: Vec2;
  /** Width (x) and depth (z) in metres. */
  size: Vec2;
  height: number;
  color: string;
  roof: string;
  /** Which wall the door and sign are on. */
  doorSide: 'north' | 'south';
  /** The look of the building; leaving it out keeps the plain box. */
  style?: BuildingStyle;
  /** Colour of the trim (cornice, pillars, awning) as #rrggbb; each style has its own when left out. */
  trim?: string;
  /** A shop: built from its four-sided sheet, with its workers busy outside. */
  trade?: Trade;
  /**
   * When it is open, on a case with a time-of-day clock. Outside these hours its windows go dark, its workers go home and a
   * CLOSED sign hangs on it. Left out, it is always open. Junior's town has no clock, so everything is open there.
   */
  hours?: HourRange[];
  /**
   * A finished 3D model of the building (src/town/buildings/<model>.glb, packed by scripts/pack-buildings.mjs). It is drawn
   * instead of a trade's sheet or a style, fitted to `size`, and carries its own signs, so no name board is added.
   */
  model?: string;
}

export interface Door {
  id: string;
  /** Where the player stands to use it. */
  at: Vec2;
  label: string;
  /** Exactly one of these: open a lead, the case board or the accusation. */
  lead?: string;
  /** A rank story with its own leads: the lead this door opens there instead of `lead`. A door with only this is for those ranks alone. */
  leadFor?: Partial<Record<Preset, string>>;
  goto?: 'board' | 'accuse' | 'clock';
}

export interface Npc {
  /** Cast member id from the case file. */
  cast: string;
  at: Vec2;
  /** Walks back and forth along these points, starting from `at`. */
  path?: Vec2[];
  /** Gone from the town once this event has fired (for example a witness leaving). */
  untilEvent?: string;
  /** Only in the town of these ranks (a person nobody has met yet at lower ranks). Left out, every rank. */
  ranks?: Preset[];
  /**
   * Where they are at what time of day, on a case with a time-of-day clock. The first place whose hours hold the hour
   * wins; at any other hour they stand at `at` as usual. Junior's town has no clock, so everyone is at `at` there.
   */
  schedule?: NpcPlace[];
}

/** One stretch of a person's day: a spot to stand at (walking its `path`), or away from the street altogether. */
export interface NpcPlace {
  hours: HourRange[];
  /** Exactly one of `at` and `away`. */
  at?: Vec2;
  path?: Vec2[];
  /** Out of town in these hours: at home, aboard ship, at work indoors. They cannot be talked to. */
  away?: true;
}

/**
 * The props standing about the town, most built from Guha's harbor prop art (assets/props/harbor): street lamps,
 * mooring bollards, stacks of fish crates, barrels, the fish stall, a handcart, a bench, nets on their rack, a washing
 * line, the tea stall's board, gulls circling (`gulls`) or standing (`gull`), boats (a rowing skiff, the trawler and a
 * cargo boat), the harbor crane, the lighthouse on its rock, and the dock camera post.
 */
export const PROP_KINDS = ['lamp', 'bollard', 'crate', 'barrels', 'stall', 'cart', 'bench', 'nets', 'laundry', 'teasign', 'gulls', 'gull', 'skiff', 'trawler', 'cargo', 'crane', 'lighthouse', 'camera'] as const;
export type PropKind = (typeof PROP_KINDS)[number];

export interface Prop {
  kind: PropKind;
  at: Vec2;
  /** Degrees it is turned, anticlockwise seen from above. At 0 its front faces south, toward the street camera; a boat's bow points east. */
  turn?: number;
  /** Metres it stands above the ground (a gull on a bollard). */
  y?: number;
}

/** What a clue object looks like in its close-up. Each is a flat drawing until 3D objects exist. */
export const OBJECT_LOOKS = ['cashbox', 'tag', 'ledger'] as const;
export type ObjectLook = (typeof OBJECT_LOOKS)[number];

/** What a toy looks like standing in the town, and the sound it makes (the cue names are in src/ui/cues.ts). */
export const KEEPSAKE_LOOKS = ['feather', 'button', 'whistle', 'postcard'] as const;
export type KeepsakeLook = (typeof KEEPSAKE_LOOKS)[number];
export const TOY_LOOKS = ['bell', 'winch', 'jar'] as const;
export type ToyLook = (typeof TOY_LOOKS)[number];
export const TOY_CUES = ['bell', 'crank', 'plink'] as const;
export type ToyCue = (typeof TOY_CUES)[number];

interface ObjectBase {
  id: string;
  name: string;
  at: Vec2;
  /** Only in the town of these ranks. Left out, every rank. */
  ranks?: Preset[];
}

/**
 * A clue object: something lying in the town that belongs to one lead (rule E1). The player picks it up into a close-up,
 * turns it over and lights it with a lamp. It gives inputs the puzzle quotes, never answers (E2), and the lead can be
 * solved without ever looking at it (E3).
 */
export interface ClueObject extends ObjectBase {
  kind?: 'clue';
  look: ObjectLook;
  /** The lead this object belongs to. */
  lead: string;
  /** A look-alike that belongs to no puzzle: it is found like a clue, but no puzzle comes from it and its note says so. */
  decoy?: boolean;
  /** What the front and the back of it show. */
  front: Text;
  back: Text;
  /** Faint writing that only shows under the lamp. */
  lamp?: Text;
  /**
   * Torn pieces, in reading order, 2 to 4 of them. The close-up shows them shuffled and the player swaps them into order; when they
   * read right, `joined` is shown and goes into the Notebook. Flavour only: never an answer and never needed (rules E2 and E3).
   */
  pieces?: Text[];
  /** What the pieces read as once they are in order. */
  joined?: Text;
  /** The line it adds to the Notebook the first time it is looked at: what was seen, never what it means. */
  note: Text;
}

/** A toy: ring it, crank it, drop a coin in it. Sound and motion only. It pays nothing, saves nothing and no lead knows it exists. */
export interface ToyObject extends ObjectBase {
  kind: 'toy';
  look: ToyLook;
  cue: ToyCue;
  /** A line of the town's own colour, shown as it is used. */
  line: Text;
}

/**
 * A rumor spot: people talking where the player can overhear. It says what the case board's Rumors list already says
 * about one timed event, in the town's own voice, and only while the board would say it (no clock, an event that has
 * come, or one the rank hides: nothing to hear). It can never tell the player more than the board does.
 */
export interface RumorSpot extends ObjectBase {
  kind: 'rumor';
  /** The timed event whose rumor it carries. */
  event: string;
  /** A rank story has its own events: the one whose rumor it carries there instead of `event`. */
  eventFor?: Partial<Record<Preset, string>>;
  /** Who is talking, and where, in a sentence or two. */
  scene: Text;
}

/** A keepsake: a small thing the player can pocket into the satchel. It is a quiet reward for looking around and nothing waits on it. */
export interface KeepsakeObject extends ObjectBase {
  kind: 'keepsake';
  look: KeepsakeLook;
  /** What it is and why it is worth keeping: a line of the town's own colour, shown in the satchel. */
  line: Text;
}

export type TownObject = ClueObject | ToyObject | RumorSpot | KeepsakeObject;

/** What a payoff looks like when it appears: a police seal, a lit lantern or police tape. */
export const PAYOFF_LOOKS = ['seal', 'lantern', 'tape'] as const;
export type PayoffLook = (typeof PAYOFF_LOOKS)[number];

/**
 * A payoff change (rule E4): a mark the world gets when a lead is solved, standing beside the lead's door. It appears when
 * the player comes back to the town after the solve, with a line. It only shows what the player already knows (the lead is
 * closed), moves nothing and costs nothing, so a game plays the same whether or not it is looked at.
 */
export interface Payoff {
  id: string;
  /** The lead door it stands beside. It belongs to whatever lead that door opens in the rank being played. */
  door: string;
  look: PayoffLook;
  /** Where it stands, from the door spot. Left out, a little to the east and toward the street. */
  offset?: Vec2;
  /** The line shown the first time it appears. */
  caption: Text;
  /** Only in the town of these ranks. Left out, every rank. */
  ranks?: Preset[];
  /** Filled in for the rank being played (by `townForRank`): the lead whose solve brings it, and where it stands. */
  lead?: string;
  at?: Vec2;
}

export type CameraKind = 'wide' | 'angled' | 'behind' | 'talk';

export interface CameraSettings {
  /** Opening shot of the whole place. */
  wide: { position: [number, number, number]; target: [number, number, number] };
  /** Follows the player from above. */
  angled: { height: number; back: number };
  /** Follows from behind the player's shoulders. */
  behind: { height: number; back: number; lookAhead: number };
  /** Close shot of the person being talked to: how far behind and beside the player the camera stands. */
  talk: { distance: number; height: number; side: number };
}

/** What makes a story shot play. Exactly one of these. */
export interface ShotTrigger {
  /** A lead that was locked has just opened. */
  leadOpens?: string;
  leadSolved?: string;
  /** A timed event from the case file has fired. */
  event?: string;
}

/**
 * A short scripted camera shot for a moment in the story or the investigation.
 * It plays once, the next time the player is in the town after its trigger comes true.
 */
export interface Shot {
  id: string;
  when: ShotTrigger;
  /** What the camera looks at. Exactly one of these ids. */
  focus: { door?: string; building?: string; npc?: string };
  /** How far from the focus the camera stands, and how high. */
  distance: number;
  height: number;
  /** Degrees around the focus: 0 looks from the south, 90 from the east. Default 0. */
  angle?: number;
  /** Degrees per second the camera circles while the shot plays. Default 0. */
  orbit?: number;
  seconds: number;
  caption: Text;
}

/** A moment in the story that moves the clock of the town's day on. */
export interface TimeMoment {
  when: ShotTrigger;
  /** Hour of the day this moment brings, counted on from the first day: 29.5 is half past five the next morning. */
  hour: number;
}

/**
 * The time of day in the town. It follows the story, not the player's own clock: the town opens at `start` and each
 * moment that has come moves it on to its hour (the latest one wins, so the day never runs backwards).
 * A town with no `time` stays in the dark of night, as before. Junior's town stays in daylight.
 * A case with a time-of-day clock (`clock.stepHours`) ignores this: its town follows the game clock instead.
 */
export interface TownTime {
  /** Hour the story opens at (0 to 24). */
  start: number;
  moments?: TimeMoment[];
}

export interface Town {
  name: string;
  /** Walkable ground: min x, min z, max x, max z. */
  bounds: [number, number, number, number];
  /** Water starts north of this z. */
  waterline: number;
  start: { at: Vec2; heading: number };
  buildings: Building[];
  doors: Door[];
  npcs: Npc[];
  props: Prop[];
  /** Clue objects lying about the town. */
  objects?: TownObject[];
  /** Marks the world gets as leads are solved. */
  payoffs?: Payoff[];
  cameras: CameraSettings;
  /** Which camera each moment uses. */
  moments: { enter: CameraKind; explore: CameraKind; talk: CameraKind };
  /** Story shots, in the order they play when several are due at once. */
  shots?: Shot[];
  /** The time of day, from the story. */
  time?: TownTime;
  /** A clock tower standing on one of the buildings. Its hands are the game clock, and a door that goes to `clock` reads its timetable. */
  tower?: { on: string };
  /** The weather in the grown-up town: rain (the default) or clear. Junior's town never has rain. */
  weather?: 'rain' | 'clear';
}
