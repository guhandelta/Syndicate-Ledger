import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildRank, buildRankFresh, leadSeed } from '../src/game/buildRank';
import type { CaseFile, PuzzleBook } from '../src/game/caseTypes';
import { caseForRank } from '../src/game/rankStory';
import { answerRequest, buildInWorker, FRESH_RANKS, type RankReply, type RankRequest, type WorkerLike } from '../src/game/rankClient';
import { verifyDecode, type DecodePuzzle } from '../src/engine/decode';
import { verifyUnique } from '../src/engine/generator';
import type { GeneratedPuzzle } from '../src/engine/types';

const cf: CaseFile = JSON.parse(readFileSync('cases/case-01-harbor-ledger.json', 'utf8'));
const shipped: PuzzleBook = JSON.parse(readFileSync('cases/case-01-harbor-ledger/puzzles.json', 'utf8'));

/** The case with one lead of the Junior story quoting a lead that does not exist, so its links can never be planned. */
function broken(): CaseFile {
  const c: CaseFile = JSON.parse(JSON.stringify(cf));
  const lead = c.rankStories!.junior!.leads!.find((l) => l.type !== 'decode' && l.links?.length)!;
  lead.links![0].from = 'NOPE';
  return c;
}

describe('building a rank', () => {
  it('rebuilds the shipped puzzles from seed 0, in lead order', () => {
    const order: string[] = [];
    for (const preset of ['junior', 'detective', 'inspector', 'chief'] as const) {
      const book = buildRank(cf, preset, { onBuilt: (key) => order.push(key) });
      for (const [key, p] of Object.entries(book)) expect(p, key).toEqual(shipped[key]);
    }
    // each rank is built lead by lead in its story's order: a chain's steps first, then the lead they belong to
    // (a lead that needs its predecessor rebuilt is reported again)
    expect([...new Set(order)]).toEqual((['junior', 'detective', 'inspector', 'chief'] as const).flatMap((preset) => caseForRank(cf, preset).leads.map((l) => `${l.id}:${preset}`)));
  });

  it('gives a fresh seed its own puzzles, the same every time', () => {
    const lead = cf.leads[0];
    expect(leadSeed(cf, lead, 'junior', 0)).not.toBe(leadSeed(cf, lead, 'junior', 7));
    // Detective's own decode leads
    const a = buildRank(cf, 'detective', { runSeed: 7 });
    expect(buildRank(cf, 'detective', { runSeed: 7 })).toEqual(a);
    expect(a['L1:detective']).not.toEqual(shipped['L1:detective']);
    for (const key of ['L1:detective', 'L2:detective', 'L3:detective', 'L4:detective']) expect(verifyDecode(a[key] as DecodePuzzle), key).toBe(true);
    // every puzzle of every chain, with the carried numbers it quotes from the two puzzles before it
    for (const [key, p] of Object.entries(a)) if (p.type === 'decode') expect(verifyDecode(p as DecodePuzzle), key).toBe(true);
  });

  it('builds the shared witness leads (ledger, surveillance, links, anchors) at the smaller grid size', () => {
    // the case without its rank stories plays the base leads, as Detective did before it had its own
    const base: CaseFile = { ...cf, rankStories: undefined };
    const a = buildRank(base, 'detective', { runSeed: 7 });
    expect(buildRank(base, 'detective', { runSeed: 7 })).toEqual(a);
    for (const key of ['L1:detective', 'L2:detective', 'L3:detective', 'L4:detective']) expect(verifyUnique(a[key] as GeneratedPuzzle), key).toEqual({ ok: true });
  });

  it('hides a lead\'s message under its code, and builds a plain code when the lead has none', () => {
    expect(shipped['J6:junior']).toHaveProperty('message.plain', 'TIPS');
    const plain: CaseFile = JSON.parse(JSON.stringify(cf));
    delete plain.rankStories!.junior!.leads!.find((l) => l.id === 'J6')!.message;
    expect(buildRank(plain, 'junior')['J6:junior']).not.toHaveProperty('message');
  });

  it('rebuilds the decode lead before one whose links find no usable number, instead of failing the seed', () => {
    // seed 10 gave Detective an answer that the puzzle after it could not quote, and seed 40 did the same for Chief
    for (const [preset, seed] of [['detective', 10], ['chief', 40]] as const) {
      const keys: string[] = [];
      const book = buildRank(cf, preset, { runSeed: seed, onBuilt: (key) => keys.push(key) });
      expect(keys.length).toBeGreaterThan(Object.keys(book).length);
      for (const p of Object.values(book)) if (p.type === 'decode') expect(verifyDecode(p as DecodePuzzle)).toBe(true);
    }
  });

  it('still gives up when the lead before cannot help, or after enough tries', () => {
    const quotesNothing = JSON.parse(JSON.stringify(cf)) as CaseFile;
    quotesNothing.rankStories!.detective!.leads!.find((l) => l.id === 'L2')!.links![0].from = 'NOPE';
    expect(() => buildRank(quotesNothing, 'detective')).toThrow(/could not be built with its links/);
    // the first decode lead of a rank has nothing before it to rebuild
    const first = JSON.parse(JSON.stringify(cf)) as CaseFile;
    first.rankStories!.detective!.leads!.find((l) => l.id === 'L1a')!.links![0].fact!.value = 99;
    expect(() => buildRank(first, 'detective')).toThrow(/does not fit/);
  });

  it('gives up on a lead whose links cannot be planned', () => {
    expect(() => buildRank(broken(), 'junior')).toThrow(/could not be built with its links/);
  });

  it('moves to another seed when one cannot be built, and says which one worked', () => {
    // seed 5 is a Junior seed that cannot be built (the clues of one of its grids cannot be linked)
    const r = buildRankFresh(cf, 'junior', 5);
    expect(r.seed).not.toBe(5);
    expect(Object.keys(r.book)).toHaveLength(16);
    expect(buildRankFresh(cf, 'junior', 11).seed).toBe(11);
    expect(() => buildRankFresh(cf, 'junior', 5, 1)).toThrow(/no seed built junior/);
  });
});

