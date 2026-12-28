import { expect, type Page } from '@playwright/test';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';
import { PRESETS, type CaseFile, type Preset } from '../src/game/caseTypes';
import type { CipherPuzzle } from '../src/engine/cipher';
import type { DecodePuzzle } from '../src/engine/decode';
import type { NetworkPuzzle } from '../src/engine/network';
import type { StakeoutPuzzle } from '../src/engine/stakeout';
import type { TimelinePuzzle } from '../src/engine/timeline';
import type { GeneratedPuzzle } from '../src/engine/types';
import { caseForRank } from '../src/game/rankStory';
import { chainOf } from '../src/game/state';

const readJson = (file: string) => JSON.parse(readFileSync(path.resolve(file), 'utf8'));
export const cf = readJson('cases/case-01-harbor-ledger.json') as CaseFile;
export const book = readJson('cases/case-01-harbor-ledger/puzzles.json') as Record<string, GeneratedPuzzle | TimelinePuzzle | NetworkPuzzle | CipherPuzzle | StakeoutPuzzle | DecodePuzzle>;
/** The case as one rank plays it: its own story's leads, proof and endings. */
export const caseFor = (preset: Preset) => caseForRank(cf, preset);
// the e2e plays the shipped puzzles (seed 0), because its solver reads them from puzzles.json; a test of fresh puzzles opens GAME_URL without it
// the game starts in Tamil; the checks read English, so the link asks for it (a player's own choice still wins)
export const GAME_URL = `${pathToFileURL(path.resolve('dist/syndicate-ledger.html')).href}?seed=0&lang=en`;
export const FRESH_URL = `${pathToFileURL(path.resolve('dist/syndicate-ledger.html')).href}?lang=en`;
/** The game as a new player opens it: no language asked for. */
export const PLAIN_URL = `${pathToFileURL(path.resolve('dist/syndicate-ledger.html')).href}?seed=0`;

export const PRESET_LABEL: Record<Preset, string> = { junior: 'Junior', detective: 'Detective', inspector: 'Inspector', chief: 'Chief' };

/** Clicks the primary button of every open dialog until none is left (news, offers, lead closed). */
export async function clearDialogs(page: Page, answers: Record<string, string> = {}) {
  const dialog = page.getByRole('dialog');
  while (await dialog.isVisible()) {
    const title = (await dialog.getByRole('heading').textContent()) ?? '';
    const pick = Object.entries(answers).find(([k]) => title.includes(k))?.[1];
    const button = pick ? dialog.getByRole('button', { name: pick, exact: true }) : dialog.locator('.btn.primary');
    await button.click();
  }
}

/** Ranks open in order, so playing a higher rank needs the parts below it uncovered first. */
export async function unlockUpTo(page: Page, preset: Preset) {
  const below = PRESETS.slice(0, PRESETS.indexOf(preset));
  const parts = Object.fromEntries(below.map((r) => [r, { ending: 'full-bust', at: '2026-11-16T00:00:00Z', character: 'detective' }]));
  await page.evaluate(
    ([key, value]) => localStorage.setItem(key, value),
    [`syndicate-ledger:case:${cf.id}`, JSON.stringify({ caseId: cf.id, parts })],
  );
  await page.reload();
}

export async function startCase(page: Page, preset: Preset) {
  await page.goto(GAME_URL);
  if (preset !== 'junior') await unlockUpTo(page, preset);
  await page.getByRole('radio', { name: new RegExp(PRESET_LABEL[preset]) }).click();
  await page.getByRole('button', { name: 'Open the case' }).click();
  await page.getByRole('button', { name: 'Go to the evidence board' }).click();
  await expect(page.getByRole('heading', { name: 'Leads' })).toBeVisible();
}

/**
 * Changes the saved game and reopens the case on `hash` (such as '#/town') with that save. The running game saves its
 * own copy after every change, so a save written straight into storage can be overwritten before the reload (seen on CI:
 * the town then opened without the change). Here the changed save is written by a script that runs before the game on
 * the reload, and that script is removed straight after, so a later reload in the test keeps what the game has saved since.
 */
