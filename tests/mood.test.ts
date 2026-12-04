import { describe, expect, it } from 'vitest';
import { isDaylight, MUSIC, moodFor, nextPluck, noteHz, PRESSURE_HOURS, SCALE, type MoodInput } from '../src/ui/mood';

const base: MoodInput = { screen: 'town', hour: 34, hoursLeft: 30, rainy: true, junior: false };

describe('mood', () => {
  it('daylight follows the story hour', () => {
    expect(isDaylight(undefined)).toBe(true);
    expect(isDaylight(10)).toBe(true);
    expect(isDaylight(18)).toBe(false);
    expect(isDaylight(5)).toBe(false);
    expect(isDaylight(34)).toBe(true); // 10 AM on Day 2
    expect(isDaylight(-6)).toBe(false); // 6 PM the day before
  });

  it('the town is bright by day and dark, with rain, by night', () => {
    expect(moodFor(base)).toMatchObject({ music: 'harbor-day', bed: { gulls: 0.6, rain: 0 }, pressure: false });
    const night = moodFor({ ...base, hour: 22 });
    expect(night).toMatchObject({ music: 'harbor-night', bed: { gulls: 0, rain: 0.5 } });
    expect(moodFor({ ...base, hour: 22, rainy: false }).bed.rain).toBe(0);
  });

  it('Junior is always bright, never rainy, never ticking', () => {
    const j = moodFor({ ...base, hour: 22, hoursLeft: 1, junior: true });
    expect(j).toMatchObject({ music: 'harbor-day', pressure: false, bright: true });
    expect(j.bed.rain).toBe(0);
    expect(moodFor({ ...base, screen: 'puzzle', hour: 22, junior: true }).bed.rain).toBe(0);
  });

  it('puzzles and the board get the quiet desk mood', () => {
    expect(moodFor({ ...base, screen: 'puzzle' })).toMatchObject({ music: 'desk', bed: { gulls: 0, rain: 0 } });
    expect(moodFor({ ...base, screen: 'board', hour: 22 }).bed.rain).toBe(0.2);
    expect(moodFor({ ...base, screen: 'puzzle', hour: 22, rainy: false }).bed.rain).toBe(0);
  });

  it('the ticking starts eight story hours before the sailing, and only while playing', () => {
    expect(moodFor({ ...base, hoursLeft: PRESSURE_HOURS + 4 }).pressure).toBe(false);
    expect(moodFor({ ...base, hoursLeft: PRESSURE_HOURS }).pressure).toBe(true);
    expect(moodFor({ ...base, screen: 'puzzle', hoursLeft: 0 }).pressure).toBe(true);
    expect(moodFor({ ...base, hoursLeft: undefined }).pressure).toBe(false);
    expect(moodFor({ ...base, screen: 'title', hoursLeft: 1 }).pressure).toBe(false);
    expect(moodFor({ ...base, screen: 'verdict', hoursLeft: 1 })).toMatchObject({ music: 'quiet', pressure: false });
  });

  it('notes stay on the scale and the wait stays in range', () => {
    const p = MUSIC['harbor-day'];
    let seed = 7;
    const rng = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    let prev = 2;
    for (let i = 0; i < 200; i++) {
      const n = nextPluck(rng, p, prev);
      expect(n.degree).toBeGreaterThanOrEqual(0);
      expect(n.degree).toBeLessThan(SCALE.length);
      expect(p.octaves).toContain(n.octave);
      expect(n.wait).toBeGreaterThanOrEqual(p.gap[0]);
      expect(n.wait).toBeLessThanOrEqual(p.gap[1]);
      prev = n.degree;
    }
  });

  it('a bright mood plays quicker, and the ends of the scale are held', () => {
    const p = MUSIC.desk;
    const fixed = (v: number) => () => v;
    expect(nextPluck(fixed(0.99), p, 4, true).wait).toBeLessThan(nextPluck(fixed(0.99), p, 4).wait);
    expect(nextPluck(fixed(0.99), p, 4).degree).toBe(4); // a step up from the top note stays on it
    expect(nextPluck(fixed(0), p, 0).degree).toBe(0);
    expect(nextPluck(fixed(0.1), p, 2).degree).toBe(0); // the 20% leap, two steps down
  });

  it('pitches double with the octave', () => {
    expect(noteHz(220, 0, 0)).toBeCloseTo(220);
    expect(noteHz(220, 0, 1)).toBeCloseTo(440);
    expect(noteHz(220, 3, 0)).toBeCloseTo(220 * 2 ** (7 / 12));
  });
});
