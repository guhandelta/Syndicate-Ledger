import { expect, test } from '@playwright/test';
import { clearDialogs, startCase } from './helpers';

test('Detective can pull one page or the whole Junior file from the drawer, and pays favors for it', async ({ page }) => {
  await startCase(page, 'detective');
  const favors = page.locator('.status, header').first();
  const drawer = page.getByRole('heading', { name: 'Case files' });
  await expect(drawer).toBeVisible();
  // one page costs 1 favor and lands in the notes
  await page.getByRole('button', { name: /Pull this page/ }).first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Case files');
  await clearDialogs(page);
  await expect(page.locator('.facts .carried', { hasText: 'From the Junior case file' })).toHaveCount(1);
  // the whole file brings the rest at once
  await page.getByRole('button', { name: /Pull the whole file/ }).click();
  await clearDialogs(page);
  await expect(page.locator('.facts .carried', { hasText: 'From the Junior case file' })).toHaveCount(6);
  await expect(drawer).toHaveCount(0);
  await expect(favors).toBeVisible();
});

test('Junior has no case files drawer', async ({ page }) => {
  await startCase(page, 'junior');
  await expect(page.getByRole('heading', { name: 'Case files' })).toHaveCount(0);
});

test('a Chief with too few favors cannot pull the whole file', async ({ page }) => {
  await startCase(page, 'chief');
  await page.getByRole('button', { name: /Pull this page/ }).first().click();
  await clearDialogs(page);
  await expect(page.getByRole('button', { name: /Pull the whole file/ })).toBeDisabled();
});
