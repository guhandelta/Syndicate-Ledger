import { setLang } from '../src/game/lang';
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import type { CaseFile, GridBook } from '../src/game/caseTypes';
import {
  accuse, accusedPeople, accuseStatus, addFlag, buyTip, canAccuse, canStillWin, windowNote, windowState, waitForWindow, caseOver, checkLead, clockHour, clockOn, dayLabel, endLabel, hoursShort, hoursWords, evidenceLeads, failedTries,
  chainOf, currentStep, saveFits, fireEvents, gapCells, headOf, healSave, hoursLeft, leadCost, leadName, leadOpen, leadStatus, mainLeads, stepOf, newGame, proofHolds, proofProblems, gridOf as puzzleOf, recoverSpeaker, refusing, rules, solveLead, spendFavors,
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
  for (const open of [...lead.opensAfter, ...(lead.side?.opensOn ?? [])]) if (story.leads.some((l) => l.id === open) && !g.s.leads[open].solved) solveChain(g, story, open);
  solve(g, id);
}
function solve(g: ReturnType<typeof fresh>, id: string) {
  startLead(g, id);
  fill(g, id);
  solveLead(g, id);
}

describe('lead windows', () => {
  const det = () => fresh('detective', caseForRank(cf0, 'detective'));

  it('opens a lead inside its window and shows when', () => {
    const g = det();
    expect(windowState(g, 'L1a')).toEqual({ open: true });
    expect(windowNote(g, 'L1a')).toBe('Open now (6 PM to 2 PM)');
    // a puzzle with no window never shuts, and neither does one on a clock that is off
    expect(windowState(g, 'L1b')).toEqual({ open: true });
    expect(windowNote(g, 'L1b')).toBe('');
    expect(windowNote(fresh('junior', caseForRank(cf0, 'junior')), 'J1')).toBe('');
  });

  it('holds a lead outside its window until it opens, and the wait runs the clock', () => {
    const g = det();
    // L4a, the cup in Warehouse 9, is for the night: 6 PM Day 1 is too early
    const st = windowState(g, 'L4a');
    expect(st).toMatchObject({ open: false, wait: 1 });
    expect(windowNote(g, 'L4a')).toBe('Opens at 10 PM (in 4 hours)');
    expect(waitForWindow(g, 'L4a')).toEqual([]);
    expect(g.s.hoursUsed).toBe(1);
    expect(windowState(g, 'L4a')).toEqual({ open: true });
    // the Fish hall shuts at 2 PM: at step 5 (2 PM Day 2) L1a would wait for the evening
    g.s.hoursUsed = 5;
    expect(windowState(g, 'L1a')).toMatchObject({ open: false, wait: 1 });
    // waiting lets the clock pass the visitor-book event on the way
    expect(waitForWindow(g, 'L1a')).toMatchObject([{ id: 'page-torn' }]);
    expect(waitForWindow(g, 'L1a')).toBe('cant');
  });

  it('keeps a hidden window off the board until the lead has been found shut', () => {
    const g = fresh('chief', caseForRank(cf0, 'chief'));
    g.s.hoursUsed = 5; // 2 PM Day 2: both night windows are shut
    expect(windowState(g, 'C2a')).toMatchObject({ open: false });
    expect(windowNote(g, 'C2a')).toBe('');
    addFlag(g, 'seen-window:C2a');
    expect(windowNote(g, 'C2a')).toBe('Opens at 10 PM (in 8 hours)');
    // C3a is not hidden: the board says so at once
    expect(windowNote(g, 'C3a')).toBe('Open now (8 AM to 6 PM)');
  });

  it('does not hold a lead that is already started, and cannot wait past the end', () => {
    const g = det();
    g.s.hoursUsed = 4; // 10 AM Day 2: the cup waits for 10 PM, 3 steps away
    expect(windowState(g, 'L4a')).toMatchObject({ open: false, wait: 3 });
    g.s.leads['L4a'].started = true;
    expect(windowState(g, 'L4a')).toEqual({ open: true });
    g.s.leads['L4a'].started = false;
    g.s.hoursUsed = 12; // dusk on Day 3: the Harbor office is locked and does not open again before the 2 AM tide
    expect(windowState(g, 'L4c')).toMatchObject({ open: false, wait: null });
    expect(windowNote(g, 'L4c')).toBe('Shut until the ship has sailed (8 AM to 6 PM)');
    expect(waitForWindow(g, 'L4c')).toBe('cant');
  });

  it('says the window in Tamil when the game is read in Tamil', () => {
    const g = det();
    setLang('ta');
    try {
      expect(windowNote(g, 'L1a')).toBe('இப்போது திறந்திருக்கிறது (மாலை 6 மணி முதல் மதியம் 2 மணி வரை)');
      expect(windowNote(g, 'L4a')).toBe('இரவு 10 மணி திறக்கும் (இன்னும் 4 மணிநேரம்)');
      g.s.hoursUsed = 12;
      expect(windowNote(g, 'L4c')).toBe('கப்பல் புறப்படும் வரை மூடியிருக்கும் (காலை 8 மணி முதல் மாலை 6 மணி வரை)');
    } finally {
      setLang('en');
    }
  });
});

