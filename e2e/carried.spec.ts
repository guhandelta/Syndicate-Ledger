import { expect, test } from '@playwright/test';
import { caseForRank } from '../src/game/rankStory';
import { newGame } from '../src/game/state';
import { book, cf, clearDialogs, GAME_URL, startCase } from './helpers';

test('Detective lists the facts its first lead leans on from Junior, on the board and in the evidence sheet', async ({ page }) => {
  await startCase(page, 'detective');
  const notes = page.locator('.facts .carried', { hasText: 'From your notes' });
  await expect(notes).toHaveCount(2);
  await expect(notes.first()).toContainText('CS-9: 9');
  await expect(notes.nth(1)).toContainText('how many coins Tip carried at 9 PM, the biggest bag of the night: 4');
  await expect(notes.nth(1)).toContainText('From the Junior case');
  // the same facts are on the evidence sheet while working the lead, before anything is solved
  await page.locator('article.lead', { hasText: 'L1' }).getByRole('button').click();
  await clearDialogs(page);
  await page.getByRole('button', { name: 'Evidence', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'Evidence' });
  await expect(sheet).toContainText('From your notes, the Junior case');
  await expect(sheet).toContainText('how many coins Tip carried at 9 PM, the biggest bag of the night: 4');
});

test('Junior has no notes from a rank below, and no evidence button before a lead is solved', async ({ page }) => {
  await startCase(page, 'junior');
  await expect(page.locator('.facts .carried', { hasText: 'From your notes' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Evidence', exact: true })).toHaveCount(0);
});

test('a save made before the side leads existed still loads and plays', async ({ page }) => {
  const g = newGame(caseForRank(cf, 'detective'), book, 'detective');
  for (const id of ['L1a', 'L1b', 'L1']) {
    g.s.leads[id].started = true;
    g.s.leads[id].solved = true;
  }
  // L1 took 2 steps: it is 2 AM, inside the gate hut's night-shift window
  g.s.hoursUsed = 2;
  delete g.s.leads.LS1;
  delete g.s.leads.LS2;
  await page.addInitScript((save) => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('syndicate-ledger:save:v1', save);
      sessionStorage.setItem('seeded', '1');
    }
  }, JSON.stringify(g.s));
  await page.goto(GAME_URL);
  await page.getByRole('button', { name: 'Continue case (Detective)' }).click();
  await expect(page.getByRole('heading', { name: 'Leads' })).toBeVisible();
  await expect(page.locator('article.lead', { hasText: 'L1' }).locator('.lead-state')).toHaveText('✓ Solved');
  await page.locator('article.lead', { hasText: 'L2' }).getByRole('button').click();
  await expect(page).toHaveURL(/#\/lead\/L2a$/);
});
