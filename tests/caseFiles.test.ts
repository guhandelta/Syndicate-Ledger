import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import type { CaseFile } from '../src/game/caseTypes';
import { bought, fileLeads, inFile, ONE_CLUE_FAVORS, recoverClue, recoverFile, WHOLE_FILE_FAVORS } from '../src/game/caseFiles';
import { newGame } from '../src/game/state';
import { caseForRank } from '../src/game/rankStory';
import { book } from './caseBook';

const base: CaseFile = JSON.parse(readFileSync('cases/case-01-harbor-ledger.json', 'utf8'));
const game = (preset: 'junior' | 'detective' | 'inspector' | 'chief') => newGame(caseForRank(base, preset), book, preset);

describe('case files of the rank below', () => {
  it('lists the main leads of the rank below, never side leads, and none for Junior', () => {
    expect(fileLeads(base, 'junior')).toEqual([]);
    expect(fileLeads(base, 'detective').map((l) => l.id)).toEqual(['J1', 'J2', 'J3', 'J4', 'J5', 'J6']);
    expect(fileLeads(base, 'inspector').map((l) => l.id)).toEqual(['L1', 'L2', 'L3', 'L4']);
    expect(fileLeads({ ...base, rankStories: undefined }, 'detective')).toEqual([]);
  });

  it('one finding costs 1 favor and is then listed as bought, not in the file', () => {
    const g = game('detective');
    const before = g.s.favors;
    const res = recoverClue(g, base, 'J2');
    expect(res).toHaveLength(1);
    expect(g.s.favors).toBe(before - ONE_CLUE_FAVORS);
    expect(bought(g, base).map((l) => l.id)).toEqual(['J2']);
    expect(inFile(g, base).map((l) => l.id)).not.toContain('J2');
    expect(recoverClue(g, base, 'J2')).toBe('none');
    expect(recoverClue(g, base, 'L1')).toBe('none');
    expect(g.s.favors).toBe(before - ONE_CLUE_FAVORS);
  });

  it('the whole file costs more and brings every finding left', () => {
    const g = game('detective');
    recoverClue(g, base, 'J1');
    const before = g.s.favors;
    const res = recoverFile(g, base);
    expect(res).toHaveLength(5);
    expect(g.s.favors).toBe(before - WHOLE_FILE_FAVORS);
    expect(bought(g, base)).toHaveLength(6);
    expect(recoverFile(g, base)).toBe('none');
  });

  it('the whole file can be the first thing bought', () => {
    const g = game('inspector');
    expect(recoverFile(g, base)).toHaveLength(4);
    expect(g.s.recovered).toEqual(['L1', 'L2', 'L3', 'L4']);
  });

  it('refuses when there are not enough favors, and keeps the file shut', () => {
    const g = game('chief');
    g.s.favors = 0;
    expect(recoverClue(g, base, 'I1')).toBe('cant');
    expect(recoverFile(g, base)).toBe('cant');
    g.s.favors = 1;
    expect(recoverFile(g, base)).toBe('cant');
    expect(g.s.recovered).toBeUndefined();
    expect(recoverClue(g, base, 'I1')).toHaveLength(1);
  });

  it('the whole file is not offered for a single finding left', () => {
    const g = game('inspector');
    g.s.favors = 9;
    for (const id of ['L1', 'L2', 'L3']) recoverClue(g, base, id);
    expect(recoverFile(g, base)).toBe('none');
    expect(g.s.favors).toBe(6);
  });
});
