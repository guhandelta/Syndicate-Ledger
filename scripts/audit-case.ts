/**
 * Story audit: plays every rank of a case from many fresh seeds, the way a new game builds it, and checks what the
 * player would see against the story at that moment.
 *
 *   npm run audit-case                       Case 1, 200 fresh games per rank
 *   npm run audit-case -- 500                500 per rank
 *   OUT=case-audit.json npm run audit-case   also writes every finding and one worded sample of each decode lead
 *
 * For every decode lead of every game: the answer follows from the data, every carried number is the number its link
 * points at in a lead the player has already solved (`carryResolves`), the worded exhibits (English and Tamil, link
 * pointers filled in) read no "undefined" or "NaN", and the lead's fixed story fact agrees with the generated answer
 * where the fact says something the puzzle decides (STORY_RULES below). A rank that falls back to the shipped puzzles
 * (no seed built) is counted.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { verifyDecode, type DecodePuzzle } from '../src/engine/decode';
import { buildRankFresh } from '../src/game/buildRank';
import type { CaseFile, Lead, Preset } from '../src/game/caseTypes';
import { carryResolves, wordExhibits, type Answers } from '../src/game/links';
import { caseForRank } from '../src/game/rankStory';
import { setLang } from '../src/game/lang';

const PRESETS: Preset[] = ['junior', 'detective', 'inspector', 'chief'];
const BAD_TEXT = /undefined|NaN|\bnull\b|\[object|Infinity/;

/** Minutes after midnight of a four-digit clock answer. */
const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(2));
const atNight = (hhmm: string) => minutes(hhmm) >= 20 * 60 || minutes(hhmm) <= 5 * 60;

/**
 * What a lead's fixed fact says that the generated puzzle decides. Each returns a problem, or null when the puzzle agrees.
 * Keep one entry per fact that depends on the answer; a fact that only says where the answer leads needs none.
 */
const STORY_RULES: Record<string, (p: DecodePuzzle) => string | null> = {
  // "The mainland boat sailed long after the gate was locked." The gate hut is manned 10 PM to 10 AM.
  L2a: (p) => (atNight(p.answer) ? null : `the boat sails at ${p.answer}, but the fact says long after the gate was locked`),
  // "The patrol boat left just after the roster was rewritten. The change was made at night."
  C4c: (p) => (atNight(p.answer) ? null : `the patrol boat leaves at ${p.answer}, but the fact says at night`),
  // "The word on the note names the room where the page was copied: the copy house."
  I3c: (p) => (p.answer === 'நகலகம்' ? null : `the note says ${p.answer}, but the fact says it names the copy house (நகலகம்)`),
  // "The true copy shows Crane Shipping paid out more than it ever took in."
  C2b: (p) => {
    const d = p.data;
    if (d.variant !== 'daybook') return 'is no longer a day book';
    const good = [d.a, d.b].find((xs) => xs.reduce((s, v, i) => s + d.signs[i] * v, 0) % 11 === 0)!;
    const net = good.reduce((s, v, i) => s + d.signs[i] * v, 0);
    return net < 0 ? null : `the true copy took in $${net} more than it paid out, but the fact says it paid out more`;
  },
};

type Finding = { preset: Preset; seed: number; lead: string; problem: string };

const args = process.argv.slice(2);
const games = Number(args.find((a) => /^\d+$/.test(a)) ?? 200);
const file = args.find((a) => a.endsWith('.json')) ?? 'cases/case-01-harbor-ledger.json';
const cf: CaseFile = JSON.parse(readFileSync(file, 'utf8'));
const findings: Finding[] = [];
const samples: Record<string, { title: string; exhibits: unknown; question: string; answer: string; fact: unknown }> = {};
const fellBack: Record<string, number> = {};

for (const preset of PRESETS) {
  const cfr = caseForRank(cf, preset);
  const decodeLeads = cfr.leads.filter((l): l is Lead => l.type === 'decode');
  fellBack[preset] = 0;
  for (let g = 1; g <= games; g++) {
    let book;
    try {
      book = buildRankFresh(cf, preset, g * 7919).book;
    } catch (e) {
      fellBack[preset]++;
      findings.push({ preset, seed: g, lead: '-', problem: `no seed built, the shipped puzzles are used: ${(e as Error).message}` });
      continue;
    }
    const answers: Answers = {};
    for (const l of cfr.leads) if (book[`${l.id}:${preset}`]) answers[l.id] = book[`${l.id}:${preset}`] as Answers[string];
    for (const lead of decodeLeads) {
      const p = book[`${lead.id}:${preset}`] as DecodePuzzle | undefined;
      const add = (problem: string) => findings.push({ preset, seed: g, lead: lead.id, problem });
      if (!p) { add('not built'); continue; }
      if (!verifyDecode(p)) add('verifyDecode fails');
      if (p.via) {
        const bad = carryResolves(lead, preset, p, answers);
        if (bad) add(bad);
      }
      for (const lang of ['en', 'ta'] as const) {
        setLang(lang);
        for (const tone of ['crime', 'friendly'] as const) {
          const ex = wordExhibits(cfr, p, answers, tone);
          for (const e of ex) for (const line of [e.title, ...e.lines]) if (BAD_TEXT.test(line)) add(`${lang}/${tone} exhibit reads "${line.slice(0, 90)}"`);
          if (g === 1 && tone === 'crime') samples[`${lead.id}:${preset}:${lang}`] = { title: typeof lead.title === 'string' ? lead.title : lead.title.crime, exhibits: ex, question: p.question, answer: p.answer, fact: lead.fact };
        }
      }
      setLang('en');
      const rule = STORY_RULES[lead.id];
      const bad = rule?.(p);
      if (bad) add(`story: ${bad}`);
    }
  }
}

const byKind = new Map<string, number>();
for (const f of findings) {
  const k = `${f.preset} ${f.lead}: ${f.problem.replace(/\$?-?\d+/g, '#').replace(/"[^"]*"/g, '"…"')}`;
  byKind.set(k, (byKind.get(k) ?? 0) + 1);
}
for (const [k, n] of [...byKind].sort()) console.log(`${String(n).padStart(4)} × ${k}`);
console.log(`fell back to the shipped puzzles: ${PRESETS.map((p) => `${p} ${fellBack[p]}/${games}`).join(', ')}`);
if (process.env.OUT) writeFileSync(process.env.OUT, JSON.stringify({ games, findings, samples }, null, 1));
console.log(findings.length ? `${findings.length} findings in ${games} games per rank` : `no findings in ${games} games per rank`);
process.exit(findings.length ? 1 : 0);
