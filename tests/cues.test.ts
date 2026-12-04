import { describe, expect, it } from 'vitest';
import { busLevel, CHIME_NOTES, completedLines, DEFAULT_SOUND, newlyCompleted, parseSettings, voicesFor, type Cue } from '../src/ui/cues';

describe('cues', () => {
  const all: Cue[] = ['tick', 'ink', 'erase', 'flip', 'thud', 'chime', 'page', 'stamp', 'sting'];

  it('every cue has voices that stay short and quiet enough', () => {
    for (const cue of all) {
      const voices = voicesFor(cue);
      expect(voices.length).toBeGreaterThan(0);
      for (const v of voices) {
        expect(v.at + v.dur).toBeLessThanOrEqual(0.4);
        expect(v.gain).toBeGreaterThan(0);
        expect(v.gain).toBeLessThanOrEqual(1);
        if (v.kind === 'tone') expect(v.from).toBeGreaterThan(0);
      }
    }
  });

  it('the toy sounds are short enough not to be a nuisance', () => {
    for (const cue of ['bell', 'crank', 'plink'] as Cue[]) {
      const voices = voicesFor(cue);
      expect(voices.length).toBeGreaterThan(0);
      for (const v of voices) {
        expect(v.at + v.dur).toBeLessThanOrEqual(1);
        expect(v.gain).toBeLessThanOrEqual(1);
        if (v.kind === 'tone') expect(v.from).toBeGreaterThan(0);
      }
    }
  });

  it('the chime climbs one note per step and stops at the top', () => {
    const pitch = (step: number) => voicesFor('chime', step)[0].from!;
    expect(pitch(1)).toBe(CHIME_NOTES[0]);
    expect(pitch(2)).toBeGreaterThan(pitch(1));
    expect(pitch(3)).toBeGreaterThan(pitch(2));
    expect(pitch(99)).toBe(CHIME_NOTES[CHIME_NOTES.length - 1]);
    expect(pitch(0)).toBe(CHIME_NOTES[0]);
  });

  it('mute silences every bus', () => {
    expect(busLevel(DEFAULT_SOUND, 'effects')).toBe(DEFAULT_SOUND.effects);
    const muted = { ...DEFAULT_SOUND, muted: true };
    for (const bus of ['music', 'effects', 'ambience'] as const) expect(busLevel(muted, bus)).toBe(0);
    const noMusic = { ...DEFAULT_SOUND, musicOn: false };
    expect(busLevel(noMusic, 'music')).toBe(0);
    expect(busLevel(noMusic, 'ambience')).toBe(DEFAULT_SOUND.ambience);
    expect(busLevel(noMusic, 'effects')).toBe(DEFAULT_SOUND.effects);
  });

  it('settings load safely from anything', () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SOUND);
    expect(parseSettings('not json')).toEqual(DEFAULT_SOUND);
    expect(parseSettings('42')).toEqual(DEFAULT_SOUND);
    expect(parseSettings('{"effects":5,"music":-1,"ambience":"x","muted":true}')).toEqual({ music: 0, effects: 1, ambience: DEFAULT_SOUND.ambience, muted: true, musicOn: true });
    expect(parseSettings('{"musicOn":false}').musicOn).toBe(false);
  });

  it('finds full rows and columns with every number once', () => {
    const grid = [
      [1, 2, 3],
      [2, 3, 1],
      [3, 1, 0],
    ];
    expect(completedLines(grid)).toEqual({ rows: [true, true, false], cols: [true, true, false] });
    // a full row that repeats a number is not complete
    expect(completedLines([[1, 1], [2, 1]]).rows).toEqual([false, true]);
  });

  it('counts only the lines a move finishes', () => {
    const before = [
      [1, 2, 3],
      [2, 3, 1],
      [3, 1, 0],
    ];
    const after = [
      [1, 2, 3],
      [2, 3, 1],
      [3, 1, 2],
    ];
    expect(newlyCompleted(before, after)).toBe(2);
    expect(newlyCompleted(after, after)).toBe(0);
    expect(newlyCompleted(after, before)).toBe(0);
  });
});
