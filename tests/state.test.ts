import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import type { CaseFile, GridBook } from '../src/game/caseTypes';
import {
  accuse, accusedPeople, accuseStatus, addFlag, buyTip, canAccuse, canStillWin, caseOver, checkLead, clockOn, dayLabel, evidenceLeads, failedTries,
  fireEvents, gapCells, healSave, hoursLeft, leadCost, leadOpen, mainLeads, newGame, proofHolds, proofProblems, gridOf as puzzleOf, recoverSpeaker, refusing, rules, solveLead, spendFavors,
  shownLeads, spendHours, stars, startLead, submitAccusation, timeUp, totalHours, triesLeft, trustOf,
} from '../src/game/state';
import { caseForRank, emptyProgress, recordMarks } from '../src/game/rankStory';
import { book } from './caseBook';

const cf0: CaseFile = JSON.parse(readFileSync('cases/case-01-harbor-ledger.json', 'utf8'));
const clone = (): CaseFile => JSON.parse(JSON.stringify(cf0));
const fresh = (preset: 'junior' | 'detective' | 'inspector' | 'chief' = 'inspector', cf = cf0) => newGame(cf, book, preset);

function fill(g: ReturnType<typeof fresh>, id: string, marks = true) {
  const any = g.book[`${id}:${g.s.preset}`];
  if (any.type === 'decode') {
    g.s.leads[id].typed = any.answer;
    return;
  }
  const p = puzzleOf(g, id);
  const lp = g.s.leads[id];
  lp.grid = p.solution.map((r) => r.slice());
  if (marks) lp.marks = p.truth.map((t) => (t ? 'true' : 'lie'));
}
/** Solves a lead, first solving whatever opens it (a main lead, or the extras before it in a trail). */
function solveChain(g: ReturnType<typeof fresh>, story: CaseFile, id: string) {
  const lead = story.leads.find((l) => l.id === id)!;
  for (const open of [...lead.opensAfter, ...(lead.side?.opensOn ?? [])]) if (!g.s.leads[open].solved && !g.s.flags.includes(open)) solveChain(g, story, open);
  solve(g, id);
}
function solve(g: ReturnType<typeof fresh>, id: string) {
  startLead(g, id);
  fill(g, id);
  solveLead(g, id);
}

describe('clock and days', () => {
  it('counts hours and days, and has no clock at Junior', () => {
    const g = fresh('inspector');
    expect(clockOn(g)).toBe(true);
    expect(totalHours(g)).toBe(12);
    expect(dayLabel(g)).toBe('Day 1');
    spendHours(g, 5);
    expect(dayLabel(g)).toBe('Day 2');
    expect(hoursLeft(g)).toBe(7);
    spendHours(g, 100);
    expect(dayLabel(g)).toBe('Day 3');
    expect(hoursLeft(g)).toBe(0);
    expect(timeUp(g)).toBe(true);
    const j = fresh('junior');
    expect(clockOn(j)).toBe(false);
    expect(spendHours(j, 5)).toEqual([]);
    expect(j.s.hoursUsed).toBe(0);
    expect(timeUp(j)).toBe(false);
    expect(rules(j).size).toBe(4);
  });

  it('opens leads in order and prices them', () => {
    const g = fresh();
    expect(leadOpen(g, 'L1')).toBe(true);
    expect(leadOpen(g, 'L4')).toBe(false);
    expect(leadCost(g, 'L1')).toBe(2);
    g.s.leads.L1.extraCost = 1;
    expect(leadCost(g, 'L1')).toBe(3);
  });

  it('starts a lead once, refuses it without enough time', () => {
    const g = fresh();
    expect(startLead(g, 'L1')).toEqual([]);
    expect(startLead(g, 'L1')).toEqual([]);
    expect(g.s.hoursUsed).toBe(2);
    g.s.hoursUsed = 11;
    expect(startLead(g, 'L2')).toBe('no-time');
    const j = fresh('junior');
    j.s.hoursUsed = 999;
    expect(startLead(j, 'L1')).toEqual([]);
  });
});

