import { describe, expect, it } from 'vitest';
import caseFile from '../cases/case-01-harbor-ledger.json';
import townFile from '../cases/case-01-harbor-ledger/town.json';
import type { CaseFile } from '../src/game/caseTypes';
import { caseKit, kitText } from '../src/town/caseKit';
import type { Town } from '../src/town/townTypes';

const cf = caseFile as unknown as CaseFile;
const town = townFile as unknown as Town;

describe('case kit', () => {
  it('shows Case 1 complete, with the counts each rank gets', () => {
    const kit = caseKit(town, cf);
    expect(kit.gaps).toEqual([]);
    expect(kit.ranks.map((r) => [r.rank, r.mainLeads.length, r.homes, r.decoys])).toEqual([
      ['junior', 6, 6, 0],
      ['detective', 4, 4, 0],
      ['inspector', 4, 4, 4],
      ['chief', 4, 4, 8],
    ]);
    for (const r of kit.ranks) {
      expect(r.payoffs).toBe(r.mainLeads.length);
      expect(r.toys).toBe(3);
      expect(r.keepsakes).toBe(4);
    }
    expect(kit.ranks.map((r) => r.torn)).toEqual([1, 1, 0, 1]);
    expect(kit.ranks.map((r) => r.rumorSpots)).toEqual([0, 4, 3, 3]);
  });

  it('names what a case still has to supply: a home object and a payoff for every lead with a door', () => {
    const bare: Town = { ...town, objects: [], payoffs: [] };
    const gaps = caseKit(bare, cf).gaps;
    expect(gaps).toContain('junior: lead J1 has no home object');
    expect(gaps).toContain('junior: lead J1 has no payoff mark');
    expect(gaps).toContain('chief: lead C4 has no payoff mark');
    // a decoy is never a home
    const decoysOnly: Town = { ...town, objects: (town.objects ?? []).map((o) => ((o.kind ?? 'clue') === 'clue' ? { ...o, decoy: true } : o)) as Town['objects'] };
    expect(caseKit(decoysOnly, cf).gaps).toContain('detective: lead L1 has no home object');
    // a town with no objects or payoffs at all still reports instead of failing
    const { objects: _o, payoffs: _p, ...plain } = town;
    expect(caseKit(plain as Town, cf).gaps.length).toBeGreaterThan(20);
  });

  it('prints a table and either the gaps or a clean bill', () => {
    expect(kitText(caseKit(town, cf))).toMatch(/^rank\s+leads\s+homes[\s\S]*junior\s+6\s+6[\s\S]*The kit is complete\.$/);
    expect(kitText(caseKit({ ...town, objects: [], payoffs: [] }, cf))).toContain('Still to supply:\n  - junior: lead J1 has no home object');
  });
});
