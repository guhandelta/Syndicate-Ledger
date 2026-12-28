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
import { ui } from './i18n';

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
  if (ctx.dialog) return [ui('idle.can.dialog')];
  if (!g || ctx.screen === 'title') {
    return [ui('idle.can.title1'), ui('idle.can.title2'), ui('idle.can.title3')];
  }
  switch (ctx.screen) {
    case 'intro':
      return [ui('idle.can.intro1'), ui('idle.can.intro2')];
    case 'board':
      return [
        ui('idle.can.board1'),
        ui('idle.can.board2'),
        ui('idle.can.board3'),
        ...(ctx.town ? [ui('idle.can.board4')] : []),
        ui('idle.can.board5'),
      ];
    case 'town':
      return [ui('idle.can.town1'), ui('idle.can.town2'), ui('idle.can.town3'), ui('idle.can.town4')];
    case 'puzzle': {
      const lp = ctx.leadId ? g.s.leads[ctx.leadId] : null;
      if (lp?.solved) return [ui('idle.can.solved1'), ui('idle.can.solved2')];
      return [
        ui('idle.can.puzzle1'),
        ui('idle.can.puzzle2'),
        ui('idle.can.puzzle3'),
        ui('idle.can.puzzle4'),
        ui('idle.can.puzzle5'),
      ];
    }
    case 'accuse':
      return [ui('idle.can.accuse1'), ui('idle.can.accuse2'), ui('idle.can.accuse3')];
    default:
      return [ui('idle.can.end1'), ui('idle.can.end2')];
  }
}

