// Sound cues as plain data, so the game can name a cue and every case or build can re-voice it.
// The browser player that turns these into sound is src/ui/audio.svelte.ts.

export type Cue = 'tick' | 'ink' | 'erase' | 'flip' | 'thud' | 'chime' | 'page' | 'stamp' | 'sting' | 'bell' | 'crank' | 'plink';

export type Bus = 'music' | 'effects' | 'ambience';

/** One sound inside a cue: a tone that glides from `from` to `to` Hz, or a burst of noise. */
export interface Voice {
  kind: 'tone' | 'noise';
  /** Seconds after the cue starts. */
  at: number;
  /** Length in seconds. */
  dur: number;
  /** Loudness from 0 to 1, before the bus volume. */
  gain: number;
  /** Tones only: start and end pitch in Hz. */
  from?: number;
  to?: number;
  wave?: OscillatorType;
  /** Noise only: the pitch the noise is filtered around, in Hz. */
  band?: number;
}

/** A rising run of notes (C major pentatonic), one step higher for each line completed at once. */
export const CHIME_NOTES = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];

/** Every cue is shorter than 400 ms except the chime run, which never blocks input either way. */
export function voicesFor(cue: Cue, step = 1): Voice[] {
  switch (cue) {
    case 'tick':
      return [{ kind: 'noise', at: 0, dur: 0.04, gain: 0.5, band: 2600 }, { kind: 'tone', at: 0, dur: 0.06, gain: 0.25, from: 700, to: 520, wave: 'triangle' }];
    case 'ink':
      return [{ kind: 'noise', at: 0, dur: 0.05, gain: 0.45, band: 1500 }, { kind: 'tone', at: 0, dur: 0.09, gain: 0.35, from: 420, to: 320, wave: 'sine' }];
    case 'erase':
      return [{ kind: 'noise', at: 0, dur: 0.16, gain: 0.35, band: 3200 }];
    case 'flip':
      return [{ kind: 'noise', at: 0, dur: 0.11, gain: 0.4, band: 1800 }, { kind: 'noise', at: 0.07, dur: 0.07, gain: 0.25, band: 2800 }];
    case 'thud':
      return [{ kind: 'tone', at: 0, dur: 0.22, gain: 0.7, from: 150, to: 70, wave: 'sine' }, { kind: 'noise', at: 0, dur: 0.05, gain: 0.3, band: 600 }];
    case 'page':
      return [{ kind: 'noise', at: 0, dur: 0.18, gain: 0.4, band: 1200 }, { kind: 'noise', at: 0.1, dur: 0.12, gain: 0.3, band: 2400 }];
    case 'stamp':
      return [{ kind: 'tone', at: 0, dur: 0.2, gain: 0.8, from: 110, to: 55, wave: 'sine' }, { kind: 'noise', at: 0, dur: 0.06, gain: 0.45, band: 900 }];
    case 'sting':
      // a short brass-like two-note rise, played just after the stamp when a liar was exposed
      return [
        { kind: 'tone', at: 0.15, dur: 0.12, gain: 0.3, from: 392, to: 392, wave: 'sawtooth' },
        { kind: 'tone', at: 0.25, dur: 0.15, gain: 0.3, from: 523.25, to: 523.25, wave: 'sawtooth' },
      ];
    // the town's toys: played only when the player uses one, never at a moment that matters, and never blocking input
    case 'bell':
      return [
        { kind: 'tone', at: 0, dur: 0.9, gain: 0.35, from: 330, to: 326, wave: 'sine' },
        { kind: 'tone', at: 0, dur: 0.6, gain: 0.2, from: 830, to: 826, wave: 'sine' },
        { kind: 'noise', at: 0, dur: 0.03, gain: 0.3, band: 3000 },
      ];
    case 'crank':
      return [0, 0.09, 0.18, 0.27].map((at) => ({ kind: 'noise' as const, at, dur: 0.05, gain: 0.35, band: 900 }));
    case 'plink':
      return [{ kind: 'tone', at: 0, dur: 0.12, gain: 0.3, from: 1760, to: 1500, wave: 'sine' }, { kind: 'tone', at: 0.1, dur: 0.25, gain: 0.2, from: 1175, to: 1100, wave: 'sine' }];
    case 'chime': {
      const s = Math.max(1, Math.min(CHIME_NOTES.length, Math.floor(step)));
      const note = CHIME_NOTES[s - 1];
      return [
        { kind: 'tone', at: 0, dur: 0.35, gain: 0.35, from: note, to: note, wave: 'sine' },
        { kind: 'tone', at: 0, dur: 0.25, gain: 0.12, from: note * 2, to: note * 2, wave: 'sine' },
      ];
    }
  }
}

export interface SoundSettings {
  music: number;
  effects: number;
  ambience: number;
  muted: boolean;
  /** Background music on or off, without touching its volume. The sound bed and effects play either way. */
  musicOn: boolean;
}

export const DEFAULT_SOUND: SoundSettings = { music: 0.5, effects: 0.8, ambience: 0.5, muted: false, musicOn: true };

const clamp01 = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback);

/** Reads saved settings; anything missing or broken falls back to the defaults. */
export function parseSettings(raw: string | null): SoundSettings {
  let o: Partial<Record<keyof SoundSettings, unknown>> = {};
  try {
    const v = raw ? JSON.parse(raw) : null;
    if (v && typeof v === 'object') o = v;
  } catch {
    // keep the defaults
  }
  return {
    music: clamp01(o.music, DEFAULT_SOUND.music),
    effects: clamp01(o.effects, DEFAULT_SOUND.effects),
    ambience: clamp01(o.ambience, DEFAULT_SOUND.ambience),
    muted: o.muted === true,
    musicOn: o.musicOn !== false,
  };
}

/** The loudness a bus plays at: silent when muted. */
export function busLevel(s: SoundSettings, bus: Bus): number {
  return s.muted || (bus === 'music' && !s.musicOn) ? 0 : s[bus];
}

const complete = (cells: number[], n: number) => {
  const seen = new Set(cells);
  return seen.size === n && cells.every((v) => v >= 1 && v <= n);
};

/**
 * Which rows and columns are full with every number once. The rule that repeats are wrong is always
 * shown to the player, so a chime here never tells them more than the grid already does.
 * Zone sums are left out on purpose: a matching sum would confirm a answer at ranks that show no mistakes.
 */
export function completedLines(grid: number[][]): { rows: boolean[]; cols: boolean[] } {
  const n = grid.length;
  return {
    rows: grid.map((row) => complete(row, n)),
    cols: grid.map((_, c) => complete(grid.map((row) => row[c]), n)),
  };
}

/** How many rows and columns the move completed (0 when none, or when it only changed a finished line). */
export function newlyCompleted(before: number[][], after: number[][]): number {
  const a = completedLines(before);
  const b = completedLines(after);
  return b.rows.filter((x, i) => x && !a.rows[i]).length + b.cols.filter((x, i) => x && !a.cols[i]).length;
}
