import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { PRESETS, type CaseFile, type GridBook } from '../src/game/caseTypes';
import { CARRY_PREFIX, caseBoard, carriedEvidence, carriedInto, carriedMarks, caseClosed, caseForRank, emptyProgress, nextRank, parseProgress, partOf, partsTotal, partsUncovered, progressKey, rankAbove, rankBelow, rankUnlocked, recordMarks, recordPart } from '../src/game/rankStory';
import { t } from '../src/game/text';
import { newGame } from '../src/game/state';
import { book } from './caseBook';

const cf: CaseFile = JSON.parse(readFileSync('cases/case-01-harbor-ledger.json', 'utf8'));

describe('a person kept for some ranks', () => {
  const withBoss = (): CaseFile => ({ ...cf, cast: [...cf.cast, { ...cf.cast[0], id: 'hidden', name: 'Hidden', ranks: ['chief'] }] });
  it('is on the cast of those ranks only, and the case file stays whole', () => {
    const c = withBoss();
    expect(caseForRank(c, 'junior').cast.map((x) => x.id)).not.toContain('hidden');
    expect(caseForRank(c, 'detective').cast).toHaveLength(caseForRank(cf, 'detective').cast.length);
    expect(caseForRank(c, 'chief').cast.map((x) => x.id)).toContain('hidden');
    expect(caseForRank(c, 'chief').cast).toHaveLength(caseForRank(cf, 'chief').cast.length + 1);
    expect(c.cast.map((x) => x.id)).toContain('hidden');
    // the rank story's own fields still land on top
    expect(caseForRank(c, 'junior').leads.map((l) => l.id)).toEqual(caseForRank(cf, 'junior').leads.map((l) => l.id));
  });
});

