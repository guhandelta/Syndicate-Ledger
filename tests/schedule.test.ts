import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import type { CaseFile, Preset } from '../src/game/caseTypes';
import { caseForRank } from '../src/game/rankStory';
import { plainPath } from '../src/game/schedule';
import { book } from './caseBook';

const cf0: CaseFile = JSON.parse(readFileSync('cases/case-01-harbor-ledger.json', 'utf8'));
const story = (rank: Preset) => caseForRank(cf0, rank);

describe('the plain path through each rank', () => {
  it('finishes the main leads by waiting for every window, with steps to spare', () => {
    // Detective: L3 waits one step for the afternoon, and 3 of its 14 steps are left
    expect(plainPath(story('detective'), book, 'detective')).toEqual({ ok: true, used: 11, spare: 3, waited: 1, reason: '' });
    // Inspector walks straight through its windows; Chief waits one step for the 10 PM shift change
    expect(plainPath(story('inspector'), book, 'inspector')).toMatchObject({ ok: true, waited: 0 });
    expect(plainPath(story('chief'), book, 'chief')).toMatchObject({ ok: true, waited: 1 });
    expect(plainPath(story('inspector'), book, 'inspector').spare).toBeGreaterThanOrEqual(1);
    expect(plainPath(story('chief'), book, 'chief').spare).toBeGreaterThanOrEqual(1);
  });

  it('has nothing to wait for where the clock is off or the case has no time of day', () => {
    expect(plainPath(story('junior'), book, 'junior')).toMatchObject({ ok: true, waited: 0, used: 0 });
    const old: CaseFile = { ...story('inspector'), clock: { days: 3, hoursPerDay: 4 } };
    expect(plainPath(old, book, 'inspector')).toMatchObject({ ok: true, used: 0 });
  });

  it('fails when a window never opens before the ship sails', () => {
    const s = JSON.parse(JSON.stringify(story('detective'))) as CaseFile;
    // the clock only ever shows 6 PM, 10 PM, 2 AM, 6 AM, 10 AM and 2 PM, so 8 to 9 AM is never on it
    s.leads.find((l) => l.id === 'L1a')!.window!.hours = [[8, 9]];
    const r = plainPath(s, book, 'detective');
    expect(r.ok).toBe(false);
    expect(r.reason).toBe('L1a never opens again before the ship sails');
  });

  it('fails when the clock is too short for the leads', () => {
    const s = JSON.parse(JSON.stringify(story('inspector'))) as CaseFile;
    s.clock = { ...s.clock, steps: 6 };
    const r = plainPath(s, book, 'inspector');
    expect(r.ok).toBe(false);
    expect(r.reason).toBe('I4a has no time left');
  });
});
