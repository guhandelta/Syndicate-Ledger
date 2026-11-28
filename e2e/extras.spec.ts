import { expect, test } from '@playwright/test';
import { clearDialogs, solveLead, startCase } from './helpers';

test('a trail extra opens when its main lead is solved, pays nothing, and says nothing about what it is for', async ({ page }) => {
  await startCase(page, 'detective');
  const extra = page.locator('article.lead', { has: page.locator('.lead-id', { hasText: 'LX1' }) });
  await expect(extra).toHaveCount(0);
  await solveLead(page, 'detective', 'L1');
  await clearDialogs(page);
  await expect(extra).toBeVisible();
  await solveLead(page, 'detective', 'LX1');
  // no reward note: the dialog (if any) never mentions a payoff
  const dialog = page.getByRole('dialog');
  if (await dialog.count()) await expect(dialog).not.toContainText('A side lead pays');
  await clearDialogs(page);
  await expect(extra.locator('.lead-state')).toHaveText('✓ Solved');
});
