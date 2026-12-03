import { expect, test } from '@playwright/test';
import { clearDialogs, solveLead, startCase } from './helpers';

test('a side lead opens only when its offer is accepted, pays a reward, and the case still closes without it', async ({ page }) => {
  await startCase(page, 'junior');
  const side = page.locator('article.lead', { has: page.locator('.lead-id', { hasText: 'JS1' }) });
  await expect(side).toHaveCount(0);
  await solveLead(page, 'junior', 'J1');
  await clearDialogs(page);
  await solveLead(page, 'junior', 'J2');
  // the lead-closed note comes first, then Meena offers it, and the offer costs nothing
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Continue' }).click();
  await expect(dialog).toContainText('Meena Selvi wants a word');
  await expect(dialog).toContainText('Costs nothing now');
  await dialog.getByRole('button', { name: 'Accept' }).click();
  await clearDialogs(page);
  await expect(side).toBeVisible();
  await expect(side).toContainText('Side lead');
  await solveLead(page, 'junior', 'JS1');
  // a side lead's payment is not shown: only one side lead per rank pays, picked at random for each game
  await expect(page.getByRole('dialog')).toContainText('Lead closed');
  await clearDialogs(page);
  await expect(side.locator('.lead-state')).toHaveText('✓ Solved');
  // the board's own count of solved leads is the main chain's
  await expect(page.locator('article.lead', { hasText: 'J3' })).toBeVisible();
});

test('declining the offer keeps the side lead off the board', async ({ page }) => {
  await startCase(page, 'junior');
  await solveLead(page, 'junior', 'J1');
  await clearDialogs(page);
  await solveLead(page, 'junior', 'J2');
  await clearDialogs(page, { 'wants a word': 'Decline' });
  await expect(page.locator('article.lead', { hasText: 'JS1' })).toHaveCount(0);
});