describe('time events of the night and the morning', () => {
  it("Detective: Tip moves his lockbox at 10 PM on Day 2 unless L3 is started", () => {
    const g = fresh('detective', caseForRank(cf0, 'detective'));
    expect(g.s.leads['L3a'].extraCost).toBe(0);
    expect(spendHours(g, 7).map((e) => e.id)).toContain('tip-moves-box');
    expect(g.s.leads['L3a'].extraCost).toBe(1);
    // a lead already begun is never punished by its own cost
    const h = fresh('detective', caseForRank(cf0, 'detective'));
    h.s.leads['L3a'].started = true;
    spendHours(h, 7);
    expect(h.s.leads['L3a'].extraCost).toBe(0);
  });

  it('Inspector: the cup is washed and the witness takes the ferry at 6 AM on Day 3; Chief: the berth book goes to the courier', () => {
    const i = fresh('inspector', caseForRank(cf0, 'inspector'));
    const fired = spendHours(i, 9).map((e) => e.id);
    expect(fired).toEqual(expect.arrayContaining(['cup-washed', 'witness-ferry']));
    expect(i.s.leads['I2a'].extraCost).toBe(1);
    expect(i.s.leads['IS1a'].extraCost).toBe(1);
    const c = fresh('chief', caseForRank(cf0, 'chief'));
    expect(spendHours(c, 10).map((e) => e.id)).toContain('berth-book-courier');
    expect(c.s.leads['C3a'].extraCost).toBe(1);
  });
});

