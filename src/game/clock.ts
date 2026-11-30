import type { CaseClock } from './caseTypes';

/**
 * The case clock as time of day. A clock with `stepHours` is a real clock: it opens at `start` (hour of Day 1) and every
 * step the player spends is `stepHours` hours of story time. A clock without it is the old abstract budget of
 * `days` x `hoursPerDay` hours, where a step is one "hour" and nothing knows the time of day.
 */

/** The four parts of the day that shops, people and lead windows go by. */
export type PartOfDay = 'morning' | 'day' | 'evening' | 'night';

export const realClock = (c: CaseClock): boolean => !!c.stepHours;

/** How many steps the case has before it ends (before any rank's extra steps). */
export function clockSteps(c: CaseClock): number {
  if (c.steps !== undefined) return c.steps;
  return (c.days ?? 1) * (c.hoursPerDay ?? 1);
}

/** Story hours one step takes: real hours on a real clock, one "hour" on the old clock. */
export const stepHours = (c: CaseClock): number => c.stepHours ?? 1;

/** Hours counted from midnight before Day 1 at a step: 18 is 6 PM on Day 1, 34 is 10 AM on Day 2. Real clocks only. */
export const hourAt = (c: CaseClock, step: number): number => (c.start ?? 0) + step * stepHours(c);

/** The day (from 1) a step falls on. */
export function dayAt(c: CaseClock, step: number): number {
  if (realClock(c)) return Math.floor(hourAt(c, step) / 24) + 1;
  const perDay = c.hoursPerDay ?? 1;
  return Math.min(c.days ?? 1, Math.floor(step / perDay) + 1);
}

/** Morning 6 to 10, day 10 to 6 PM, evening 6 PM to 10 PM, night 10 PM to 6 AM. */
export function partOfDay(hour: number): PartOfDay {
  const h = ((hour % 24) + 24) % 24;
  if (h >= 6 && h < 10) return 'morning';
  if (h >= 10 && h < 18) return 'day';
  if (h >= 18 && h < 22) return 'evening';
  return 'night';
}

/** An hour of the day as the board says it: "6 PM", "10 AM", "12 AM", "2:30 PM". */
export function clockWords(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  const whole = Math.floor(h);
  const minutes = Math.round((h - whole) * 60);
  const hh = minutes === 60 ? (whole + 1) % 24 : whole;
  const mm = minutes === 60 ? 0 : minutes;
  const twelve = hh % 12 === 0 ? 12 : hh % 12;
  return `${twelve}${mm ? `:${String(mm).padStart(2, '0')}` : ''} ${hh < 12 ? 'AM' : 'PM'}`;
}

/** Where the clock is at a step: "Day 2 · 10 AM" on a real clock, "Day 2" on the old one. */
export function timeLabel(c: CaseClock, step: number): string {
  const day = `Day ${dayAt(c, step)}`;
  return realClock(c) ? `${day} · ${clockWords(hourAt(c, step))}` : day;
}

/** A span of steps in story hours, as words: "8 hours", "1 hour". */
export function spanWords(c: CaseClock, steps: number): string {
  const h = steps * stepHours(c);
  return `${h} ${h === 1 ? 'hour' : 'hours'}`;
}

/** A span of steps in story hours, short: "8 h". */
export const spanShort = (c: CaseClock, steps: number): string => `${steps * stepHours(c)} h`;

/** When the case ends, as words: "dusk on Day 3" when it ends at 6 PM, else "2 AM on Day 4". Real clocks only. */
export function endWords(c: CaseClock, totalSteps: number): string {
  const hour = hourAt(c, totalSteps);
  const day = Math.floor(hour / 24) + 1;
  const h = ((hour % 24) + 24) % 24;
  return `${h === 18 ? 'dusk' : clockWords(h)} on Day ${day}`;
}
