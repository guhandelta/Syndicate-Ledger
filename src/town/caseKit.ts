import { PRESETS, type CaseFile, type Preset } from '../game/caseTypes';
import { caseForRank } from '../game/rankStory';
import { townForRank } from './townLogic';
import type { ClueObject, Town } from './townTypes';

/** What a case's town gives one rank to find, handle and see change: the numbers the case kit report prints. */
export interface RankKit {
  rank: Preset;
  /** The leads that have a door in this rank's town. */
  mainLeads: string[];
  /** Clue objects that a puzzle comes from. */
  homes: number;
  decoys: number;
  /** Marks that appear beside a door when its lead is solved. */
  payoffs: number;
  toys: number;
  rumorSpots: number;
  keepsakes: number;
  /** Clue objects with torn pieces to put together. */
  torn: number;
}

export interface CaseKit {
  ranks: RankKit[];
  /** What the case still has to supply (rules E1 and E4): empty when the kit is complete. */
  gaps: string[];
}

/**
 * The case kit of a case: per rank, what its town offers and what is missing. A new case is finished when `gaps` is empty.
 * Every lead with a door needs a home object (E1) and a payoff mark (E4); everything else is optional colour.
 */
export function caseKit(town: Town, cf: CaseFile): CaseKit {
  const gaps: string[] = [];
  const ranks = PRESETS.map((rank): RankKit => {
    const rc = caseForRank(cf, rank);
    const rt = townForRank(town, rc.leads, rank, rc.events.map((e) => e.id));
    // townForRank always fills both lists in
    const objects = rt.objects!;
    const payoffs = rt.payoffs!;
    const clues = objects.filter((o): o is ClueObject => (o.kind ?? 'clue') === 'clue');
    const mainLeads = rt.doors.flatMap((d) => (d.lead ? [d.lead] : []));
    for (const lead of mainLeads) {
      if (!clues.some((o) => !o.decoy && o.lead === lead)) gaps.push(`${rank}: lead ${lead} has no home object`);
      if (!payoffs.some((p) => p.lead === lead)) gaps.push(`${rank}: lead ${lead} has no payoff mark`);
    }
    return {
      rank,
      mainLeads,
      homes: clues.filter((o) => !o.decoy).length,
      decoys: clues.filter((o) => o.decoy).length,
      payoffs: payoffs.length,
      toys: objects.filter((o) => o.kind === 'toy').length,
      rumorSpots: objects.filter((o) => o.kind === 'rumor').length,
      keepsakes: objects.filter((o) => o.kind === 'keepsake').length,
      torn: clues.filter((o) => o.pieces?.length).length,
    };
  });
  return { ranks, gaps };
}

/** The report as plain text for the terminal. */
export function kitText(kit: CaseKit): string {
  const head = ['rank', 'leads', 'homes', 'decoys', 'payoffs', 'toys', 'rumors', 'keepsakes', 'torn'];
  const rows = kit.ranks.map((r) => [r.rank, r.mainLeads.length, r.homes, r.decoys, r.payoffs, r.toys, r.rumorSpots, r.keepsakes, r.torn].map(String));
  const widths = head.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i].length)));
  const line = (cells: string[]) => cells.map((c, i) => c.padEnd(widths[i])).join('  ').trimEnd();
  return [line(head), ...rows.map(line), '', kit.gaps.length ? `Still to supply:\n${kit.gaps.map((g) => `  - ${g}`).join('\n')}` : 'The kit is complete.'].join('\n');
}