describe('events', () => {
  it('fires once, honours flags and solved leads, and skips started leads', () => {
    const g = fresh();
    g.s.hoursUsed = 4;
    expect(fireEvents(g).map((e) => e.id)).toEqual(['nevethitha-leaves']);
    expect(fireEvents(g)).toEqual([]);
    expect(g.s.leads.L2.missingSpeakers).toEqual(['nevethitha']);

    const started = fresh();
    startLead(started, 'L2');
    started.s.hoursUsed = 4;
    expect(fireEvents(started)).toEqual([]);

    const solved = fresh();
    solve(solved, 'L2');
    solved.s.hoursUsed = 4;
    expect(fireEvents(solved)).toEqual([]);

    const noFlag = fresh();
    noFlag.s.hoursUsed = 8;
    expect(fireEvents(noFlag).map((e) => e.id)).not.toContain('warehouse-burns');
    const flagged = fresh();
    addFlag(flagged, 'tip-trap');
    flagged.s.hoursUsed = 8;
    expect(fireEvents(flagged).map((e) => e.id)).toContain('warehouse-burns');
    expect(flagged.s.leads.L4.extraCost).toBe(1);
    flagged.s.hoursUsed = 12;
    expect(fireEvents(flagged).map((e) => e.id)).toContain('ship-sails');
  });

  it('shows the cells that keep a lead solvable when Nevethitha leaves, and nothing when already unique', () => {
    const g = fresh('junior');
    g.s.leads.L2.missingSpeakers = ['nevethitha'];
    expect(gapCells(g, 'L2').length).toBeGreaterThan(0);
    // with everyone still there the statements alone settle the grid, so nothing needs showing
    expect(gapCells(fresh('inspector'), 'L2')).toEqual([]);
  });

  it('accounts for cells already shown when finding the gap', () => {
    const g = fresh('junior');
    const p = puzzleOf(g, 'L2');
    g.s.leads.L2.missingSpeakers = ['nevethitha'];
    g.s.leads.L2.revealed = [[0, 0]];
    expect(gapCells(g, 'L2').every(([r, c]) => !(r === 0 && c === 0) && p.solution[r][c] > 0)).toBe(true);
  });

  it('lets the player track a witness down for a price', () => {
    const g = fresh();
    g.s.hoursUsed = 4;
    fireEvents(g);
    expect(recoverSpeaker(g, 'L1', 'nevethitha')).toBe('cant');
    g.s.favors = 0;
    expect(recoverSpeaker(g, 'L2', 'nevethitha')).toBe('cant');
    g.s.favors = 3;
    g.s.hoursUsed = 12;
    expect(recoverSpeaker(g, 'L2', 'nevethitha')).toBe('cant');
    g.s.hoursUsed = 4;
    expect(recoverSpeaker(g, 'L2', 'nevethitha')).toEqual([]);
    expect(g.s.leads.L2.missingSpeakers).toEqual([]);
    expect(g.s.favors).toBe(2);
    expect(g.s.hoursUsed).toBe(5);
    const events = clone().events;
    expect(events.find((e) => e.effect.type !== 'removeSpeaker')).toBeTruthy();
    const j = fresh('junior');
    j.s.favors = 1;
    expect(recoverSpeaker(j, 'L2', 'nevethitha')).toEqual([]);
    const other = fresh();
    expect(recoverSpeaker(other, 'L2', 'vex')).toBe('cant');
  });

  it('spends favors only when there are enough', () => {
    const g = fresh();
    g.s.favors = 1;
    expect(spendFavors(g, 2)).toBe(false);
    expect(spendFavors(g, 1)).toBe(true);
    expect(g.s.favors).toBe(0);
  });
});

