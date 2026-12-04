/**
 * Prints what a case's town gives each rank and what it still has to supply (rules E1 and E4).
 * Usage: npm run kit -- cases/case-01-harbor-ledger.json
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { CaseFile } from '../src/game/caseTypes';
import { caseKit, kitText } from '../src/town/caseKit';
import type { Town } from '../src/town/townTypes';

const file = process.argv[2] ?? 'cases/case-01-harbor-ledger.json';
const cf: CaseFile = JSON.parse(readFileSync(file, 'utf8'));
const townPath = join(dirname(file), cf.id, 'town.json');
if (!existsSync(townPath)) {
  console.error(`${cf.id} has no town.json yet: start from docs/CASE-KIT.md`);
  process.exit(1);
}
const kit = caseKit(JSON.parse(readFileSync(townPath, 'utf8')) as Town, cf);
console.log(kitText(kit));
process.exit(kit.gaps.length ? 1 : 0);
