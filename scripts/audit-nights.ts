/**
 * Sweeps many seeds of the Night's Books prototype and re-checks every night from its data alone (auditNight):
 * one answer, no guessing, every record needed, the forgery provable by deduction, two ways in, difficulty caps.
 *
 *   npx tsx scripts/audit-nights.ts            200 seeds per size (4, 5, 6)
 *   SEEDS=1000 npx tsx scripts/audit-nights.ts
 */
import { auditNight, generateNight } from '../src/engine/nightsBooks';

const seeds = Number(process.env.SEEDS ?? 200);
let failed = 0;
for (const size of [4, 5, 6]) {
  const rounds: number[] = [];
  const lines: number[] = [];
  const forged: Record<string, number> = {};
  const starts: Record<string, number> = {};
  const groups: Record<string, number> = {};
  let dry = 0;
  let slowest = 0;
  let total = 0;
  for (let seed = 1; seed <= seeds; seed++) {
    const t = performance.now();
    const p = generateNight({ size, seed });
    const ms = performance.now() - t;
    slowest = Math.max(slowest, ms);
    total += ms;
    const problems = auditNight(p);
    if (problems.length) {
      failed++;
      console.log(`size ${size} seed ${seed}: ${problems.join('; ')}`);
    }
    rounds.push(p.stats.rounds);
    lines.push(p.lines.length);
    dry = Math.max(dry, p.stats.dry);
    forged[p.lines[p.forged].rec] = (forged[p.lines[p.forged].rec] ?? 0) + 1;
    const s = p.stats.starts.join('+');
    starts[s] = (starts[s] ?? 0) + 1;
    const g = p.stats.witnesses.map((w) => w.length).join('+');
    groups[g] = (groups[g] ?? 0) + 1;
  }
  const hist = (xs: number[]) => Object.entries(xs.reduce<Record<number, number>>((h, x) => ((h[x] = (h[x] ?? 0) + 1), h), {})).map(([k, v]) => `${k}:${v}`).join(' ');
  console.log(`\n${size}x${size}: ${seeds} nights, mean ${(total / seeds).toFixed(0)} ms, slowest ${slowest.toFixed(0)} ms`);
  console.log(`  deduction rounds  ${hist(rounds)}`);
  console.log(`  lines shown       ${hist(lines)}`);
  console.log(`  longest dry run   ${dry}`);
  console.log(`  forged record     ${JSON.stringify(forged)}`);
  console.log(`  ways in           ${JSON.stringify(starts)}`);
  console.log(`  witness groups    ${JSON.stringify(groups)}`);
}
console.log(failed ? `\n${failed} nights broke a promise` : '\nEvery night kept every promise.');
process.exit(failed ? 1 : 0);
