import { describe, expect, it } from 'vitest';
import { clockSteps, clockWords, dayAt, endWords, handTurns, hourAt, hourOfDay, inHours, partOfDay, rangesWords, stepsUntilIn, spanShort, spanWords, timeLabel } from '../src/game/clock';

const real = { start: 18, stepHours: 4, steps: 12 };
const old = { days: 3, hoursPerDay: 4 };

describe('the case clock', () => {
  it('turns steps into days and hours on a time-of-day clock', () => {
    expect(clockSteps(real)).toBe(12);
    expect(hourAt(real, 0)).toBe(18);
    expect(timeLabel(real, 0)).toBe('Day 1 · 6 PM');
    expect(timeLabel(real, 1)).toBe('Day 1 · 10 PM');
    expect(timeLabel(real, 2)).toBe('Day 2 · 2 AM');
    expect(timeLabel(real, 4)).toBe('Day 2 · 10 AM');
    expect(timeLabel(real, 8)).toBe('Day 3 · 2 AM');
    expect(timeLabel(real, 12)).toBe('Day 3 · 6 PM');
    expect(endWords(real, 12)).toBe('dusk on Day 3');
    // Detective's two extra steps: the fogged-in ship takes the 2 AM tide
    expect(endWords(real, 14)).toBe('2 AM on Day 4');
    expect(spanWords(real, 2)).toBe('8 hours');
    expect(spanShort(real, 1)).toBe('4 h');
  });

  it('keeps the old abstract clock as it was', () => {
    expect(clockSteps(old)).toBe(12);
    expect(dayAt(old, 0)).toBe(1);
    expect(dayAt(old, 5)).toBe(2);
    expect(dayAt(old, 100)).toBe(3);
    expect(timeLabel(old, 5)).toBe('Day 2');
    expect(spanWords(old, 1)).toBe('1 hour');
    expect(spanShort(old, 2)).toBe('2 h');
  });

  it('names the parts of the day and the hours', () => {
    expect(partOfDay(6)).toBe('morning');
    expect(partOfDay(10)).toBe('day');
    expect(partOfDay(18)).toBe('evening');
    expect(partOfDay(22)).toBe('night');
    expect(partOfDay(26)).toBe('night');
    expect(partOfDay(30)).toBe('morning');
    expect(clockWords(0)).toBe('12 AM');
    expect(clockWords(12)).toBe('12 PM');
    expect(clockWords(14.5)).toBe('2:30 PM');
    // a minute that rounds up to the next hour
    expect(clockWords(23.999)).toBe('12 AM');
    expect(clockWords(9.9999)).toBe('10 AM');
  });
});

describe('hour ranges', () => {
  it('knows which hours are inside, including past midnight', () => {
    expect(hourOfDay(34)).toBe(10);
    expect(hourOfDay(-2)).toBe(22);
    expect(inHours(10, [[9, 19]])).toBe(true);
    expect(inHours(19, [[9, 19]])).toBe(false);
    expect(inHours(26, [[22, 6]])).toBe(true);
    expect(inHours(14, [[22, 6]])).toBe(false);
    expect(rangesWords([[18, 14], [22, 6]])).toBe('6 PM to 2 PM and 10 PM to 6 AM');
  });

  it('counts the steps until the clock is inside a range', () => {
    expect(stepsUntilIn(real, 0, [[18, 24]], 12)).toBe(0);
    expect(stepsUntilIn(real, 0, [[22, 6]], 12)).toBe(1);
    expect(stepsUntilIn(real, 4, [[22, 6]], 12)).toBe(3);
    expect(stepsUntilIn(real, 4, [[22, 6]], 2)).toBeNull();
  });
});

describe('clock hands', () => {
  it('turns the hands with the hour of the day', () => {
    expect(handTurns(18)).toEqual({ hour: 0.5, minute: 0 });
    expect(handTurns(0)).toEqual({ hour: 0, minute: 0 });
    expect(handTurns(34)).toEqual({ hour: 10 / 12, minute: 0 });
    expect(handTurns(15.5).minute).toBe(0.5);
  });
});