describe('checking a lead and trust', () => {
  it('walks through every check result', () => {
    const g = fresh();
    expect(checkLead(g, 'L1')).toBe('grid-incomplete');
    fill(g, 'L1', false);
    g.s.leads.L1.grid[0][0] = (g.s.leads.L1.grid[0][0] % 4) + 1;
    expect(checkLead(g, 'L1')).toBe('grid-wrong');
    fill(g, 'L1', false);
    expect(checkLead(g, 'L1')).toBe('marks-incomplete');
    const p = puzzleOf(g, 'L1');
    g.s.leads.L1.marks = p.truth.map((t) => (t ? 'lie' : 'true'));
    expect(checkLead(g, 'L1')).toBe('marks-wrong');
    fill(g, 'L1');
    expect(checkLead(g, 'L1')).toBe('solved');
  });

  it('skips statements of witnesses who left', () => {
    const g = fresh();
    fill(g, 'L2');
    g.s.leads.L2.missingSpeakers = ['nevethitha'];
    g.s.leads.L2.marks = g.s.leads.L2.marks.map((m, i) => (puzzleOf(g, 'L2').statements[i].speaker === 'nevethitha' ? 'unknown' : m));
    expect(checkLead(g, 'L2')).toBe('solved');
  });

  it('earns a favor for exposing a liar and flags an exposed double agent', () => {
    const g = fresh();
    const before = g.s.favors;
    solve(g, 'L1');
    solve(g, 'L3');
    expect(g.s.favors).toBeGreaterThan(before);
    expect(g.s.flags).toContain('tip-exposed');
    expect(trustOf(g, 'tip')).toBe('caught');
  });

  it('reports every trust state', () => {
    const g = fresh();
    expect(trustOf(g, 'meena')).toBe('unknown');
    startLead(g, 'L1');
    expect(trustOf(g, 'meena')).toBe('unknown');
    const p = puzzleOf(g, 'L1');
    const meenaAt = p.statements.findIndex((s) => s.speaker === 'meena');
    g.s.leads.L1.marks[meenaAt] = 'lie';
    expect(trustOf(g, 'meena')).toBe('suspicious');
    fill(g, 'L1');
    solveLead(g, 'L1');
    expect(['verified', 'mistaken', 'caught']).toContain(trustOf(g, 'meena'));
    addFlag(g, 'refuses:meena');
    addFlag(g, 'refuses:meena');
    expect(trustOf(g, 'meena')).toBe('refuses');
    expect(refusing(g, 'meena')).toBe(true);
  });

  it('tells a mistaken witness from a caught liar', () => {
    const c = clone();
    const g = fresh('inspector', c);
    const meena = c.cast.find((x) => x.id === 'meena')!;
    const lead = c.leads.find((l) => l.speakers.includes('meena'))!;
    const p = puzzleOf(g, lead.id);
    const idx = p.statements.findIndex((s) => s.speaker === 'meena');
    p.truth[idx] = false;
    startLead(g, lead.id);
    g.s.leads[lead.id].solved = true;
    meena.reliability = 'mistaken';
    expect(trustOf(g, 'meena')).toBe('mistaken');
    meena.reliability = 'liar';
    expect(trustOf(g, 'meena')).toBe('caught');
    p.truth[idx] = true;
  });
});

describe('buying a tip', () => {
  it('sells one true statement, costing a favor and an hour', () => {
    const g = fresh();
    g.s.favors = 2;
    startLead(g, 'L1');
    const claim = buyTip(g, 'L1', 'tip');
    expect(claim).not.toBe('cant');
    expect(g.s.favors).toBe(1);
    expect(g.s.leads.L1.paidTips).toHaveLength(1);
  });

  it('refuses when exposed, broke, out of time, or out of claims', () => {
    const exposed = fresh();
    addFlag(exposed, 'tip-exposed');
    expect(buyTip(exposed, 'L1', 'tip')).toBe('cant');
    const poor = fresh();
    poor.s.favors = 0;
    expect(buyTip(poor, 'L1', 'tip')).toBe('cant');
    const late = fresh();
    late.s.hoursUsed = 12;
    expect(buyTip(late, 'L1', 'tip')).toBe('cant');
    const j = fresh('junior');
    j.s.hoursUsed = 99;
    expect(buyTip(j, 'L1', 'tip')).not.toBe('cant');
  });
});

