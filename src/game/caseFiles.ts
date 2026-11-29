import type { CaseFile, Lead, Preset } from './caseTypes';
import { rankBelow } from './rankStory';
import { spendFavors, type Game } from './state';

/** What a favor buys back from the case file of the rank below, whose game is over once the next rank starts. */
export const ONE_CLUE_FAVORS = 1;
export const WHOLE_FILE_FAVORS = 2;

/** The main leads of the rank below, which the case file holds findings for (side leads and the steps of a chain are never in it: a chain is one finding, under its own name). */
export function fileLeads(base: CaseFile, preset: Preset): Lead[] {
  const below = rankBelow(preset);
  return below ? (base.rankStories?.[below]?.leads ?? []).filter((l) => !l.side && !l.stageOf) : [];
}

/** The findings the player has already bought back, in lead order. */
export const bought = (g: Game, base: CaseFile): Lead[] => fileLeads(base, g.s.preset).filter((l) => g.s.recovered?.includes(l.id));
/** The findings still in the file. */
export const inFile = (g: Game, base: CaseFile): Lead[] => fileLeads(base, g.s.preset).filter((l) => !g.s.recovered?.includes(l.id));

/** Pays one favor for one lead's finding and returns the lead. 'cant' when there is not enough favor, 'none' when the lead is not in the file. */
export function recoverClue(g: Game, base: CaseFile, leadId: string): Lead[] | 'cant' | 'none' {
  const lead = inFile(g, base).find((l) => l.id === leadId);
  if (!lead) return 'none';
  if (!spendFavors(g, ONE_CLUE_FAVORS)) return 'cant';
  // a new array each time, so the board's view of the save updates
  g.s.recovered = [...(g.s.recovered ?? []), leadId];
  return [lead];
}

/** Pays more favors for every finding still in the file at once. It only makes sense when two or more are left. */
export function recoverFile(g: Game, base: CaseFile): Lead[] | 'cant' | 'none' {
  const left = inFile(g, base);
  if (left.length < 2) return 'none';
  if (!spendFavors(g, WHOLE_FILE_FAVORS)) return 'cant';
  g.s.recovered = [...(g.s.recovered ?? []), ...left.map((l) => l.id)];
  return left;
}