describe('clock and days', () => {
  it('counts hours and days, and has no clock at Junior', () => {
    const g = fresh('inspector');
    expect(clockOn(g)).toBe(true);
    expect(totalHours(g)).toBe(12);
    // Case 1 runs on time of day: 6 PM on Day 1, four hours a step, the ship sails at dusk on Day 3
    expect(dayLabel(g)).toBe('Day 1 · 6 PM');
    // the town's light follows the same clock
    expect(clockHour(g)).toBe(18);
    expect(endLabel(g)).toBe('dusk on Day 3');
    spendHours(g, 4);
    expect(dayLabel(g)).toBe('Day 2 · 10 AM');
    spendHours(g, 1);
    expect(dayLabel(g)).toBe('Day 2 · 2 PM');
    expect(hoursLeft(g)).toBe(7);
    expect(hoursWords(g, hoursLeft(g))).toBe('28 hours');
    expect(hoursShort(g, 2)).toBe('8 h');
    // the older abstract clock has no time of day, so no end hour either
    expect(endLabel({ ...g, cf: { ...g.cf, clock: { days: 3, hoursPerDay: 4 } } })).toBe('');
    spendHours(g, 100);
    expect(dayLabel(g)).toBe('Day 3 · 6 PM');
    expect(clockHour(g)).toBe(66);
    expect(hoursLeft(g)).toBe(0);
    expect(timeUp(g)).toBe(true);
    const j = fresh('junior');
    expect(clockOn(j)).toBe(false);
    // no running clock at Junior, so its town keeps its own friendly hour
    expect(clockHour(j)).toBeUndefined();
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
    expect(accusedPeople(solved())).toEqual([]);
    expect(canAccuse(g, 'crane')).toBe(true);
    // three tries in all, shared by everyone
    expect(submitAccusation(g, 'crane', [])).toMatchObject({ kind: 'rejected', triesLeft: 2, locked: false, refuses: false });
    expect(failedTries(g)).toBe(1);
    expect(submitAccusation(g, 'vex', [])).toMatchObject({ kind: 'rejected', triesLeft: 1, locked: false });
    expect(submitAccusation(g, 'crane', [])).toMatchObject({ kind: 'rejected', triesLeft: 0, locked: true });
    expect(accuseStatus(g, 'crane')).toBe('locked');
    expect(accuseStatus(g, 'vex')).toBe('locked');
    expect(submitAccusation(g, 'crane', ['L3', 'L4'])).toEqual({ kind: 'blocked', why: 'locked' });
    expect(submitAccusation(g, 'tip', [])).toEqual({ kind: 'blocked', why: 'locked' });
    expect(accusedPeople(g)).toEqual(['crane', 'vex']);
    // with the tries gone, a new person is locked out too
    expect(accuseStatus(g, 'kane')).toBe('locked');
    expect(submitAccusation(g, 'kane', [])).toEqual({ kind: 'blocked', why: 'locked' });
    // no tries left and nobody provable can be accused: the case is lost
    expect(canStillWin(g)).toBe(false);
    expect(g.s.lost).toBe('limits');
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
  const detective = () => fresh('detective', caseForRank(cf0, 'detective'));

  it('stay hidden until the player accepts the offer, then open, and are never part of the main chain', () => {
    const g = detective();
    expect(mainLeads(g.cf).map((l) => l.id)).toEqual(['L1', 'L2', 'L3', 'L4']);
    expect(shownLeads(g).map((l) => l.id)).toEqual(['L1', 'L2', 'L3', 'L4']);
    solveChain(g, g.cf, 'L2');
    expect(leadOpen(g, 'LS1a')).toBe(false);
    expect(shownLeads(g).map((l) => l.id)).not.toContain('LS1');
    addFlag(g, 'kane-crates');
    expect(leadOpen(g, 'LS1a')).toBe(true);
    expect(shownLeads(g).map((l) => l.id)).toContain('LS1');
    // the steps of a lead are never listed on their own
    expect(shownLeads(g).some((l) => l.stageOf)).toBe(false);
    // the main chain never waits on it
    expect(g.cf.leads.filter((l) => !l.side && !l.stageOf).every((l) => !l.opensAfter.includes('LS1'))).toBe(true);
  });

  it('pay their reward on solving: hours back on a clock, favors, and nothing to the proof', () => {
    const d = detective();
    d.s.sideHelps = ['LS1'];
    addFlag(d, 'kane-crates');
    spendHours(d, 3);
    solveChain(d, d.cf, 'LS1');
    // 3 hours spent, 1 to work the lead (paid at its first puzzle), 2 paid back when the whole lead is solved
    expect(d.cf.leads.find((l) => l.id === 'LS1a')!.cost).toBe(1);
    expect(d.s.hoursUsed).toBe(2);
    expect(proofProblems(d, 'crane', ['LS1']).wrong).toEqual(['LS1']);

    const i = fresh('inspector', caseForRank(cf0, 'inspector'));
    i.s.sideHelps = ['IS1'];
    addFlag(i, 'kavya-watch');
    const before = i.s.favors;
    solve(i, 'IS1');
    expect(i.s.favors).toBe(before + 1);

    const j = fresh('junior', caseForRank(cf0, 'junior'));
    j.s.sideHelps = ['JS1'];
    addFlag(j, 'meena-copies');
    const hours = j.s.hoursUsed;
    solve(j, 'JS1');
    expect(j.s.hoursUsed).toBe(hours);
    expect(j.s.favors).toBe(rules(j).startFavors + 1);
  });

  it('every side lead of every rank opens only through its own offer; the one picked for the game pays once solved, the others pay nothing', () => {
    for (const preset of ['junior', 'detective', 'inspector', 'chief'] as const) {
      const story = caseForRank(cf0, preset);
      for (const lead of story.leads.filter((l) => l.side && !l.stageOf)) {
        const entry = chainOf(story, lead.id)[0];
        const g = fresh(preset, story);
        expect(leadOpen(g, entry.id), lead.id).toBe(false);
        const offer = story.offers.find((o) => entry.side!.opensOn.includes(o.id));
        expect(offer, `${lead.id} has an offer`).toBeTruthy();
        addFlag(g, offer!.id);
        expect(leadOpen(g, entry.id), lead.id).toBe(true);
        solveChain(g, story, lead.id);
        expect(g.s.leads[lead.id].solved, lead.id).toBe(true);
        expect(lead.side!.reward.favors || lead.side!.reward.hours, `${lead.id} has a reward`).toBeTruthy();
        // the same solve with no side lead picked: the difference is the reward, and only the picked lead pays
        const plain = fresh(preset, story);
        plain.s.sideHelps = [];
        addFlag(plain, offer!.id);
        solveChain(plain, story, lead.id);
        const gained = g.s.favors - plain.s.favors;
        const saved = plain.s.hoursUsed - g.s.hoursUsed;
        if (g.s.sideHelps!.includes(lead.id)) {
          expect(gained, lead.id).toBe(lead.side!.reward.favors ?? 0);
          // hours back never go below zero
          expect(saved, lead.id).toBe(Math.min(lead.side!.reward.hours ?? 0, plain.s.hoursUsed));
        } else {
          expect(gained, lead.id).toBe(0);
          expect(saved, lead.id).toBe(0);
        }
      }
    }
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
    expect(leadCost(plain, 'I2a')).toBe(2);
    expect(leadCost(helped, 'I2a')).toBe(1);
    // only the lead the mark names gets cheaper, and never below one hour
    expect(leadCost(helped, 'I3a')).toBe(leadCost(plain, 'I3a'));
    helped.cf = { ...helped.cf, leads: helped.cf.leads.map((l) => (l.id === 'I2a' ? { ...l, cost: 1 } : l)) };
    expect(leadCost(helped, 'I2a')).toBe(1);
  });

  it('can wait on a solved lead as well as a flag', () => {
    const g = detective();
    g.cf = { ...g.cf, leads: g.cf.leads.map((l) => (l.id === 'LS1a' ? { ...l, side: { ...l.side!, opensOn: ['L1', 'kane-crates'] } } : l)) };
    solveChain(g, g.cf, 'L1');
    expect(leadOpen(g, 'LS1a')).toBe(false);
    addFlag(g, 'kane-crates');
    expect(leadOpen(g, 'LS1a')).toBe(true);
  });
});

describe('a lead worked as a chain of puzzles', () => {
  const detective = () => fresh('detective', caseForRank(cf0, 'detective'));

  it("Detective's four main leads are chains of three or four puzzles, and the side leads are chains of two", () => {
    const story = caseForRank(cf0, 'detective');
    expect(mainLeads(story).map((l) => chainOf(story, l.id).map((s) => s.id))).toEqual([
      ['L1a', 'L1b', 'L1'], ['L2a', 'L2b', 'L2'], ['L3a', 'L3b', 'L3'], ['L4a', 'L4b', 'L4c', 'L4'],
    ]);
    expect(chainOf(story, 'LS1').map((s) => s.id)).toEqual(['LS1a', 'LS1']);
    expect(chainOf(story, 'LS2a').map((s) => s.id)).toEqual(['LS2a', 'LS2']);
    // a puzzle without steps is a chain of one
    expect(chainOf({ ...caseForRank(cf0, 'detective'), leads: [{ ...caseForRank(cf0, 'detective').leads.find((l) => l.id === 'L1')!, stages: undefined }] }, 'L1').map((s) => s.id)).toEqual(['L1']);
    // no two puzzles of one chain are the same kind, and each is harder than the one before or as hard
    for (const lead of story.leads.filter((l) => l.stages)) {
      const steps = chainOf(story, lead.id);
      expect(new Set(steps.map((s) => s.decode!.variant)).size, lead.id).toBe(steps.length);
      const levels = steps.map((s) => s.decode!.level!);
      expect(levels, lead.id).toEqual([...levels].sort());
    }
    // difficulty rises through the rank: the first puzzle is the easiest and the last the hardest
    const order = mainLeads(story).flatMap((l) => chainOf(story, l.id));
    expect(order[0].decode!.level).toBeLessThan(order[order.length - 1].decode!.level!);
    expect([...order.map((l) => l.decode!.level!)]).toEqual([...order.map((l) => l.decode!.level!)].sort());
    // the lead's name is its heading; a lead without steps keeps its own title
    expect(leadName(story, 'L1')).toBe(story.leads.find((l) => l.id === 'L1')!.heading);
    expect(leadName(story, 'LS1a')).toBe(story.leads.find((l) => l.id === 'LS1a')!.title);
  });

  it('every rank plays its leads as chains: three or four puzzles for a main lead (two for Junior), two for a side lead, rising in difficulty and never the same kind twice', () => {
    for (const preset of ['junior', 'detective', 'inspector', 'chief'] as const) {
      const story = caseForRank(cf0, preset);
      const heads = story.leads.filter((l) => l.stages);
      expect(heads.length, preset).toBe(story.leads.filter((l) => !l.stageOf).length);
      for (const head of heads) {
        const steps = chainOf(story, head.id);
        const main = !head.side;
        const [lo, hi] = preset === 'junior' ? [2, 2] : main ? [3, 4] : [2, 3];
        expect(steps.length, head.id).toBeGreaterThanOrEqual(lo);
        expect(steps.length, head.id).toBeLessThanOrEqual(hi);
        // the first puzzle carries the whole cost, a side lead's entry opens on the offer and the head pays
        expect(steps.slice(1).every((s) => s.cost === 0), head.id).toBe(true);
        expect(steps[0].cost, head.id).toBeGreaterThan(0);
        expect(head.heading, head.id).toBeTruthy();
        const kinds = steps.map((s) => (s.type === 'decode' ? s.decode!.variant : s.type));
        expect(new Set(kinds).size, head.id).toBe(steps.length);
        const levels = steps.filter((s) => s.type === 'decode').map((s) => s.decode!.level!);
        expect(levels, head.id).toEqual([...levels].sort());
        if (!main) {
          expect(steps[0].side!.opensOn.length, head.id).toBeGreaterThan(0);
          expect(head.side!.opensOn, head.id).toEqual([]);
        }
      }
      // difficulty rises through the rank
      const levels = story.leads.filter((l) => l.type === 'decode' && !l.side).map((l) => l.decode!.level!);
      expect(levels, preset).toEqual([...levels].sort());
    }
    // Inspector climbs from level 3 to 4, Chief stays at 4 and Junior at 1
    const lv = (preset: 'junior' | 'inspector' | 'chief') => new Set(caseForRank(cf0, preset).leads.filter((l) => l.type === 'decode').map((l) => l.decode!.level));
    expect([...lv('inspector')].sort()).toEqual([3, 4]);
    expect([...lv('chief')]).toEqual([4]);
    expect([...lv('junior')]).toEqual([1]);
  });

  it('opens one puzzle at a time, charges the lead once, and closes only when the last puzzle is solved', () => {
    const g = detective();
    expect(leadStatus(g, 'L1')).toBe('open');
    expect(leadStatus(g, 'L2')).toBe('locked');
    expect(currentStep(g, 'L1').id).toBe('L1a');
    // the later puzzles of a chain wait for the one before, and cost nothing themselves
    expect(leadOpen(g, 'L1b')).toBe(false);
    expect(leadCost(g, 'L1a')).toBe(2);
    expect(leadCost(g, 'L1b')).toBe(0);
    expect(leadCost(g, 'L1')).toBe(0);
    expect(startLead(g, 'L1a')).toEqual([]);
    expect(g.s.hoursUsed).toBe(2);
    expect(leadStatus(g, 'L1')).toBe('started');
    solveLead(g, 'L1a');
    expect(stepOf(g.cf, 'L1a')).toEqual({ step: 1, of: 3 });
    expect(stepOf(g.cf, 'L1')).toEqual({ step: 3, of: 3 });
    expect(headOf(g.cf, 'L1b').id).toBe('L1');
    expect(headOf(g.cf, 'L1').id).toBe('L1');
    expect(currentStep(g, 'L1').id).toBe('L1b');
    expect(leadOpen(g, 'L1b')).toBe(true);
    expect(startLead(g, 'L1b')).toEqual([]);
    expect(g.s.hoursUsed).toBe(2);
    // the lead is not solved, so nothing waits on it moving: the next lead stays shut and the proof has nothing yet
    expect(leadStatus(g, 'L1')).toBe('started');
    expect(leadOpen(g, 'L2a')).toBe(false);
    expect(evidenceLeads(g)).toEqual([]);
    solveLead(g, 'L1b');
    expect(leadOpen(g, 'L2a')).toBe(false);
    expect(currentStep(g, 'L1').id).toBe('L1');
    solveLead(g, 'L1');
    expect(leadStatus(g, 'L1')).toBe('solved');
    expect(currentStep(g, 'L1').id).toBe('L1');
    expect(leadOpen(g, 'L2a')).toBe(true);
    // only the lead itself is evidence, never its steps
    expect(evidenceLeads(g).map((l) => l.id)).toEqual(['L1']);
    expect(mainLeads(g.cf).filter((l) => g.s.leads[l.id].solved).map((l) => l.id)).toEqual(['L1']);
  });

  it('an event that raises a lead\'s cost lands on its first puzzle, and not once the lead is under way', () => {
    const g = detective();
    // "page-torn": the visitor book costs an hour more unless L2 is solved, at hour 4
    solveChain(g, g.cf, 'L1');
    spendHours(g, 3);
    expect(g.s.firedEvents).toContain('page-torn');
    expect(g.s.leads.L2a.extraCost).toBe(1);
    expect(leadCost(g, 'L2a')).toBe(3);
    expect(g.s.leads.L2.extraCost).toBe(0);
    // once any puzzle of a lead is worked, its evidence is already in hand
    const h = detective();
    solveChain(h, h.cf, 'L1');
    startLead(h, 'L2a');
    spendHours(h, 4);
    expect(h.s.leads.L2a.extraCost).toBe(0);
  });

  it('every main lead sets its mark when it closes, and a later line and a cheaper Inspector lead wait on it', () => {
    const story = caseForRank(cf0, 'detective');
    const marks = mainLeads(story).flatMap((l) => (l.flagsOnSolve ?? []).filter((f) => f.startsWith('mark:')));
    expect(marks).toEqual(['mark:cash-code', 'mark:ferry-late', 'mark:slip-count', 'mark:berth-tag']);
    for (const f of marks) {
      const lead = mainLeads(story).find((l) => l.flagsOnSolve?.includes(f))!;
      const g = fresh('detective', story);
      solveChain(g, story, lead.id);
      expect(g.s.flags, lead.id).toContain(f);
      // someone says something different once the mark is there, in this rank or the next
      expect(story.cast.some((c) => (c.opinions ?? []).some((o) => o.when?.flags?.includes(f))), f).toBe(true);
      expect((cf0.rankStories!.inspector!.leads ?? []).some((l) => l.discount?.flag === f), f).toBe(true);
    }
    // a step on its own sets no mark
    expect(story.leads.filter((l) => l.stageOf && !l.side).every((l) => !l.flagsOnSolve)).toBe(true);
  });
});

describe('a save from before a lead became a chain', () => {
  it('cannot be continued, while a save that only lacks a whole lead still can', () => {
    const story = caseForRank(cf0, 'detective');
    const g = newGame(story, book, 'detective');
    expect(saveFits(story, g.s)).toBe(true);
    const old = JSON.parse(JSON.stringify(g.s));
    for (const l of story.leads.filter((x) => x.stageOf)) delete old.leads[l.id];
    expect(saveFits(story, old)).toBe(false);
    // only the lead itself missing: healed, not dropped
    const lacksHead = JSON.parse(JSON.stringify(g.s));
    delete lacksHead.leads.LS1;
    expect(saveFits(story, lacksHead)).toBe(true);
    // a lead solved but with its steps unsolved (an old save) still opens on the lead itself, to review
    g.s.leads.L1.solved = true;
    expect(currentStep(g, 'L1').id).toBe('L1');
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