describe('rank stories', () => {
  it('Case 1 gives every rank a part of the case, and a closing', () => {
    for (const preset of PRESETS) expect(partOf(cf, preset)).toBeTruthy();
    expect(cf.closing).toBeTruthy();
  });

  it('only an object that says who it points at can be leaned on as evidence', () => {
    expect(carriedEvidence(cf, 'junior')).toBeUndefined();
    expect(carriedEvidence(cf, 'detective')).toMatchObject({ id: 'carried:junior', pointsTo: ['crane'] });
    // the gate book page is a lead to follow, not proof of anything yet
    expect(carriedEvidence(cf, 'inspector')).toBeUndefined();
  });

  /** The rule of a chain: its first puzzle quotes two numbers from where the rank starts, and every later one two numbers from the puzzles before it. */
  const chainOrder = (story: CaseFile) => {
    const main = story.leads.filter((l) => !l.side && !l.stageOf);
    const order = main.flatMap((h) => [...(h.stages ?? []), h.id]);
    expect(story.leads.filter((l) => !l.side).map((l) => l.id).sort()).toEqual([...order].sort());
    order.forEach((id, i) => {
      const links = story.leads.find((l) => l.id === id)!.links?.map((k) => k.from) ?? [];
      // the very first puzzle of Junior has nothing to quote
      expect(links, id).toEqual(i === 0 ? (links.length ? ['@story', '@story'] : []) : i === 1 ? [order[0], order[0]] : [order[i - 1], order[i - 2]]);
    });
    return { main, order };
  };

  it("Detective's story has its own decode leads, the same ids and facts, and leans on the plate", () => {
    const d = caseForRank(cf, 'detective');
    expect(d.proof!.crane.needs).toContain('carried:junior');
    expect(d.leads.every((l) => l.type === 'decode')).toBe(true);
    const { main, order } = chainOrder(d);
    expect(main.map((l) => l.id)).toEqual(['L1', 'L2', 'L3', 'L4']);
    expect(main.map((l) => l.fact)).toEqual(cf.leads.map((l) => l.fact));
    expect(order).toEqual(['L1a', 'L1b', 'L1', 'L2a', 'L2b', 'L2', 'L3a', 'L3b', 'L3', 'L4a', 'L4b', 'L4c', 'L4']);
    expect(d.leads.find((l) => l.id === 'L3')!.flagsOnSolve).toEqual(['tip-exposed', 'mark:slip-count']);
    expect(d.leads).not.toBe(cf.leads);
  });

  it("Inspector's story has four chains of decode puzzles of its own, each puzzle chained to the two before it, and its own ending", () => {
    const i = cf.rankStories!.inspector!;
    const { main, order } = chainOrder(caseForRank(cf, 'inspector'));
    expect(main.map((l) => [l.id, l.decode!.variant])).toEqual([['I1', 'daybook'], ['I2', 'cooling'], ['I3', 'triangulate'], ['I4', 'smudge']]);
    expect(main.map((l) => [...l.stages!, l.id].length)).toEqual([3, 3, 4, 4]);
    expect(order).toHaveLength(14);
    expect(i.leads!.find((l) => l.id === 'I3')!.flagsOnSolve).toEqual(['tip-exposed']);
    expect(i.endings!.find((e) => e.id === 'full-bust')!.requires).toEqual(['I4', 'tip-exposed']);
    expect(Object.values(i.proof!).flatMap((p) => p.needs).every((id) => i.leads!.some((l) => l.id === id))).toBe(true);
    expect(caseForRank(cf, 'inspector').leads).toBe(i.leads);
  });

  it("Chief's story has four chains of four puzzles of its own, each chained to the two before it, with the same proof and ending", () => {
    const c = cf.rankStories!.chief!;
    const { main, order } = chainOrder(caseForRank(cf, 'chief'));
    expect(main.map((l) => [l.id, l.decode!.variant])).toEqual([['C1', 'uyirmei'], ['C2', 'check'], ['C3', 'book'], ['C4', 'dial']]);
    expect(main.map((l) => [...l.stages!, l.id].length)).toEqual([3, 4, 4, 4]);
    expect(order).toHaveLength(15);
    expect(c.proof).toEqual({ mano: { needs: ['C1', 'C3'] }, crane: { needs: ['C1', 'C2'] }, vex: { needs: ['C2'] } });
    expect(c.endings!.find((e) => e.id === 'full-bust')!.requires).toEqual(['C1', 'C3']);
  });

  it('a rank story that replaces nothing plays the case file as it is', () => {
    // (Chief has its own story now, so only a rank without one plays the file as it is)
    expect(caseForRank({ ...cf, rankStories: undefined }, 'chief').leads).toBe(cf.leads);
    expect(caseForRank({ ...cf, rankStories: { inspector: { part: cf.rankStories!.inspector!.part } } }, 'inspector').leads).toBe(cf.leads);
  });

  it("Junior's own story has its own leads, ending and finale link, and keeps the case file's cast", () => {
    const junior = caseForRank(cf, 'junior');
    expect(junior.leads.filter((l) => !l.side && !l.stageOf).map((l) => l.id)).toEqual(['J1', 'J2', 'J3', 'J4', 'J5', 'J6']);
    // every Junior lead is a chain of two: a short decode puzzle, then the lead's own grid
    expect(junior.leads.filter((l) => l.stages).map((l) => l.stages)).toEqual([['J1a'], ['J2a'], ['J3a'], ['J4a'], ['J5a'], ['J6a'], ['JS1a'], ['JS2a']]);
    expect(junior.leads.find((l) => l.id === 'J5')!.then).toBe('J6a');
    expect(junior.endings[0].requires).toEqual(['J5', 'J6']);
    expect(junior.cast).toEqual(cf.cast.filter((c) => !c.ranks));
  });

  it("a rank story's fields replace the case file's, for that rank only", () => {
    const own = { ...cf.leads[0], id: 'J1' };
    const test: CaseFile = { ...cf, rankStories: { ...cf.rankStories, junior: { part: cf.rankStories!.junior!.part, leads: [own], setup: 'Junior setup' } } };
    const junior = caseForRank(test, 'junior');
    expect(junior.leads.map((l) => l.id)).toEqual(['J1']);
    expect(junior.setup).toBe('Junior setup');
    expect(junior.cast).toEqual(cf.cast.filter((c) => !c.ranks));
    expect(junior.events).toBe(cf.events);
    expect(caseForRank(test, 'junior')).toBe(junior);
    expect(caseForRank(test, 'chief').leads).toBe(caseForRank(test, 'chief').leads);
    expect(caseForRank(test, 'chief').setup).toBe(cf.rankStories!.chief!.setup ?? cf.setup);
    // the game is built from the rank's own leads
    const g = newGame(junior, { ...book, 'J1:junior': book['L1:junior'] }, 'junior');
    expect(Object.keys(g.s.leads)).toEqual(['J1']);
  });

  it('the rank below hands one object over to the next rank, and the first rank has none', () => {
    expect(carriedInto(cf, 'junior')).toBeUndefined();
    const carried = carriedInto(cf, 'detective')!;
    expect(carried.from).toBe('junior');
    expect(JSON.stringify(carried.changed)).toContain('runner');
    expect(JSON.stringify(carried.open)).toContain('orders');
    expect(JSON.stringify(carried.title)).toContain('stamped plate');
    expect(JSON.stringify(carriedInto(cf, 'inspector')!.title)).toContain('gate book');
    expect(JSON.stringify(carriedInto(cf, 'inspector')!.open)).toContain('paid for the alibi');
    expect(JSON.stringify(carriedInto(cf, 'chief')!.title)).toContain('police roster');
  });

  it("Junior's handover scene and Detective's opening only name people in the cast", () => {
    const ids = new Set(cf.cast.map((c) => c.id));
    const lines = [...cf.rankStories!.junior!.handover!.scene, ...cf.rankStories!.detective!.opening!, ...cf.rankStories!.detective!.handover!.scene, ...cf.rankStories!.inspector!.opening!];
    expect(lines.length).toBeGreaterThan(4);
    for (const l of lines) if (l.who) expect(ids.has(l.who)).toBe(true);
  });

  it('the case closes only when every rank part is uncovered, with any character', () => {
    let p = emptyProgress(cf);
    expect(partsTotal(cf)).toEqual(PRESETS);
    for (const [i, preset] of PRESETS.entries()) {
      expect(caseClosed(cf, p)).toBe(false);
      p = recordPart(cf, p, preset, 'full-bust', undefined, '2026-11-15T00:00:00Z');
      expect(partsUncovered(cf, p)).toHaveLength(i + 1);
    }
    expect(caseClosed(cf, p)).toBe(true);
  });

  it('a rank with no part never counts, and a case with no parts never closes', () => {
    const none: CaseFile = { ...cf, rankStories: undefined };
    const p = recordPart(none, emptyProgress(none), 'junior', 'full-bust');
    expect(p.parts).toEqual({});
    expect(caseClosed(none, p)).toBe(false);
  });

  it('reads saved progress, and ignores progress that is broken or for another case', () => {
    const p = recordPart(cf, emptyProgress(cf), 'detective', 'full-bust', 'cole', 'x');
    expect(parseProgress(cf, JSON.stringify(p))).toEqual(p);
    expect(parseProgress(cf, '{oops')).toEqual(emptyProgress(cf));
    expect(parseProgress(cf, JSON.stringify({ ...p, caseId: 'other' }))).toEqual(emptyProgress(cf));
    expect(parseProgress(cf, null)).toEqual(emptyProgress(cf));
    expect(progressKey(cf.id)).toBe('syndicate-ledger:case:case-01-harbor-ledger');
  });

  it('ranks open in order, Junior first, each once the rank below is uncovered', () => {
    let p = emptyProgress(cf);
    expect(PRESETS.filter((r) => rankUnlocked(cf, p, r))).toEqual(['junior']);
    expect(nextRank(cf, p)).toBe('junior');
    for (const [i, preset] of PRESETS.entries()) {
      p = recordPart(cf, p, preset, 'full-bust', 'detective', 'x');
      expect(PRESETS.filter((r) => rankUnlocked(cf, p, r))).toEqual(PRESETS.slice(0, i + 2));
    }
    expect(nextRank(cf, p)).toBe('chief');
    expect(p.parts.junior?.character).toBe('detective');
    expect(rankAbove('junior')).toBe('detective');
    expect(rankAbove('chief')).toBeUndefined();
    const none: CaseFile = { ...cf, rankStories: undefined };
    expect(PRESETS.every((r) => rankUnlocked(none, emptyProgress(none), r))).toBe(true);
  });

  it('Case 1 has the detective ready to play', () => {
    expect(cf.characters?.find((c) => c.ready)?.id).toBe('detective');
  });
});

