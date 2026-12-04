// What the music and the sound bed should be doing, decided from the state of the game.
// Pure data and rules, so a case or a later build can re-voice a mood. The player is src/ui/audio.svelte.ts.

export type MusicMood = 'harbor-day' | 'harbor-night' | 'desk' | 'quiet';

export interface MusicParams {
  /** The drone's root pitch in Hz; the plucked notes are taken from a pentatonic scale on it. */
  root: number;
  /** Octaves the plucked notes may sit in, above the root. */
  octaves: number[];
  /** Seconds between plucked notes: a random wait between the two numbers. */
  gap: [number, number];
  /** Loudness of the plucked notes and of the drone, 0 to 1 before the music volume. */
  notes: number;
  drone: number;
}

export const MUSIC: Record<MusicMood, MusicParams> = {
  'harbor-day': { root: 261.63, octaves: [0, 1], gap: [1.4, 3], notes: 0.5, drone: 0.22 },
  'harbor-night': { root: 196, octaves: [0, 0, 1], gap: [2.5, 5], notes: 0.4, drone: 0.28 },
  desk: { root: 220, octaves: [0], gap: [4, 8], notes: 0.22, drone: 0.16 },
  quiet: { root: 174.61, octaves: [0], gap: [6, 12], notes: 0.14, drone: 0.12 },
};

/** A bed of sound under the music, each layer from 0 (off) to 1. */
export interface Bed {
  sea: number;
  gulls: number;
  rain: number;
}

export interface Mood {
  music: MusicMood;
  bed: Bed;
  /** A soft ticking under the music while the case is close to its end. */
  pressure: boolean;
  /** Junior: the same moods, brighter and a little quicker. */
  bright: boolean;
}

export interface MoodInput {
  /** The screen the player is on. */
  screen: string;
  /** Hour of the story day (0 to 47 and beyond), when the case has a time-of-day clock. */
  hour?: number;
  /** Story hours left before the case ends, when the clock is on. */
  hoursLeft?: number;
  /** The town has rain at night (never in Junior's town). */
  rainy: boolean;
  junior: boolean;
}

/** The case clock gives the town's light; the music follows it: morning and day are bright, evening and night are dark. */
export const isDaylight = (hour: number | undefined): boolean => {
  if (hour === undefined) return true;
  const h = ((hour % 24) + 24) % 24;
  return h >= 6 && h < 18;
};

/** The ticking starts this many story hours before the ship sails. */
export const PRESSURE_HOURS = 8;

const PLAYING = new Set(['board', 'town', 'puzzle', 'accuse']);

export function moodFor(i: MoodInput): Mood {
  const playing = PLAYING.has(i.screen);
  const day = i.junior || isDaylight(i.hour);
  const pressure = playing && !i.junior && i.hoursLeft !== undefined && i.hoursLeft <= PRESSURE_HOURS;
  if (i.screen === 'town') {
    return {
      music: day ? 'harbor-day' : 'harbor-night',
      bed: day ? { sea: 0.5, gulls: 0.6, rain: 0 } : { sea: 0.4, gulls: 0, rain: i.rainy && !i.junior ? 0.5 : 0 },
      pressure,
      bright: i.junior,
    };
  }
  if (playing) {
    return {
      music: 'desk',
      bed: { sea: 0.15, gulls: 0, rain: !day && i.rainy && !i.junior ? 0.2 : 0 },
      pressure,
      bright: i.junior,
    };
  }
  return { music: 'quiet', bed: { sea: 0.2, gulls: 0, rain: 0 }, pressure: false, bright: i.junior };
}

/** The Mohanam pentatonic scale: five notes in semitones above the root. */
export const SCALE = [0, 2, 4, 7, 9];

export function noteHz(root: number, degree: number, octave: number): number {
  return root * 2 ** ((SCALE[degree] + 12 * octave) / 12);
}

export interface Pluck {
  degree: number;
  octave: number;
  /** Seconds until the next one. */
  wait: number;
}

/** The next plucked note: usually a step from the last one, sometimes a leap, then a wait. `rng` gives 0 up to 1. */
export function nextPluck(rng: () => number, p: MusicParams, prev: number, bright = false): Pluck {
  const move = rng() < 0.2 ? Math.floor(rng() * 5) - 2 : [-1, 0, 1][Math.floor(rng() * 3)];
  const degree = Math.min(SCALE.length - 1, Math.max(0, prev + move));
  const octave = p.octaves[Math.floor(rng() * p.octaves.length)];
  const [lo, hi] = p.gap;
  const wait = (lo + rng() * (hi - lo)) * (bright ? 0.7 : 1);
  return { degree, octave, wait };
}