describe('accusations', () => {
  const solved = (preset: 'junior' | 'inspector' = 'inspector') => {
    const g = fresh(preset);
    for (const id of ['L1', 'L2', 'L3', 'L4']) solve(g, id);
    return g;
  };

  it('says which facts do not count and whether the proof has gaps', () => {
    const g = solved();
    expect(proofProblems(g, 'crane', ['L3', 'L4'])).toEqual({ wrong: [], incomplete: false });
    expect(proofProblems(g, 'crane', ['L3', 'L4', 'L1'])).toEqual({ wrong: ['L1'], incomplete: false });
    expect(proofProblems(g, 'crane', ['L3'])).toEqual({ wrong: [], incomplete: true });
    expect(proofProblems(g, 'kane', ['LX'])).toEqual({ wrong: ['LX'], incomplete: true });
  });

  it('accepts only complete proof that points at the person', () => {
    const g = solved();
    expect(proofHolds(g, 'kane', ['L1'])).toBe(false);
    expect(proofHolds(g, 'crane', ['L3'])).toBe(false);
    expect(proofHolds(g, 'crane', ['L3', 'L4', 'L1'])).toBe(false);
    expect(proofHolds(g, 'crane', ['L3', 'L4', 'LX'])).toBe(false);
    expect(proofHolds(g, 'crane', ['L3', 'L4'])).toBe(true);
    g.s.leads.L3.solved = false;
    expect(proofHolds(g, 'crane', ['L3', 'L4'])).toBe(false);
  });

  it('lets the object handed over from the rank below stand as proof, only for who it points at', () => {
    const g = fresh('detective', caseForRank(cf0, 'detective'));
    for (const id of ['L1', 'L2', 'L3', 'L4']) solve(g, id);
    // the plate is part of what convicts Crane here, so the two leads alone are not enough
    expect(proofHolds(g, 'crane', ['L3', 'L4'])).toBe(false);
    expect(proofHolds(g, 'crane', ['L3', 'L4', 'carried:junior'])).toBe(true);
    // it does not point at Vex, and a rank that is handed no such object has nothing to lean on
    expect(proofHolds(g, 'vex', ['L2', 'carried:junior'])).toBe(false);
    expect(proofHolds(g, 'crane', ['L3', 'L4', 'carried:detective'])).toBe(false);
    expect(proofHolds(fresh('junior'), 'crane', ['L3', 'L4', 'carried:junior'])).toBe(false);
  });

  it("a decode lead can expose a double agent: solving Detective's L3 sets tip-exposed", () => {
    const g = fresh('detective', caseForRank(cf0, 'detective'));
    expect(g.s.flags).not.toContain('tip-exposed');
    solve(g, 'L3');
    expect(g.s.flags).toContain('tip-exposed');
  });

  it("Inspector's own leads expose Tip too: solving I3 sets tip-exposed, and the full bust needs I4", () => {
    const g = fresh('inspector', caseForRank(cf0, 'inspector'));
    expect(g.s.flags).not.toContain('tip-exposed');
    solve(g, 'I1');
    solve(g, 'I2');
    solve(g, 'I3');
    expect(g.s.flags).toContain('tip-exposed');
  });

  it('lists the proven facts', () => {
    const g = fresh();
    expect(evidenceLeads(g)).toEqual([]);
    solve(g, 'L1');
    expect(evidenceLeads(g).map((l) => l.id)).toEqual(['L1']);
  });

  it('turns an accepted accusation into an ending', () => {
    const g = solved();
    const r = submitAccusation(g, 'crane', ['L3', 'L4']);
    expect(r).toMatchObject({ kind: 'accepted' });
    expect(caseOver(g)).toBe(true);
    expect(stars(g)).toBeGreaterThan(0);
  });

  it('counts tries and people, and locks them', () => {
    const g = solved();
    expect(canAccuse(g, 'crane')).toBe(true);
    expect(submitAccusation(g, 'crane', [])).toMatchObject({ kind: 'rejected', triesLeft: 1, locked: false, refuses: false });
    expect(failedTries(g, 'crane')).toBe(1);
    expect(submitAccusation(g, 'crane', [])).toMatchObject({ kind: 'rejected', triesLeft: 0, locked: true });
    expect(accuseStatus(g, 'crane')).toBe('locked');
    expect(submitAccusation(g, 'crane', ['L3', 'L4'])).toEqual({ kind: 'blocked', why: 'locked' });
    submitAccusation(g, 'vex', []);
    submitAccusation(g, 'tip', []);
    submitAccusation(g, 'meena', []);
    expect(accusedPeople(g)).toEqual(['crane', 'vex', 'tip', 'meena']);
    expect(accuseStatus(g, 'kane')).toBe('no-room');
    expect(submitAccusation(g, 'kane', [])).toEqual({ kind: 'blocked', why: 'no-room' });
    expect(canStillWin(g)).toBe(true);
  });

  it('makes a wrongly accused innocent stop helping, costing an hour', () => {
    const g = solved();
    const g2 = fresh();
    g2.s.leads.L1.started = true;
    const r = submitAccusation(g2, 'kane', ['L1']);
    expect(r).toMatchObject({ refuses: true });
    expect(g2.s.leads.L2.extraCost).toBe(1);
    expect(g2.s.leads.L1.extraCost).toBe(0);
    const j = fresh('junior');
    submitAccusation(j, 'kane', []);
    expect(j.s.leads.L2.extraCost).toBe(0);
    expect(g.s.lost).toBeUndefined();
  });

  it('loses the case when time is up or nobody provable is left', () => {
    const late = fresh();
    late.s.hoursUsed = 12;
    expect(submitAccusation(late, 'crane', [])).toMatchObject({ lost: 'time' });
    expect(late.s.lost).toBe('time');
    expect(caseOver(late)).toBe(true);
    const g = solved();
    for (const p of ['vex', 'tip', 'crane']) {
      submitAccusation(g, p, []);
      submitAccusation(g, p, []);
    }
    expect(g.s.lost).toBe('limits');
    expect(canStillWin(g)).toBe(false);
  });

  it('works for a case with no proof table', () => {
    const c = clone();
    delete c.proof;
    const g = fresh('inspector', c);
    expect(proofHolds(g, 'crane', ['L3'])).toBe(false);
    expect(canStillWin(g)).toBe(false);
    expect(submitAccusation(g, 'crane', [])).toMatchObject({ kind: 'rejected', refuses: true });
  });

  it('picks the right ending', () => {
    const g = solved();
    expect(accuse(g, 'crane').id).toBe('full-bust');
    const h = fresh();
    expect(accuse(h, 'crane').id).not.toBe('full-bust');
    expect(g.s.accused).toBe('crane');
    const w = fresh();
    expect(accuse(w, 'nobody').id).toBe(cf0.endings[cf0.endings.length - 1].id);
  });

  it('falls back to the last ending when the requirements are unmet and no plain ending fits', () => {
    const c = clone();
    c.endings = c.endings.filter((e) => e.id !== 'boss-walks');
    const g = fresh('inspector', c);
    expect(accuse(g, 'crane').id).toBe(c.endings[c.endings.length - 1].id);
  });

  it('scores stars', () => {
    const g = solved();
    accuse(g, 'crane');
    expect(stars(g)).toBe(3);
    g.s.hintsUsed = 2;
    expect(stars(g)).toBe(2);
    g.s.hintsUsed = 5;
    expect(stars(g)).toBe(1);
    const second = fresh();
    second.s.endingId = cf0.endings[1].id;
    expect(stars(second)).toBe(1);
    second.s.endingId = cf0.endings[2].id;
    expect(stars(second)).toBe(0);
  });
});