describe('playing as a character', () => {
  it('a new game remembers who the player is, and older games have no one set', () => {
    expect(newGame(cf, book, 'junior', 'cole').s.character).toBe('cole');
    expect('character' in newGame(cf, book, 'junior').s).toBe(false);
  });
});

describe('the case board', () => {
  const found = (...ranks: (typeof PRESETS)[number][]) => recordPart(cf, ranks.reduce((p, r) => recordPart(cf, p, r, 'full-bust'), emptyProgress(cf)), ranks[0], 'full-bust');

  it('starts with only the first question and hidden slots, so nothing is given away', () => {
    const rows = caseBoard(cf, emptyProgress(cf));
    expect(rows.map((r) => r.state)).toEqual(['open', 'hidden', 'hidden', 'hidden']);
    expect(rows.map((r) => r.number)).toEqual([1, 2, 3, 4]);
    expect(rows[0].part).toBe(partOf(cf, 'junior'));
    // a hidden row carries no part, so no question or reveal can leak into the screen
    for (const r of rows.slice(1)) expect(r.part).toBeUndefined();
  });

  it('shows each part found, the next question, and hides the rest', () => {
    const rows = caseBoard(cf, found('junior', 'detective'));
    expect(rows.map((r) => r.state)).toEqual(['found', 'found', 'open', 'hidden']);
    expect(rows[2].part).toBe(partOf(cf, 'inspector'));
  });

  it('has nothing left open once every part is found', () => {
    expect(caseBoard(cf, found('junior', 'detective', 'inspector', 'chief')).map((r) => r.state)).toEqual(['found', 'found', 'found', 'found']);
  });

  it('is empty for a case without parts', () => {
    expect(caseBoard({ ...cf, rankStories: undefined }, emptyProgress(cf))).toEqual([]);
  });
});

