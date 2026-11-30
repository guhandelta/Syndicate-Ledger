import { realClock } from './clock';
import type { CaseFile, Preset, PuzzleBook } from './caseTypes';
import { chainOf, mainLeads, newGame, startLead, totalHours, waitForWindow, windowState } from './state';

/**
 * The plain path through a rank: work the main leads in order and, whenever a lead's window is shut, wait for it to open.
 * It plays the real rules (costs, events, windows), so it proves a player who never plans, only waits, can still finish.
 */
export interface PlainPath {
  /** Did every main lead close before the clock ran out? */
  ok: boolean;
  /** Steps used when the last lead closed. */
  used: number;
  /** Steps left to accuse and to spend on informants and side leads. */
  spare: number;
  /** Steps spent only waiting for a window. */
  waited: number;
  /** Why it failed, or empty. */
  reason: string;
}

export function plainPath(story: CaseFile, book: PuzzleBook, preset: Preset): PlainPath {
  const g = newGame(story, book, preset);
  const fail = (reason: string, waited: number): PlainPath => ({ ok: false, used: g.s.hoursUsed, spare: 0, waited, reason });
  let waited = 0;
  if (!realClock(story.clock)) return { ok: true, used: 0, spare: totalHours(g), waited, reason: '' };
  for (const lead of mainLeads(story)) {
    for (const step of chainOf(story, lead.id)) {
      if (!windowState(g, step.id).open) {
        const before = g.s.hoursUsed;
        if (waitForWindow(g, step.id) === 'cant') return fail(`${step.id} never opens again before the ship sails`, waited);
        waited += g.s.hoursUsed - before;
      }
      if (startLead(g, step.id) === 'no-time') return fail(`${step.id} has no time left`, waited);
      g.s.leads[step.id].solved = true;
    }
  }
  // starting a lead is refused when its cost does not fit, so a finished path never overruns the clock
  return { ok: true, used: g.s.hoursUsed, spare: totalHours(g) - g.s.hoursUsed, waited, reason: '' };
}
