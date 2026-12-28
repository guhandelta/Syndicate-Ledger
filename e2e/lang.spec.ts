import { expect, test } from '@playwright/test';
import { GAME_URL } from './helpers';

test('the language switch turns the start page Tamil and the choice stays after a reload', async ({ page }) => {
  await page.goto(GAME_URL);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('button', { name: 'Open the case' })).toBeVisible();

  await page.getByRole('radio', { name: 'தமிழ்' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ta');
  await expect(page.getByRole('button', { name: 'வழக்கைத் திறங்கள்' })).toBeVisible();
  await expect(page.getByRole('radio', { name: 'தமிழ்' })).toHaveAttribute('aria-checked', 'true');

  await page.reload();
  await expect(page.getByText('உங்கள் பதவியைத் தேர்ந்தெடுங்கள்')).toBeVisible();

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