describe('newspaper clues in the Junior story', () => {
  const junior = JSON.parse(readFileSync('cases/case-01-harbor-ledger.json', 'utf8')) as CaseFile;
  const story = junior.rankStories!.junior!;
  it('opens with the front page and puts clippings on the timeline and whispering leads', () => {
    expect(t(story.incident!.headline, 'friendly')).toMatch(/chest/i);
    const byId = Object.fromEntries(story.leads!.map((l) => [l.id, l]));
    expect(byId.J2.clippings!.length).toBe(3);
    expect(byId.J3.clippings!.length).toBe(1);
  });
  it('has one lie and one honest mix-up among the timeline witnesses', () => {
    const j2 = story.leads!.find((l) => l.id === 'J2')!;
    expect(j2.liars.junior).toEqual(['vex', 'meena']);
    const meena = junior.cast.find((c) => c.id === 'meena')!;
    expect(meena.reliability).toBe('mistaken');
  });
});


describe('the rank below', () => {
  it('is the rank before, and none at Junior', () => {
    expect(rankBelow('junior')).toBeUndefined();
    expect(rankBelow('detective')).toBe('junior');
    expect(rankBelow('chief')).toBe('inspector');
  });
});

describe('marks carried to later cases', () => {
  const raw = (caseId: string, marks: string[]) => JSON.stringify({ caseId, parts: {}, marks });

  it('a later case starts with the carry marks other cases won, never plain marks', () => {
    const got = carriedMarks('case-02', [raw('case-01', ['mark:carry:ilango-word', 'mark:quiet-one']), raw('case-03', ['mark:carry:x'])]);
    expect(got.sort()).toEqual(['mark:carry:ilango-word', 'mark:carry:x']);
  });

  it('a case does not carry its own marks to itself, and unreadable progress carries nothing', () => {
    expect(carriedMarks('case-01', [raw('case-01', ['mark:carry:ilango-word']), 'not json', null, '{"caseId":"c"}'])).toEqual([]);
  });

  it('each Case 1 side task that carries forward keeps its mark once the rank is won', () => {
    const all = [...cf.leads, ...Object.values(cf.rankStories ?? {}).flatMap((s) => s.leads ?? [])];
    const carry = all.filter((l) => l.flagsOnSolve?.some((f) => f.startsWith(CARRY_PREFIX)));
    expect(carry.map((l) => l.id).sort()).toEqual(['CS1', 'CS2', 'IS2']);
    for (const l of carry) expect(l.side).toBeTruthy();
    const kept = recordMarks(emptyProgress(cf), ['mark:carry:cole-pawn-ticket', 'tip-exposed']);
    expect(carriedMarks('case-02', [JSON.stringify(kept)])).toEqual(['mark:carry:cole-pawn-ticket']);
  });
});
