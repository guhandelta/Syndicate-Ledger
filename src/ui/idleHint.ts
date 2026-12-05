import { nextStep } from '../engine/logic';
import type { Lead } from '../game/caseTypes';
import { wrongDigit } from '../engine/cipher';
import { wrongPair } from '../engine/network';
import { wrongSpot } from '../engine/stakeout';
import { wrongMoment } from '../engine/timeline';
import { chainOf, checkLead, clockOn, gridOf, hoursLeft, leadCost, leadName as nameOf, leadStatus, mainLeads, cipherOf, stakeoutOf, networkOf, puzzleOf, timelineOf, type Game } from '../game/state';
import { at as when, gridLabels, t, type Tone } from '../game/text';
import type { Town } from '../town/townTypes';
import { findWrong } from './puzzleHelpers';

/** After this long with no key, click or tap, a nudge pops up in the corner. */
export const IDLE_MS = 5 * 60 * 1000;

export interface IdleHint {
  /** Where the player is, in a few words. */
  where: string;
  /** What to do next, in one or two sentences. Points the way, never gives an answer away. */
  todo: string;
  /** Everything the player can do on this screen, one short line each. */
  can: string[];
}

export interface IdleContext {
  game: Game | null;
  screen: 'title' | 'intro' | 'board' | 'town' | 'puzzle' | 'accuse' | 'verdict' | 'lost';
  leadId: string | null;
  town: Town | null;
  /** A dialog is waiting for an answer. */
  dialog: boolean;
  tone: Tone;
}

/** What the player can do right now and what they should do next, for the screen they are on. */
export function idleHint(ctx: IdleContext): IdleHint {
  return { ...whatToDo(ctx), can: canDo(ctx) };
}

/** Everything possible on this screen, so a player who is lost can see their options. */
function canDo(ctx: IdleContext): string[] {
  const g = ctx.game;
  if (ctx.dialog) return ['Read the message, then press one of its buttons.'];
  if (!g || ctx.screen === 'title') {
    return ['Pick a rank: Junior is the gentlest, Chief the hardest.', 'Open the case, or press Continue if you have a saved one.', 'Read How to play, or press ? for full help.'];
  }
  switch (ctx.screen) {
    case 'intro':
      return ['Read what happened.', 'Go to the evidence board to start investigating.'];
    case 'board':
      return [
        'Open a lead with Work this lead. Locked leads open once the ones before them are solved.',
        'Read your case notes and rumors for what you have proven and what is coming.',
        'Check the People cards: each shows how far you can trust them.',
        ...(ctx.town ? ['Walk the town (PC) to open leads from its doors.'] : []),
        'Make an accusation when the facts point to someone.',
      ];
    case 'town':
      return ['Walk with WASD or the arrow keys, Shift to run.', 'Press E near a person to talk, or at a door to open its lead.', 'Drag with the mouse to look around and roll the wheel to zoom. C changes camera, B opens the case board.', 'The Harbor police desk is where you make your accusation.'];
    case 'puzzle': {
      const lp = ctx.leadId ? g.s.leads[ctx.leadId] : null;
      if (lp?.solved) return ['Read the fact this lead proved.', 'Go back and pick the next lead.'];
      return [
        'Click a cell, then a number. Arrow keys and 1–9 work too.',
        'Erase, Notes (pencil marks, key P), Undo and Redo are under the grid.',
        'Mark each witness statement True or Lie.',
        'Call an ally with a favor: Kavya lists what a zone can hold, Devaraj explains the next step, Lin reveals a cell, Cole checks a statement.',
        'Close this lead when the grid is full and every statement is marked.',
      ];
    }
    case 'accuse':
      return ['Pick who you think is behind it.', 'Then tick the leads whose facts prove it: a right name with weak proof is refused.', 'Go back to the board if you are not ready.'];
    default:
      return ['Read how your case ended.', 'Start over from the menu (☰) to try another rank or ending.'];
  }
}

