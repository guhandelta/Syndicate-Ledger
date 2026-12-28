import type { CaseClock } from './caseTypes';
import { getLang } from './lang';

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
  // the validator makes sure a clock has either steps or days and hoursPerDay
  return c.steps ?? c.days! * c.hoursPerDay!;
}

/** Story hours one step takes: real hours on a real clock, one "hour" on the old clock. */
export const stepHours = (c: CaseClock): number => c.stepHours ?? 1;

/** Hours counted from midnight before Day 1 at a step: 18 is 6 PM on Day 1, 34 is 10 AM on Day 2. Real clocks only. */
export const hourAt = (c: CaseClock, step: number): number => c.start! + step * stepHours(c);

/** The day (from 1) a step falls on. */
export function dayAt(c: CaseClock, step: number): number {
  if (realClock(c)) return Math.floor(hourAt(c, step) / 24) + 1;
  return Math.min(c.days!, Math.floor(step / c.hoursPerDay!) + 1);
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
  const mins = mm ? `:${String(mm).padStart(2, '0')}` : '';
  // Tamil says the part of the day first, then the hour: "இரவு 10 மணி", "காலை 6:30".
  if (getLang() === 'ta') return `${tamilPart(hh)} ${twelve}${mins || ' மணி'}`;
  return `${twelve}${mins} ${hh < 12 ? 'AM' : 'PM'}`;
}

/** The Tamil word for the part of the day an hour falls in, as a clock time is said. */
function tamilPart(h: number): string {
  if (h < 4) return 'நள்ளிரவு';
  if (h < 6) return 'அதிகாலை';
  if (h < 12) return 'காலை';
  if (h < 16) return 'மதியம்';
  if (h < 19) return 'மாலை';
  return 'இரவு';
}

/** Where the clock is at a step: "Day 2 · 10 AM" on a real clock, "Day 2" on the old one. */
export function timeLabel(c: CaseClock, step: number): string {
  const day = `${getLang() === 'ta' ? 'நாள்' : 'Day'} ${dayAt(c, step)}`;
  return realClock(c) ? `${day} · ${clockWords(hourAt(c, step))}` : day;
}

/** A span of steps in story hours, as words: "8 hours", "1 hour". */
export function spanWords(c: CaseClock, steps: number): string {
  const h = steps * stepHours(c);
  if (getLang() === 'ta') return `${h} மணிநேரம்`;
  return `${h} ${h === 1 ? 'hour' : 'hours'}`;
}

/** A span of steps in story hours, short: "8 h". */
export const spanShort = (c: CaseClock, steps: number): string => `${steps * stepHours(c)} ${getLang() === 'ta' ? 'ம.நே.' : 'h'}`;

/** When the case ends, as words: "dusk on Day 3" when it ends at 6 PM, else "2 AM on Day 4". Real clocks only. */
export function endWords(c: CaseClock, totalSteps: number): string {
  const hour = hourAt(c, totalSteps);
  const day = Math.floor(hour / 24) + 1;
  const h = ((hour % 24) + 24) % 24;
  if (getLang() === 'ta') return `நாள் ${day} ${h === 18 ? 'அந்தி' : clockWords(h)}`;
  return `${h === 18 ? 'dusk' : clockWords(h)} on Day ${day}`;
}

/** Hours of the day (0 to 24) as ranges from..to, the end not included. A range that ends before it starts runs past midnight: [22, 6] is 10 PM to 6 AM. */
export type HourRange = [from: number, to: number];

/** The hour of the day (0 up to 24) of an hour counted on from the first day, so 34 is 10 AM. */
export const hourOfDay = (hour: number) => ((hour % 24) + 24) % 24;

/** Is the hour inside any of the ranges? A range that ends before it starts runs past midnight. */
export function inHours(hour: number, ranges: HourRange[]): boolean {
  const h = hourOfDay(hour);
  return ranges.some(([from, to]) => (from < to ? h >= from && h < to : h >= from || h < to));
}

/** The ranges as the board says them: "6 PM to 10 AM", "2 PM to 6 PM and 10 PM to 6 AM". */
export const rangesWords = (ranges: HourRange[]): string =>
  getLang() === 'ta'
    ? ranges.map(([from, to]) => `${clockWords(from)} முதல் ${clockWords(to)} வரை`).join(', ')
    : ranges.map(([from, to]) => `${clockWords(from)} to ${clockWords(to)}`).join(' and ');

/**
 * How many steps from the step given until the hour falls inside the ranges, 0 when it does now, or null when it never
 * does within `limit` steps (the steps left in the case).
 */
export function stepsUntilIn(c: CaseClock, step: number, ranges: HourRange[], limit: number): number | null {
  for (let k = 0; k <= limit; k++) if (inHours(hourAt(c, step + k), ranges)) return k;
  return null;
}

/** Where the hands of a clock face stand at an hour of the day, as turns from 12 o'clock going clockwise (0 up to 1). */
export function handTurns(hour: number): { hour: number; minute: number } {
  const h = hourOfDay(hour);
  return { hour: (h % 12) / 12, minute: h % 1 };
}
