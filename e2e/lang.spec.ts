import { expect, test } from '@playwright/test';
import { GAME_URL, startCase, workLead } from './helpers';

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

test('Tamil is drawn with the bundled Tamil font and the page does not scroll sideways', async ({ browser }) => {
  const context = await browser.newContext({ locale: 'ta-IN' });
  const page = await context.newPage();
  await page.goto(GAME_URL);
  await expect(page.getByRole('button', { name: 'வழக்கைத் திறங்கள்' })).toBeVisible();
  const loaded = await page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/['"]/g, ''));
  });
  expect(loaded).toContain('Noto Sans Tamil');
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(wide).toBeLessThanOrEqual(0);
  await context.close();
});

test('once the Junior part is uncovered the language is fixed until the case is closed', async ({ page }) => {
  await page.goto(GAME_URL);
  // the Junior part won, as the verdict screen records it
  await page.evaluate(() => {
    const caseId = 'case-01-harbor-ledger';
    localStorage.setItem(`syndicate-ledger:case:${caseId}`, JSON.stringify({ caseId, parts: { junior: { ending: 'full-bust', at: '2026-12-28' } } }));
  });
  await page.reload();
  await page.getByLabel('Settings', { exact: true }).click();
  await expect(page.getByRole('radio', { name: 'தமிழ்' })).toBeDisabled();
  await expect(page.getByText('The language is set for this case now.')).toBeVisible();
});

test('a Tamil case board and help read with Tamil labels', async ({ browser }) => {
  const context = await browser.newContext({ locale: 'ta-IN' });
  const page = await context.newPage();
  await page.goto(GAME_URL);
  await page.getByRole('button', { name: 'வழக்கைத் திறங்கள்' }).click();
  await page.getByRole('button', { name: 'சான்றுப் பலகைக்குச் செல்லுங்கள்' }).click();
  await expect(page.getByRole('heading', { name: 'தடயங்கள்' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'குற்றம் சாட்டுங்கள்' })).toBeVisible();
  await expect(page.getByText('இளம் துப்பறிவாளருக்குக் கடிகாரம் இல்லை')).toBeVisible();
  await page.getByRole('button', { name: 'உதவி', exact: true }).click();
  await expect(page.getByRole('tab', { name: 'கட்டுப்பாடுகள்' })).toBeVisible();
  await context.close();
});

test('witness statements of a generated puzzle read in Tamil', async ({ page }) => {
  await startCase(page, 'junior');
  // the first step of J1 is a code; behind it is J1's own grid of witness statements
  await workLead(page, 'junior', 'J1', 1);
  await expect(page.locator('table.grid')).toBeVisible();
  await page.evaluate(() => localStorage.setItem('syndicate-ledger:lang', 'ta'));
  await page.reload();
  const card = page.locator('article.lead', { has: page.locator('.lead-id', { hasText: 'J1' }) });
  if (await card.isVisible()) await card.getByRole('button').click();
  await expect(page.locator('table.grid')).toBeVisible();
  const text = await page.locator('main').innerText();
  expect(text).toMatch(/கைமாற்றினார்|கைமாற்றவில்லை|இருந்தார்|இருந்தனர்/);
  // the fish market cash book is an old ledger: its amounts are in Tamil digits, with a key beside it
  await expect(page.locator('.numeral-key')).toContainText('எண் சாவி');
  expect(text).toMatch(/[௧-௯] காசு/);
});
