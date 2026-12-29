import { setLang } from '../src/game/lang';
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import type { CaseFile } from '../src/game/caseTypes';
import { caseForRank } from '../src/game/rankStory';
import { newGame, sailHour, spendHours } from '../src/game/state';
import { timetableOf } from '../src/town/timetable';
import { validateTown } from '../src/town/townLogic';
import type { Town } from '../src/town/townTypes';
import { book } from './caseBook';

const cf0: CaseFile = JSON.parse(readFileSync('cases/case-01-harbor-ledger.json', 'utf8'));
const town: Town = JSON.parse(readFileSync('cases/case-01-harbor-ledger/town.json', 'utf8'));
const det = () => newGame(caseForRank(cf0, 'detective'), book, 'detective');

describe('the clock tower timetable', () => {
  it('says the time, the shops, who is away and what each lead is waiting for', () => {
    const g = det();
    const t = timetableOf(g, town)!;
    expect(t.now).toBe('Day 1 · 6 PM');
    expect(t.sails).toBe('the ship sails in 56 hours, 2 AM on Day 4');
    // at 6 PM Crane Shipping is open until 7 PM; the harbor office, the Fish hall and the other harbor places never shut
    expect(t.shops.find((s) => s.name === 'Crane Shipping')).toEqual({ name: 'Crane Shipping', open: true, change: '7 PM' });
    for (const always of ['Harbor office', 'Fish hall', 'The Anchor Rooms', 'Tea stall', 'Pharmacy']) expect(t.shops.find((s) => s.name === always)).toBeUndefined();
    expect(t.away).toContain('ilango');
    expect(t.away).not.toContain('cole');
    // L1 is open now, L2 opens at 10 PM, L3 is for the afternoon or night
    expect(t.leads.find((l) => l.id === 'L1a')).toMatchObject({ open: true, wait: 0 });
    expect(t.leads.find((l) => l.id === 'L2a')).toMatchObject({ open: false, wait: 1, hoursWords: '10 PM to 10 AM' });
    expect(t.waits[0]).toEqual({ steps: 1, label: '10 PM', leads: expect.arrayContaining(['L2a']) });
  });

  it('reads the board in Tamil when the game is read in Tamil', () => {
    setLang('ta');
    try {
      expect(timetableOf(det(), town)!.sails).toBe('கப்பல் புறப்பட இன்னும் 56 மணிநேரம் (நாள் 4 நள்ளிரவு 2 மணி)');
    } finally {
      setLang('en');
    }
  });

  it('lists a hidden window and groups waits that end at the same hour', () => {
    const g = det();
    spendHours(g, 4); // 10 AM Day 2: L1 solved? no, but L1a, L3a and L4a are all shut or open
    const t = timetableOf(g, town)!;
    const steps = t.waits.map((w) => w.steps);
    expect(steps).toEqual([...steps].sort((a, b) => a - b));
    const c = newGame(caseForRank(cf0, 'chief'), book, 'chief');
    spendHours(c, 5);
    const ct = timetableOf(c, town)!;
    // Crane's safe is a hidden window at Chief, and the tower lists it all the same
    expect(ct.leads.find((l) => l.id === 'C2a')).toMatchObject({ hidden: true, open: false });
  });

  it('names a shop that never shuts by the hour it started at', () => {
    const always: Town = { ...town, buildings: town.buildings.map((b) => (b.id === 'tea-stall' ? { ...b, hours: [[0, 24]] } : b)) };
    expect(timetableOf(det(), always)!.shops.find((s) => s.name === 'Tea stall')).toEqual({ name: 'Tea stall', open: true, change: '6 PM' });
  });

  it('has no timetable where the clock is off, and the sailing hour is on the face', () => {
    const j = newGame(caseForRank(cf0, 'junior'), book, 'junior');
    expect(timetableOf(j, town)).toBeNull();
    expect(sailHour(j)).toBeUndefined();
    expect(sailHour(det())).toBe(2);
    expect(sailHour(newGame(caseForRank(cf0, 'inspector'), book, 'inspector'))).toBe(18);
  });

  it('is part of a checked town', () => {
    expect(validateTown(town, cf0)).toEqual([]);
    expect(validateTown({ ...town, tower: { on: 'nowhere' } }, cf0)).toContain('The clock tower stands on unknown building nowhere');
    const { tower: _tower, ...bare } = town;
    expect(validateTown(bare as Town, cf0)).toContain('A door goes to the clock tower, but the town has none');
  });
});