describe('side leads', () => {
  const sideOf = (rank: 'junior' | 'detective' | 'inspector', id: string) => fresh(rank, caseForRank(cf0, rank)).cf.leads.find((l) => l.id === id)!;

  it('stay hidden until the player accepts the offer, then open, and are never part of the main chain', () => {
    const g = fresh('detective', caseForRank(cf0, 'detective'));
    expect(mainLeads(g.cf).map((l) => l.id)).toEqual(['L1', 'L2', 'L3', 'L4']);
    expect(shownLeads(g).map((l) => l.id)).toEqual(['L1', 'L2', 'L3', 'L4']);
    solve(g, 'L1');
    solve(g, 'L2');
    expect(leadOpen(g, 'LS1')).toBe(false);
    addFlag(g, 'kane-crates');
    expect(leadOpen(g, 'LS1')).toBe(true);
    expect(shownLeads(g).map((l) => l.id)).toContain('LS1');
    // the main chain never waits on it
    expect(g.cf.leads.filter((l) => !l.side).every((l) => !l.opensAfter.includes('LS1'))).toBe(true);
  });

  it('pay their reward on solving: hours back on a clock, favors, and nothing to the proof', () => {
    const d = fresh('detective', caseForRank(cf0, 'detective'));
    addFlag(d, 'kane-crates');
    spendHours(d, 3);
    solve(d, 'LS1');
    // 3 hours spent, 1 to work the lead, 2 paid back
    expect(sideOf('detective', 'LS1').cost).toBe(1);
    expect(d.s.hoursUsed).toBe(2);
    expect(proofProblems(d, 'crane', ['LS1']).wrong).toEqual(['LS1']);

    const i = fresh('inspector', caseForRank(cf0, 'inspector'));
    addFlag(i, 'kavya-watch');
    const before = i.s.favors;
    solve(i, 'IS1');
    expect(i.s.favors).toBe(before + 1);

    const j = fresh('junior', caseForRank(cf0, 'junior'));
    addFlag(j, 'meena-copies');
    const hours = j.s.hoursUsed;
    solve(j, 'JS1');
    expect(j.s.hoursUsed).toBe(hours);
    expect(j.s.favors).toBe(rules(j).startFavors + 1);
  });

  it('every side lead of every rank opens only through its own offer, and pays something', () => {
    for (const preset of ['junior', 'detective', 'inspector', 'chief'] as const) {
      const story = caseForRank(cf0, preset);
      for (const lead of story.leads.filter((l) => l.side)) {
        const g = fresh(preset, story);
        expect(leadOpen(g, lead.id), lead.id).toBe(false);
        const offer = story.offers.find((o) => lead.side!.opensOn.includes(o.id));
        // a trail extra opens when the main lead it hangs off is solved; every other side lead through its offer
        expect(offer || lead.side!.quiet, `${lead.id} has an offer`).toBeTruthy();
        if (offer) addFlag(g, offer.id);
        else for (const id of lead.side!.opensOn) solveChain(g, story, id);
        expect(leadOpen(g, lead.id), lead.id).toBe(true);
        const before = { favors: g.s.favors, hours: g.s.hoursUsed };
        solve(g, lead.id);
        expect(g.s.leads[lead.id].solved, lead.id).toBe(true);
        if (lead.side!.quiet) expect(lead.side!.reward, `${lead.id} pays nothing up front`).toEqual({});
        else expect(lead.side!.reward.favors || lead.side!.reward.hours, `${lead.id} pays something`).toBeTruthy();
        if (lead.side!.reward.favors) expect(g.s.favors, lead.id).toBe(before.favors + lead.side!.reward.favors);
      }
    }
  });

  it('every main lead opens a trail of extras, each opening the next, and none of them is ever in the proof or the count', () => {
    const story = caseForRank(cf0, 'detective');
    const extras = story.leads.filter((l) => l.side?.quiet);
    expect(extras.map((l) => l.id)).toEqual(['LX1', 'LX2', 'LX3', 'LX4', 'LX5', 'LX6', 'LX7', 'LX8']);
    expect(extras.map((l) => l.side!.opensOn[0])).toEqual(['L1', 'LX1', 'L2', 'LX3', 'L3', 'LX5', 'L4', 'LX7']);
    // no two puzzles of the rank are the same kind
    const kinds = story.leads.map((l) => l.decode!.variant);
    expect(new Set(kinds).size).toBe(kinds.length);
    expect(mainLeads(story).map((l) => l.id)).toEqual(['L1', 'L2', 'L3', 'L4']);
  });

  it('trail extras pay off silently: solving one sets its mark, a later line waits on that mark, and some pay nothing', () => {
    const story = caseForRank(cf0, 'detective');
    const extras = story.leads.filter((l) => l.side?.quiet);
    for (const lead of extras) {
      const g = fresh('detective', story);
      for (const id of lead.side!.opensOn) solveChain(g, story, id);
      startLead(g, lead.id);
      fill(g, lead.id);
      const before = { favors: g.s.favors, hours: g.s.hoursUsed };
      solveLead(g, lead.id);
      expect(g.s.favors, lead.id).toBe(before.favors);
      expect(g.s.hoursUsed, lead.id).toBe(before.hours);
      const flags = lead.flagsOnSolve ?? [];
      expect(flags.every((f) => g.s.flags.includes(f) && f.startsWith('mark:')), lead.id).toBe(true);
      // someone says something different once the mark is there, in this rank or the next
      for (const f of flags) {
        const said = story.cast.some((c) => (c.opinions ?? []).some((o) => o.when?.flags?.includes(f)));
        const helps = (cf0.rankStories!.inspector!.leads ?? []).some((l) => l.discount?.flag === f);
        expect(said && helps, f).toBe(true);
      }
    }
    // the red herrings set no mark, so nothing waits on them
    for (const id of ['LX1', 'LX3', 'LX5', 'LX8']) expect(extras.find((l) => l.id === id)!.flagsOnSolve, id).toBeUndefined();
  });

  it('a mark earned in Detective is kept in the case progress and makes the Inspector leads cheaper, without saying why', () => {
    const progress = recordMarks(emptyProgress(cf0), ['mark:cash-code', 'tip-exposed', 'kane-crates']);
    expect(progress.marks).toEqual(['mark:cash-code']);
    // nothing new: the same progress comes back
    expect(recordMarks(progress, ['mark:cash-code', 'something-else'])).toBe(progress);
    expect(recordMarks(progress, ['mark:berth-tag']).marks).toEqual(['mark:cash-code', 'mark:berth-tag']);
    const story = caseForRank(cf0, 'inspector');
    const plain = newGame(story, book, 'inspector');
    const helped = newGame(story, book, 'inspector', undefined, progress.marks);
    expect(helped.s.flags).toEqual(['mark:cash-code']);
    expect(leadCost(plain, 'I2')).toBe(2);
    expect(leadCost(helped, 'I2')).toBe(1);
    // only the lead the mark names gets cheaper, and never below one hour
    expect(leadCost(helped, 'I3')).toBe(leadCost(plain, 'I3'));
    helped.cf = { ...helped.cf, leads: helped.cf.leads.map((l) => (l.id === 'I2' ? { ...l, cost: 1 } : l)) };
    expect(leadCost(helped, 'I2')).toBe(1);
  });

  it('can wait on a solved lead as well as a flag', () => {
    const g = fresh('detective', caseForRank(cf0, 'detective'));
    g.cf = { ...g.cf, leads: g.cf.leads.map((l) => (l.id === 'LS1' ? { ...l, side: { ...l.side!, opensOn: ['L1', 'kane-crates'] } } : l)) };
    solve(g, 'L1');
    expect(leadOpen(g, 'LS1')).toBe(false);
    addFlag(g, 'kane-crates');
    expect(leadOpen(g, 'LS1')).toBe(true);
  });
});

describe('a save from before a lead was added', () => {
  it('gives the new leads a fresh start, leaves the rest alone, and skips a lead with no puzzle', () => {
    const story = caseForRank(cf0, 'detective');
    const g = fresh('detective', story);
    solve(g, 'L1');
    const old = JSON.parse(JSON.stringify(g.s));
    delete old.leads.LS1;
    delete old.leads.LS2;
    expect(healSave(story, g.book, old)).toEqual(['LS1', 'LS2']);
    expect(old.leads.L1.solved).toBe(true);
    expect(old.leads.LS1.solved).toBe(false);
    expect(old.leads.LS1.typed).toBe('');
    // nothing to add the second time
    expect(healSave(story, g.book, old)).toEqual([]);
    // a lead whose puzzle is missing is left out
    delete old.leads.LS2;
    const { 'LS2:detective': _gone, ...fewer } = g.book;
    expect(healSave(story, fewer, old)).toEqual([]);
    expect(old.leads.LS2).toBeUndefined();
  });
});
