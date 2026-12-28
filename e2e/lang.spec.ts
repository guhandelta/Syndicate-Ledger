import { expect, test } from '@playwright/test';
import { GAME_URL, startCase } from './helpers';

test('the language is found in settings, not on the start page, and the choice stays after a reload', async ({ page }) => {
  await page.goto(GAME_URL);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('button', { name: 'Open the case' })).toBeVisible();
  // not upfront: the switch shows only once settings are opened
  await expect(page.getByRole('radio', { name: 'தமிழ்' })).toBeHidden();

  await page.getByLabel('Settings', { exact: true }).click();
  await page.getByRole('radio', { name: 'தமிழ்' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ta');
  await expect(page.getByRole('button', { name: 'வழக்கைத் திறங்கள்' })).toBeVisible();

  await page.reload();
  await expect(page.getByText('உங்கள் பதவியைத் தேர்ந்தெடுங்கள்')).toBeVisible();

  await page.getByLabel('அமைப்புகள்', { exact: true }).click();
  await expect(page.getByRole('radio', { name: 'தமிழ்' })).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('radio', { name: 'English' }).click();
  await expect(page.getByRole('button', { name: 'Open the case' })).toBeVisible();
});

test('a browser that asks for Tamil opens the game in Tamil', async ({ browser }) => {
  const context = await browser.newContext({ locale: 'ta-IN' });
  const page = await context.newPage();
  await page.goto(GAME_URL);
  await expect(page.locator('html')).toHaveAttribute('lang', 'ta');
  await expect(page.getByRole('button', { name: 'வழக்கைத் திறங்கள்' })).toBeVisible();
  await context.close();
});

test('the language can be changed from settings during a case too', async ({ page }) => {
  await startCase(page, 'junior');
  await page.locator('header.status').getByLabel('Settings', { exact: true }).click();
  await page.getByRole('radio', { name: 'தமிழ்' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ta');
});