function whatToDo(ctx: IdleContext): Omit<IdleHint, 'can'> {
  const { game: g, screen, tone } = ctx;
  const kid = tone === 'friendly';
  if (ctx.dialog) return { where: ui('idle.w.dialog'), todo: ui('idle.t.dialog') };
  if (!g || screen === 'title') {
    return { where: ui('idle.w.title'), todo: ui('idle.t.title') };
  }
  if (screen === 'intro') return { where: ui('idle.w.intro'), todo: ui('idle.t.intro') };
  if (screen === 'lost') return { where: ui('idle.w.lost'), todo: ui('idle.t.lost') };
  if (screen === 'verdict') return { where: ui('idle.w.verdict'), todo: ui('idle.t.verdict') };

  const leadName = (l: Lead) => t(nameOf(g.cf, l.id), tone);
  const door = (l: Lead) => ctx.town?.doors.find((d) => d.lead === l.id)?.label;
  const started = g.cf.leads.find((l) => !l.stageOf && leadStatus(g, l.id) === 'started');
  const open = g.cf.leads.filter((l) => !l.stageOf && leadStatus(g, l.id) === 'open');
  const allSolved = mainLeads(g.cf).every((l) => g.s.leads[l.id].solved);

  if (screen === 'accuse') {
    return allSolved
      ? { where: ui('idle.w.accuse'), todo: ui('idle.t.accuseAll') }
      : { where: ui('idle.w.accuse'), todo: ui('idle.t.accuseEarly') };
  }

  if (screen === 'puzzle' && ctx.leadId) {
    const lead = g.cf.leads.find((l) => l.id === ctx.leadId)!;
    const lp = g.s.leads[lead.id];
    const where = ui('idle.w.working', { lead: leadName(lead) });
    if (lp.solved) return { where, todo: ui('idle.t.solved') };
    const state = checkLead(g, lead.id);
    if (puzzleOf(g, lead.id).type === 'decode') return { where, todo: ui('idle.t.decode') };
    if (puzzleOf(g, lead.id).type === 'stakeout' && (state === 'grid-incomplete' || state === 'grid-wrong')) {
      if (wrongSpot(stakeoutOf(g, lead.id), lp.spots!) >= 0)
        return { where, todo: ui('idle.t.spotWrong') };
      return { where, todo: ui('idle.t.spots') };
    }
    if (state === 'marks-incomplete' && puzzleOf(g, lead.id).type === 'stakeout') {
      return { where, todo: ui('idle.t.mapDone') };
    }
    if (puzzleOf(g, lead.id).type === 'cipher' && (state === 'grid-incomplete' || state === 'grid-wrong')) {
      if (wrongDigit(cipherOf(g, lead.id), lp.digits!) >= 0)
        return { where, todo: ui('idle.t.digitWrong') };
      return { where, todo: ui('idle.t.digits') };
    }
    if (state === 'marks-incomplete' && puzzleOf(g, lead.id).type === 'cipher') {
      return { where, todo: ui('idle.t.codeDone') };
    }
    if (puzzleOf(g, lead.id).type === 'network' && (state === 'grid-incomplete' || state === 'grid-wrong')) {
      if (wrongPair(networkOf(g, lead.id), lp.links!))
        return { where, todo: ui('idle.t.pairWrong') };
      return { where, todo: ui('idle.t.pairs') };
    }
    if (state === 'marks-incomplete' && puzzleOf(g, lead.id).type === 'network') {
      return { where, todo: ui('idle.t.netDone') };
    }
    if (puzzleOf(g, lead.id).type === 'timeline' && (state === 'grid-incomplete' || state === 'grid-wrong')) {
      if (wrongMoment(timelineOf(g, lead.id), lp.order!) >= 0)
        return { where, todo: ui('idle.t.momentWrong') };
      return { where, todo: ui('idle.t.moments') };
    }
    if (state === 'marks-incomplete' && puzzleOf(g, lead.id).type === 'timeline') {
      return { where, todo: ui('idle.t.timeDone') };
    }
    const p = gridOf(g, lead.id);
    const L = gridLabels(g.cf, lead, p.size, tone);
    if (state === 'grid-incomplete' || state === 'grid-wrong') {
      if (findWrong(p, lp.grid)) {
        return { where, todo: ui('idle.t.cellWrong') };
      }
      const step = nextStep(p, p.truth, lp.grid.map((row) => row.slice()));
      if (step) {
        const [r, c] = step.cell;
        return { where, todo: ui('idle.t.cellOnly', { who: L.people[c], when: when(L.times[r]), what: ui(lead.type === 'ledger' ? (kid ? 'idle.what.number' : 'idle.what.amount') : 'idle.what.room'), reason: step.reason }) };
      }
      return { where, todo: ui('idle.t.rows') };
    }
    if (state === 'marks-incomplete') {
      return { where, todo: ui('idle.t.gridDone') };
    }
    if (state === 'marks-wrong') {
      return { where, todo: ui('idle.t.marksWrong') };
    }
    return { where, todo: ui('idle.t.close') };
  }

  // board or town: which lead to work next
  const inTown = screen === 'town';
  const where = inTown ? ui('idle.w.town') : ui('idle.w.board');
  if (started) {
    return { where, todo: inTown ? ui('idle.t.goBack', { door: door(started) ?? leadName(started), lead: leadName(started) }) : ui('idle.t.finish', { lead: leadName(started) }) };
  }
  if (open.length) {
    const next = open[0];
    const others = open.length > 1 ? ui('idle.t.also', { list: open.slice(1).map(leadName).join(ui('idle.or')) }) : '';
    const time = clockOn(g) && hoursLeft(g) < leadCost(g, chainOf(g.cf, next.id)[0].id) ? ui('idle.t.short') : '';
    return {
      where,
      todo: inTown
        ? `${ui('idle.t.walkTo', { door: door(next) ?? ui('idle.glowing'), lead: leadName(next) })}${others}${time}`
        : `${ui('idle.t.open', { lead: leadName(next) })}${others}${time}`,
    };
  }
  if (allSolved) {
    return { where, todo: inTown ? ui('idle.t.allTown') : ui('idle.t.allBoard') };
  }
  return { where, todo: ui('idle.t.stuck') };
}
