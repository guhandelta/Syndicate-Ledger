import { expect, test } from '@playwright/test';
import { carriedEvidence } from '../src/game/rankStory';
import { t } from '../src/game/text';
import { PRESET_RULES } from '../src/game/presets';
import { caseFor, cf, clearDialogs, solveLead, startCase } from './helpers';

const card = (page: import('@playwright/test').Page, id: string) => page.locator('article.lead', { has: page.locator('.lead-id', { hasText: id }) });

test('a trail of extras opens one step at a time after a main lead, pays nothing, and says nothing about what it is for', async ({ page }) => {
  await startCase(page, 'detective');
  await expect(card(page, 'LX3')).toHaveCount(0);
  await solveLead(page, 'detective', 'L1');
  await clearDialogs(page, { 'wants a word': 'Decline' });
  await solveLead(page, 'detective', 'L2');
  await clearDialogs(page, { 'wants a word': 'Decline', 'Lead closed: Where': 'Later' });
  await expect(card(page, 'LX3')).toBeVisible();
  // the second extra waits for the first
  await expect(card(page, 'LX4')).toHaveCount(0);
  await solveLead(page, 'detective', 'LX3');
  const dialog = page.getByRole('dialog');
  if (await dialog.count()) await expect(dialog).not.toContainText('A side lead pays');
  await clearDialogs(page);
  await expect(card(page, 'LX3').locator('.lead-state')).toHaveText('✓ Solved');
  await expect(card(page, 'LX4')).toBeVisible();
  // nothing on the card says what the extra is for
  await expect(card(page, 'LX4')).not.toContainText(/later|helps|pays/i);
});

test('a mark from a Detective extra is kept at the full bust and makes the Inspector lead cheaper', async ({ page }) => {
  await startCase(page, 'detective');
  const story = caseFor('detective');
  const boss = story.endings.find((e) => e.id === 'full-bust')!.accuse[0];
  await solveLead(page, 'detective', 'L1');
  await clearDialogs(page, { 'wants a word': 'Decline' });
  await solveLead(page, 'detective', 'LX2');
  await clearDialogs(page);
  for (const id of ['L2', 'L3', 'L4']) {
    await solveLead(page, 'detective', id);
    await clearDialogs(page, { 'wants a word': 'Decline', 'Lead closed: Where': 'Later' });
  }
  await page.getByRole('button', { name: 'Make an accusation' }).click();
  await page.getByRole('button', { name: new RegExp(cf.cast.find((c) => c.id === boss)!.name) }).click();
  for (const id of story.proof![boss].needs) {
    const title = id.startsWith('carried:') ? carriedEvidence(cf, 'detective')!.title : story.leads.find((l) => l.id === id)!.title;
    await page.getByLabel(t(title, PRESET_RULES.detective.tone)).check();
  }
  await page.getByRole('button', { name: 'Make the accusation' }).click();
  await expect(page.getByRole('heading', { name: /^Part uncovered:/ })).toBeVisible();
  const progress = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null'), `syndicate-ledger:case:${cf.id}`);
  expect(progress.marks).toEqual(['mark:cash-code']);
  // the next rank starts with the mark: the lead it names costs an hour less, and the card says nothing about why
  await page.getByRole('button', { name: 'Play again' }).click();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.getByRole('radio', { name: /Inspector/ }).click();
  await page.getByRole('button', { name: 'Open the case' }).click();
  await page.getByRole('button', { name: 'Go to the evidence board' }).click();
  const i2 = card(page, 'I2');
  await expect(i2).toBeVisible();
  const i1 = card(page, 'I1');
  await expect(i1.getByRole('button', { name: /Work this lead/ })).toContainText('(2 h)');
  await solveLead(page, 'inspector', 'I1');
  await clearDialogs(page, { 'wants a word': 'Decline', 'Lead closed: Where': 'Later' });
  await expect(i2.getByRole('button', { name: /Work this lead/ })).toContainText('(1 h)');
  // starting a new case at another rank straight after a win must not break
  expect(errors).toEqual([]);
});