function whatToDo(ctx: IdleContext): Omit<IdleHint, 'can'> {
  const { game: g, screen, tone } = ctx;
  const kid = tone === 'friendly';
  if (ctx.dialog) return { where: 'A message is waiting', todo: 'Read it, then pick one of its buttons to carry on.' };
  if (!g || screen === 'title') {
    return { where: 'The start screen', todo: 'Pick a rank (Junior is the gentlest), then press Open the case. Press ? any time for help.' };
  }
  if (screen === 'intro') return { where: 'The case briefing', todo: 'Read what happened, then go on to the evidence board to pick your first lead.' };
  if (screen === 'lost') return { where: 'The case is lost', todo: 'The investigation is over and your notes are gone. Start over from the menu (☰) to try again.' };
  if (screen === 'verdict') return { where: 'The case is closed', todo: 'Read your ending. Start over from the menu (☰) to try another rank or chase a different ending.' };

  const leadName = (l: Lead) => t(nameOf(g.cf, l.id), tone);
  const door = (l: Lead) => ctx.town?.doors.find((d) => d.lead === l.id)?.label;
  const started = g.cf.leads.find((l) => !l.stageOf && leadStatus(g, l.id) === 'started');
  const open = g.cf.leads.filter((l) => !l.stageOf && leadStatus(g, l.id) === 'open');
  const allSolved = mainLeads(g.cf).every((l) => g.s.leads[l.id].solved);

  if (screen === 'accuse') {
    return allSolved
      ? { where: 'The accusation', todo: 'Every lead is solved. Pick who the facts point to, then tick the leads that prove it.' }
      : { where: 'The accusation', todo: 'Some leads are still unsolved, so you may be accusing too early. Go back and solve them first unless the clock is about to run out.' };
  }

  if (screen === 'puzzle' && ctx.leadId) {
    const lead = g.cf.leads.find((l) => l.id === ctx.leadId)!;
    const lp = g.s.leads[lead.id];
    const where = `Working ${leadName(lead)}`;
    if (lp.solved) return { where, todo: 'This lead is solved. Go back to pick the next one.' };
    const state = checkLead(g, lead.id);
    if (puzzleOf(g, lead.id).type === 'decode') return { where, todo: 'Read each exhibit, apply the rule it gives you, and type the one answer, or shade the grid if there is one. Nothing here is a guess.' };
    if (puzzleOf(g, lead.id).type === 'stakeout' && (state === 'grid-incomplete' || state === 'grid-wrong')) {
      if (wrongSpot(stakeoutOf(g, lead.id), lp.spots!) >= 0)
        return { where, todo: 'One of your watchers is on the wrong square. Test each against what the witnesses say, or call your partner for a pointer.' };
      return { where, todo: 'Put one watcher in every district, never in the same row or column, never on touching squares. Start with the smallest district, then use what the witnesses say about rows and columns.' };
    }
    if (state === 'marks-incomplete' && puzzleOf(g, lead.id).type === 'stakeout') {
      return { where, todo: 'Your map is complete. Now test each statement against it and mark it True or Lie.' };
    }
    if (puzzleOf(g, lead.id).type === 'cipher' && (state === 'grid-incomplete' || state === 'grid-wrong')) {
      if (wrongDigit(cipherOf(g, lead.id), lp.digits!) >= 0)
        return { where, todo: 'One of your digits is wrong. Test each against what the witnesses say, or call your partner for a pointer.' };
      return { where, todo: 'Fill every place of the code. Every digit is different. Start with what the witnesses say about one digit alone, then use the bigger-than and adds-up clues.' };
    }
    if (state === 'marks-incomplete' && puzzleOf(g, lead.id).type === 'cipher') {
      return { where, todo: 'Your code is complete. Now test each statement against it and mark it True or Lie.' };
    }
    if (puzzleOf(g, lead.id).type === 'network' && (state === 'grid-incomplete' || state === 'grid-wrong')) {
      if (wrongPair(networkOf(g, lead.id), lp.links!))
        return { where, todo: 'One of your pairs is decided the wrong way. Test each against what the witnesses say, or call your partner for a pointer.' };
      return { where, todo: 'Decide every pair as in contact or never in contact. Use the contact counts: when a person has all their contacts found, they are never in contact with anyone else.' };
    }
    if (state === 'marks-incomplete' && puzzleOf(g, lead.id).type === 'network') {
      return { where, todo: 'Your network is complete. Now test each statement against it and mark it True or Lie.' };
    }
    if (puzzleOf(g, lead.id).type === 'timeline' && (state === 'grid-incomplete' || state === 'grid-wrong')) {
      if (wrongMoment(timelineOf(g, lead.id), lp.order!) >= 0)
        return { where, todo: 'One of your moments is at the wrong time. Test each one against what the witnesses say, or call your partner for a pointer.' };
      return { where, todo: 'Every moment goes at a different time. Start with what the witnesses agree on: what came before what, and what came right after.' };
    }
    if (state === 'marks-incomplete' && puzzleOf(g, lead.id).type === 'timeline') {
      return { where, todo: 'Your timeline is complete. Now test each statement against it and mark it True or Lie.' };
    }
    const p = gridOf(g, lead.id);
    const L = gridLabels(g.cf, lead, p.size, tone);
    if (state === 'grid-incomplete' || state === 'grid-wrong') {
      if (findWrong(p, lp.grid)) {
        return { where, todo: 'One of your numbers doesn’t fit the case. Look for it, use Check my grid if you have it, or call your partner for a pointer.' };
      }
      const step = nextStep(p, p.truth, lp.grid.map((row) => row.slice()));
      if (step) {
        const [r, c] = step.cell;
        return { where, todo: `Look at ${L.people[c]} ${when(L.times[r])}: only one ${lead.type === 'ledger' ? (kid ? 'number' : 'amount') : 'room'} can go there. ${step.reason}` };
      }
      return { where, todo: 'Each number appears once in every row and column. Start with the row or column that has the most numbers filled in.' };
    }
    if (state === 'marks-incomplete') {
      return { where, todo: 'Your grid is complete. Now test each statement against it and mark it True or Lie.' };
    }
    if (state === 'marks-wrong') {
      return { where, todo: 'Read each statement again and check it against the grid: one of your True or Lie marks is off.' };
    }
    return { where, todo: 'Everything is filled in. Press Close this lead.' };
  }

  // board or town: which lead to work next
  const inTown = screen === 'town';
  const where = inTown ? 'Walking the town' : 'The evidence board';
  if (started) {
    return { where, todo: inTown ? `Go back into ${door(started) ?? leadName(started)} to finish ${leadName(started)}.` : `Finish ${leadName(started)}: press Keep working on its card.` };
  }
  if (open.length) {
    const next = open[0];
    const others = open.length > 1 ? ` You could also open ${open.slice(1).map(leadName).join(' or ')}.` : '';
    const time = clockOn(g) && hoursLeft(g) < leadCost(g, chainOf(g.cf, next.id)[0].id) ? ' You are short on time, so you may need to make your accusation instead.' : '';
    return {
      where,
      todo: inTown
        ? `Walk to ${door(next) ?? 'the glowing door'} and press E to open ${leadName(next)}.${others}${time}`
        : `Open ${leadName(next)} with Work this lead.${others}${time}`,
    };
  }
  if (allSolved) {
    return { where, todo: inTown ? 'Every lead is solved. Walk to the Harbor police desk and press E to make your accusation.' : 'Every lead is solved. Press Make an accusation.' };
  }
  return { where, todo: 'No lead can be opened right now. Check your case notes, then make your accusation.' };
}
