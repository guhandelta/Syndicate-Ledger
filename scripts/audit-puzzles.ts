/**
 * Puzzle audit: builds many puzzles of every decode variant (or the ones named) and checks each one.
 *
 *   npm run audit-puzzles                     every variant, 200 seeds per level, with and without carried numbers
 *   npm run audit-puzzles -- safe fuse 500    only these variants, 500 seeds per level
 *   OUT=audit.json npm run audit-puzzles      also writes the findings and one sample per variant and level
 *
 * Each variant runs in its own child process with a time limit, so a generator that never returns is reported, not waited on.
 * The checks: the stored answer follows from the data (`verifyDecode`), every carried number changes the answer
 * (`carryMatters`), no exhibit line reads "undefined", "NaN", "null" or "[object", no line is empty, and a few
 * checks of each variant's own made by a second, separate count (the safe, the informants, the crate floor, the Tamil
 * date and the day book are re-solved here from scratch; the நாழிகை boat never runs past the next sunrise).
 * The Tamil wording (decodeWords with the language set to Tamil) is read for the same faults.
 */
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { writeFileSync } from 'node:fs';
import { carryMatters, carrySlots, DECODE_VARIANTS, generateDecode, verifyDecode, type DecodePuzzle, type DecodeVariant } from '../src/engine/decode';
import { informantWorlds, safeRuleHolds, sweepPlacements, crossingMinutes } from '../src/engine/field';
import { moveTamilDate, TAMIL_MONTH_DAYS } from '../src/engine/almanac';
import { makeRng } from '../src/engine/rng';
import { decodeWords } from '../src/game/decodeWords';
import { setLang } from '../src/game/lang';

type Finding = { variant: string; level: number; seed: number; carry?: number[]; problem: string };
type Sample = { variant: string; level: number; seed: number; carry?: number[]; exhibits: { title: string; lines: string[] }[]; question: string; answer: string; ta?: { exhibits: { title: string; lines: string[] }[]; question: string } };
/** `retried`: carried numbers the generator turns down (it throws, or a number would not change the answer); the game then picks other numbers from the earlier answers, so these are not faults. */
type Result = { variant: string; built: number; retried: number; findings: Finding[]; samples: Sample[]; ms: number; last?: string };