describe('building in a worker', () => {
  it('builds fresh puzzles for every rank, now that none needs a slow 7x7 build', () => {
    expect(FRESH_RANKS).toEqual(['junior', 'detective', 'inspector', 'chief']);
  });

  const req: RankRequest = { cf, preset: 'junior', seed: 11 };

  /** A worker that answers with `reply` when it is asked, or never. */
  function fake(reply?: RankReply | 'error'): WorkerLike & { terminated: boolean } {
    const w = {
      terminated: false,
      onmessage: null as WorkerLike['onmessage'],
      onerror: null as WorkerLike['onerror'],
      terminate() {
        w.terminated = true;
      },
      postMessage() {
        if (reply === 'error') w.onerror?.();
        else if (reply) w.onmessage?.({ data: reply });
      },
    };
    return w;
  }

  it('answers a request with the puzzles and the seed that built them, or with the reason it could not', () => {
    const ok = answerRequest(req);
    expect(ok).toMatchObject({ ok: true, seed: 11 });
    const bad = answerRequest({ cf: broken(), preset: 'junior', seed: 11 });
    expect(bad).toMatchObject({ ok: false });
    expect((bad as { error: string }).error).toMatch(/no seed built/);
  });

  it('hands back what the worker built and stops the worker', async () => {
    const w = fake({ ok: true, seed: 5, book: shipped });
    expect(await buildInWorker(req, () => w)).toEqual({ seed: 5, book: shipped });
    expect(w.terminated).toBe(true);
  });

  it('gives nothing back when the worker fails, errors, is slow, is missing or cannot start', async () => {
    const failed = fake({ ok: false, error: 'x' });
    expect(await buildInWorker(req, () => failed)).toBeNull();
    expect(failed.terminated).toBe(true);
    expect(await buildInWorker(req, () => fake('error'))).toBeNull();
    const slow = fake();
    expect(await buildInWorker(req, () => slow, 5)).toBeNull();
    expect(slow.terminated).toBe(true);
    expect(await buildInWorker(req, () => null)).toBeNull();
    expect(await buildInWorker(req, () => { throw new Error('no workers here'); })).toBeNull();
  });
});
