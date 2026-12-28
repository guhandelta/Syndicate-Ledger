import { clockWords, hourAt, hourOfDay, inHours, rangesWords, type HourRange } from '../game/clock';
import { clockHour, currentStep, leadTitle, endLabel, hoursLeft, hoursWords, dayLabel, shownLeads, windowState, type Game } from '../game/state';
import type { Text } from '../game/caseTypes';
import { getLang } from '../game/lang';
import { npcSpot } from './townLogic';
import type { Town } from './townTypes';

/**
 * What the harbor clock tower's timetable board says at the hour now: what is open and shut, who is away, which leads are
 * waiting on their hour (hidden windows too: the tower is where Chief learns them) and the waits the player can pick.
 */
export interface Timetable {
  /** "Day 2 · 10 AM" */
  now: string;
  /** "ship sails in 32 hours, at dusk on Day 3" */
  sails: string;
  shops: { name: string; open: boolean; change: string }[];
  /** Cast ids of the people who are away from the street now. */
  away: string[];
  leads: { id: string; title: Text; open: boolean; hours: HourRange[]; hoursWords: string; hidden: boolean; wait: number | null }[];
  /** Waits to the next hour a shut lead opens: steps and what opens then. */
  waits: { steps: number; label: string; leads: string[] }[];
}

/** When an opening or closing next changes, as the hour of the day it happens at. */
function nextChange(ranges: HourRange[], hour: number): string {
  const now = inHours(hour, ranges);
  let k = 1;
  while (k < 24 && inHours(hour + k, ranges) === now) k++;
  return clockWords(hourOfDay(hour + k));
}

/** The timetable now, or null on a case with no time-of-day clock. */
export function timetableOf(g: Game, town: Town): Timetable | null {
  const hour = clockHour(g);
  if (hour === undefined) return null;
  const shops = town.buildings
    .filter((b) => b.hours)
    .map((b) => ({ name: b.name, open: inHours(hour, b.hours!), change: nextChange(b.hours!, hour) }));
  const away = town.npcs.filter((n) => npcSpot(n, hour) === null).map((n) => n.cast);
  const leads = shownLeads(g)
    .filter((l) => !g.s.leads[l.id].solved)
    .flatMap((l) => {
      const step = currentStep(g, l.id);
      const w = step.window;
      if (!w) return [];
      const st = windowState(g, step.id);
      return [{ id: step.id, title: leadTitle(l), open: st.open, hours: w.hours, hoursWords: rangesWords(w.hours), hidden: !!w.hidden, wait: st.open ? 0 : st.wait }];
    });
  const waits: Timetable['waits'] = [];
  for (const l of leads) {
    if (!l.wait) continue;
    const found = waits.find((w) => w.steps === l.wait);
    if (found) found.leads.push(l.id);
    else waits.push({ steps: l.wait, label: clockWords(hourAt(g.cf.clock, g.s.hoursUsed + l.wait)), leads: [l.id] });
  }
  waits.sort((a, b) => a.steps - b.steps);
  return {
    now: dayLabel(g),
    sails: getLang() === 'ta' ? `கப்பல் புறப்பட இன்னும் ${hoursWords(g, hoursLeft(g))} (${endLabel(g)})` : `the ship sails in ${hoursWords(g, hoursLeft(g))}, ${endLabel(g)}`,
    shops,
    away,
    leads,
    waits,
  };
}