export async function reopenWithSave(page: Page, hash: string, change: (save: Record<string, any>) => void) {
  const key = 'syndicate-ledger:save:v1';
  const save = JSON.parse((await page.evaluate((k) => localStorage.getItem(k), key))!);
  change(save);
  const script = await page.addInitScript(([k, value]) => localStorage.setItem(k, value), [key, JSON.stringify(save)]);
  await page.goto(GAME_URL + hash);
  await page.reload();
  await script.dispose();
}

/**
 * Opens a lead from the board and works it to the end: each puzzle of its chain in turn (a lead without steps is one puzzle),
 * filling in the solution, marking every statement and closing it.
 */
export async function solveLead(page: Page, preset: Preset, leadId: string) {
  await workLead(page, preset, leadId, chainOf(caseFor(preset), leadId).length);
}

/**
 * Opens a lead from the board and solves the first `count` puzzles of its chain. Stopping short leaves the next puzzle open
 * (`workLead(page, preset, 'J1', 1)` brings you to J1's own grid, behind its first puzzle).
 */
export async function workLead(page: Page, preset: Preset, leadId: string, count: number) {
  const card = page.locator('article.lead', { has: page.locator('.lead-id', { hasText: leadId }) });
  await card.getByRole('button').click();
  await clearDialogs(page);
  const steps = chainOf(caseFor(preset), leadId);
  for (const [i, step] of steps.slice(0, count).entries()) {
    const last = i === steps.length - 1;
    await solvePuzzle(page, preset, step.id, last ? 'Lead closed' : `Step ${i + 1} of ${steps.length} solved`);
    // the next puzzle of a chain opens straight from the message that says this one is solved
    if (!last) await page.getByRole('dialog').getByRole('button', { name: new RegExp(`^On to step ${i + 2}`) }).click();
  }
}

/** Fills in the open puzzle's solution, closes it, and checks the message that follows. */
export async function solvePuzzle(page: Page, preset: Preset, id: string, closed = 'Lead closed') {
  const p = book[`${id}:${preset}`];
  if (p.type === 'decode') {
    // a decode puzzle has no witnesses: type the answer and close it
    await page.getByRole('textbox', { name: 'Your answer' }).fill(p.answer);
    await page.getByRole('button', { name: /^(Close this lead|Solve this puzzle)$/ }).click();
    await expect(page.getByRole('dialog').getByRole('heading')).toContainText(closed);
    return;
  }
  if (p.type === 'timeline') {
    const moments = page.locator('ul.moments > li.moment');
    for (let m = 0; m < p.size; m++) if (!p.givens.some((g) => g.m === m)) await moments.nth(m).locator('select').selectOption(String(p.solution[m]));
  } else if (p.type === 'network') {
    const rows = page.locator('ul.pairs > li.pair');
    for (let k = 0; k < p.links.length; k++) await rows.nth(k).getByRole('button', { name: p.links[k] ? 'In contact' : 'Never', exact: true }).click();
  } else if (p.type === 'stakeout') {
    for (let r = 0; r < p.size; r++) if (!p.givens.some((g) => g.r === r)) await page.locator(`[data-stake="${r}-${p.cols[r]}"]`).click();
  } else if (p.type === 'cipher') {
    const slots = page.locator('ol.code > li.code-slot');
    for (let k = 0; k < p.size; k++) if (!p.givens.some((g) => g.p === k)) await slots.nth(k).locator('select').selectOption(String(p.code[k]));
  } else {
    const rows = page.locator('table.grid tbody tr');
    const given = new Set(p.givens.map((g) => `${g.cell[0]},${g.cell[1]}`));
    for (let r = 0; r < p.size; r++)
      for (let c = 0; c < p.size; c++) {
        if (given.has(`${r},${c}`)) continue;
        await rows.nth(r).locator('td').nth(c).click();
        await page.keyboard.press(String(p.solution[r][c]));
      }
  }
  const stmts = page.locator('ul.stmts > li.stmt:not(.paid)');
  await expect(stmts).toHaveCount(p.statements.length);
  for (let i = 0; i < p.statements.length; i++)
    await stmts.nth(i).getByRole('button', { name: p.truth[i] ? 'True' : 'Lie', exact: true }).click();
  await page.getByRole('button', { name: /^(Close this lead|Solve this puzzle)$/ }).click();
  await expect(page.getByRole('dialog').getByRole('heading')).toContainText(closed);
}