const BAD_TEXT = /undefined|NaN|\bnull\b|\[object|Infinity/;

/** Problems in one puzzle beyond what verifyDecode checks: a second, separate count of each variant's own rule. */
function ownChecks(p: DecodePuzzle): string[] {
  const out: string[] = [];
  const d = p.data;
  if (d.variant === 'safe') {
    let n = 0;
    for (let x = 0; x < 10 ** d.length; x++) {
      const c = String(x).padStart(d.length, '0').split('').map(Number);
      if (new Set(c).size === c.length && d.rules.every((r) => safeRuleHolds(r, c))) n++;
    }
    if (n !== 1) out.push(`safe has ${n} codes`);
  } else if (d.variant === 'informants') {
    const culprits = new Set(informantWorlds(d).map((w) => w.culprit));
    if (culprits.size !== 1) out.push(`informants point at ${culprits.size} culprits`);
    if (new Set(d.names).size !== d.names.length) out.push('an informant is named twice');
  } else if (d.variant === 'sweep') {
    const n = sweepPlacements(d, 3).length;
    if (n !== 1) out.push(`crate floor has ${n} placements`);
  } else if (d.variant === 'crossing') {
    if (String(crossingMinutes(d.crew.map((c) => c.minutes))) !== p.answer) out.push('crossing answer is not the fewest minutes');
    if (new Set(d.crew.slice(2).map((c) => c.minutes)).size !== d.crew.length - 2) out.push('two of the crew walk at the same pace');
  } else if (d.variant === 'tamilDate') {
    if (d.day < 1 || d.day > TAMIL_MONTH_DAYS[d.month - 1]) out.push(`day ${d.day} is not in month ${d.month}`);
    // count day by day, separately from moveTamilDate's day-of-year sum
    let [m, day] = [d.month, d.day];
    for (let i = 0; i < d.days; i++) {
      if (d.direction === 1) { day++; if (day > TAMIL_MONTH_DAYS[m - 1]) { day = 1; m = (m % 12) + 1; } }
      else { day--; if (day < 1) { m = m === 1 ? 12 : m - 1; day = TAMIL_MONTH_DAYS[m - 1]; } }
    }
    const want = String(m).padStart(2, '0') + String(day).padStart(2, '0');
    if (want !== p.answer) out.push(`Tamil date counted by hand gives ${want}, not ${p.answer}`);
    const [m2, d2] = moveTamilDate(d.month, d.day, d.direction * d.days);
    if (m2 !== m || d2 !== day) out.push('moveTamilDate disagrees with the count by hand');
  } else if (d.variant === 'nazhigai') {
    if (d.ready + d.wait >= 60) out.push(`the boat sails at நாழிகை ${d.ready + d.wait}, past the next sunrise (60 to a day)`);
  } else if (d.variant === 'daybook') {
    const total = (xs: number[]) => xs.reduce((s, v, i) => s + d.signs[i] * v, 0);
    const passes = [d.a, d.b].filter((xs) => total(xs) % 11 === 0).length;
    if (passes !== 1) out.push(`${passes} copies of the day book divide by 11`);
    const lens = [...d.a, ...d.b].map((v) => String(v).length);
    if (new Set(lens).size !== 1) out.push('an amount has fewer digits than the others (a giveaway)');
  }
  return out;
}

function textProblems(where: string, ex: { title: string; lines: string[] }[], q: string): string[] {
  const out: string[] = [];
  for (const e of ex) {
    if (BAD_TEXT.test(e.title)) out.push(`${where} title "${e.title}"`);
    for (const l of e.lines) {
      if (!l.trim()) out.push(`${where}: an empty line in "${e.title}"`);
      else if (BAD_TEXT.test(l)) out.push(`${where}: "${l.slice(0, 80)}"`);
    }
  }
  if (!q.trim() || BAD_TEXT.test(q)) out.push(`${where} question "${q}"`);
  return out;
}

/** The carried numbers to try: none, the slot edges, two equal numbers, and a few drawn at random. */
function carries(variant: DecodeVariant, level: number, seed: number): (number[] | undefined)[] {
  const slots = carrySlots(variant, level);
  if (!slots.length) return [undefined];
  const rng = makeRng(seed * 31 + 7);
  const pick = () => slots.map(([lo, hi]) => rng.int(lo, hi));
  const lo = slots.map(([l]) => l);
  const hi = slots.map(([, h]) => h);
  const same = slots.map(() => Math.max(...lo));
  return seed % 10 === 0 ? [undefined, lo, hi, same, pick()] : [undefined, pick()];
}

function auditVariant(variant: DecodeVariant, perLevel: number): Result {
  const t0 = Date.now();
  const findings: Finding[] = [];
  const samples: Sample[] = [];
  let built = 0;
  let retried = 0;
  for (let level = 1; level <= 4; level++) {
    for (let seed = 1; seed <= perLevel; seed++) {
      for (const carry of carries(variant, level, seed)) {
        process.send?.({ progress: `${variant} level ${level} seed ${seed} carry ${carry?.join(',') ?? '-'}` });
        const at = { variant, level, seed, ...(carry ? { carry } : {}) };
        let p: DecodePuzzle;
        try {
          p = generateDecode({ variant, level, seed, carry });
        } catch (e) {
          if (carry && /carried|carry/.test((e as Error).message)) retried++;
          else findings.push({ ...at, problem: `throws: ${(e as Error).message}` });
          continue;
        }
        built++;
        const problems: string[] = [];
        if (!p.answer) problems.push('empty answer');
        if (!verifyDecode(p)) problems.push('verifyDecode fails');
        if (carry && !carryMatters(p)) retried++;
        problems.push(...ownChecks(p), ...textProblems('English', p.exhibits, p.question));
        setLang('ta');
        const ta = decodeWords(p);
        setLang('en');
        if (ta.exhibits !== p.exhibits) problems.push(...textProblems('Tamil', ta.exhibits, ta.question));
        for (const problem of problems) findings.push({ ...at, problem });
        if (seed === 1 && !carry) samples.push({ ...at, exhibits: p.exhibits, question: p.question, answer: p.answer, ...(ta.exhibits !== p.exhibits ? { ta } : {}) });
      }
    }
  }
  return { variant, built, retried, findings, samples, ms: Date.now() - t0 };
}

const CHILD = process.argv[2] === '--child';
if (CHILD) {
  // one variant, sent back to the parent; progress messages say where it is if it never returns
  process.send!({ done: auditVariant(process.argv[3] as DecodeVariant, Number(process.argv[4])) }, () => process.exit(0));
} else {
  const args = process.argv.slice(2);
  const perLevel = Number(args.find((a) => /^\d+$/.test(a)) ?? 200);
  const named = args.filter((a) => !/^\d+$/.test(a)) as DecodeVariant[];
  const variants = named.length ? named : DECODE_VARIANTS;
  const LIMIT_MS = Number(process.env.LIMIT_MS ?? 120000);
  const run = (variant: DecodeVariant) => new Promise<Result>((resolve) => {
    const w = fork(fileURLToPath(import.meta.url), ['--child', variant, String(perLevel)], { execArgv: process.execArgv });
    let last = '';
    const timer = setTimeout(() => {
      w.kill();
      resolve({ variant, built: 0, retried: 0, findings: [{ variant, level: 0, seed: 0, problem: `no answer within ${LIMIT_MS / 1000}s; stuck at ${last}` }], samples: [], ms: LIMIT_MS, last });
    }, LIMIT_MS);
    w.on('message', (m: { progress?: string; done?: Result }) => {
      if (m.progress) last = m.progress;
      if (m.done) { clearTimeout(timer); w.kill(); resolve(m.done); }
    });
    w.on('error', (e) => { clearTimeout(timer); resolve({ variant, built: 0, retried: 0, findings: [{ variant, level: 0, seed: 0, problem: `crashed: ${e.message} at ${last}` }], samples: [], ms: 0 }); });
  });
  const results: Result[] = [];
  const pool = Number(process.env.JOBS ?? 3);
  const queue = variants.slice();
  await Promise.all(Array.from({ length: pool }, async () => {
    while (queue.length) {
      const v = queue.shift()!;
      const r = await run(v);
      results.push(r);
      const kinds = [...new Set(r.findings.map((f) => f.problem.replace(/\d+/g, '#')))];
      console.log(`${r.findings.length ? 'FAIL' : 'ok  '} ${v.padEnd(12)} ${String(r.built).padStart(5)} built ${String(r.ms).padStart(6)} ms${r.retried ? `  (${r.retried} carries turned down, the game re-picks)` : ''}${kinds.length ? `  ${r.findings.length} findings: ${kinds.slice(0, 4).join(' | ')}` : ''}`);
    }
  }));
  if (process.env.OUT) writeFileSync(process.env.OUT, JSON.stringify(results.sort((a, b) => variants.indexOf(a.variant as DecodeVariant) - variants.indexOf(b.variant as DecodeVariant)), null, 1));
  const bad = results.reduce((n, r) => n + r.findings.length, 0);
  console.log(bad ? `${bad} findings` : 'no findings');
  process.exit(bad ? 1 : 0);
}
