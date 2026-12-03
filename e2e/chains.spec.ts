import { expect, test } from '@playwright/test';
import { carriedEvidence } from '../src/game/rankStory';
import { t } from '../src/game/text';
import { PRESET_RULES } from '../src/game/presets';
import { book, caseFor, cf, clearDialogs, GAME_URL, solveLead, startCase, unlockUpTo } from './helpers';

const card = (page: import('@playwright/test').Page, id: string) => page.locator('article.lead', { has: page.locator('.lead-id', { hasText: new RegExp(`^${id}$`) }) });

test('a lead is a chain of puzzles: each opens from the one before, quotes it, and only the last closes the lead', async ({ page }) => {
  await startCase(page, 'detective');
  // the board shows the lead once, by its name, and its first puzzle
  await expect(card(page, 'L1')).toContainText("Meena's cash box");
  await expect(card(page, 'L1')).toContainText('Puzzle 1 of 3');
  await expect(card(page, 'L1a')).toHaveCount(0);
  await expect(card(page, 'L2')).toContainText('Locked');
  await card(page, 'L1').getByRole('button', { name: /Work this lead \(8 h\)/ }).click();
  await clearDialogs(page);
  await expect(page.locator('.eyebrow')).toContainText('Puzzle 1 of 3');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText("Meena's wall calendar");
  await page.getByRole('textbox', { name: 'Your answer' }).fill(book['L1a:detective'].type === 'decode' ? book['L1a:detective'].answer : '');
  await page.getByRole('button', { name: 'Solve this puzzle' }).click();
  // a solved step is not a closed lead: the next puzzle is offered, and no time is spent on it
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading')).toHaveText('Step 1 of 3 solved');
  await dialog.getByRole('button', { name: 'Later' }).click();
  await expect(card(page, 'L1')).toContainText('Puzzle 2 of 3');
  await expect(card(page, 'L1').locator('.lead-state')).toHaveText('In progress');
  await expect(card(page, 'L2')).toContainText('Locked');
  // the finding is in the notes already
  await expect(page.locator('.facts').first()).toContainText("Meena's wall calendar");
  await card(page, 'L1').getByRole('button', { name: 'Keep working' }).click();
  await expect(page.locator('.eyebrow')).toContainText('Puzzle 2 of 3');
  // the second puzzle quotes the first one's answer as a pointer, not a number
  await expect(page.locator('.puzzle')).toContainText(/\$\[the \d(st|nd|rd|th) digit of the answer to “Meena's wall calendar”\]/);
});

test('closing the last puzzle of a chain closes the lead and opens the next; a side lead is a chain of two', async ({ page }) => {
  await startCase(page, 'detective');
  await solveLead(page, 'detective', 'L1');
  await expect(page.getByRole('dialog').getByRole('heading')).toHaveText("Lead closed: Meena's cash box");
  await clearDialogs(page, { 'wants a word': 'Decline' });
  await expect(card(page, 'L1').locator('.lead-state')).toHaveText('✓ Solved');
  await expect(card(page, 'L2')).toContainText('Puzzle 1 of 3');
  await solveLead(page, 'detective', 'L2');
  // Kane offers the crate count after the visitor book: a side lead of two puzzles
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Continue' }).click();
  await expect(dialog).toContainText('wants a word');
  await dialog.getByRole('button', { name: 'Accept' }).click();
  await clearDialogs(page);
  await expect(card(page, 'L2').locator('.lead-state')).toHaveText('✓ Solved');
  // the side lead is on the board as a chain of two, and works like any other chain
  await expect(card(page, 'LS1')).toContainText('Side lead');
  await expect(card(page, 'LS1')).toContainText('Puzzle 1 of 2');
  await expect(card(page, 'LS1a')).toHaveCount(0);
  await solveLead(page, 'detective', 'LS1');
  // a side lead's payment is not shown: only one side lead per rank pays, picked at random for each game
  await expect(page.getByRole('dialog')).toContainText('Lead closed');
  await clearDialogs(page);
  await expect(card(page, 'LS1').locator('.lead-state')).toHaveText('✓ Solved');
});

test('marks from the Detective chains are kept at the full bust and make the Inspector lead cheaper', async ({ page }) => {
  await startCase(page, 'detective');
  const story = caseFor('detective');
  const boss = story.endings.find((e) => e.id === 'full-bust')!.accuse[0];
  for (const id of ['L1', 'L2', 'L3', 'L4']) {
    await solveLead(page, 'detective', id);
    await clearDialogs(page, { 'wants a word': 'Decline', 'Lead closed: Where': 'Later' });
  }
  await page.getByRole('button', { name: 'Make an accusation' }).click();
  await page.getByRole('button', { name: new RegExp(cf.cast.find((c) => c.id === boss)!.name) }).click();
  for (const id of story.proof![boss].needs) {
    const lead = story.leads.find((l) => l.id === id);
    const title = id.startsWith('carried:') ? carriedEvidence(cf, 'detective')!.title : (lead!.heading ?? lead!.title);
    await page.getByLabel(t(title, PRESET_RULES.detective.tone)).check();
  }
  await page.getByRole('button', { name: 'Make the accusation' }).click();
  await expect(page.getByRole('heading', { name: /^Part uncovered:/ })).toBeVisible();
  const progress = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null'), `syndicate-ledger:case:${cf.id}`);
  expect(progress.marks).toEqual(['mark:cash-code', 'mark:ferry-late', 'mark:slip-count', 'mark:berth-tag']);
  // the next rank starts with the marks: every Inspector lead has one hour off, and the card says nothing about why
  await page.getByRole('button', { name: 'Play again' }).click();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.getByRole('radio', { name: /Inspector/ }).click();
  await page.getByRole('button', { name: 'Open the case' }).click();
  await page.getByRole('button', { name: 'Go to the evidence board' }).click();
  const i2 = card(page, 'I2');
  await expect(i2).toBeVisible();
  const i1 = card(page, 'I1');
  await expect(i1.getByRole('button', { name: /Work this lead/ })).toContainText('(4 h)');
  await solveLead(page, 'inspector', 'I1');
  await clearDialogs(page, { 'wants a word': 'Decline', 'Lead closed: Where': 'Later' });
  await expect(i2.getByRole('button', { name: /Work this lead/ })).toContainText('(4 h)');
  // starting a new case at another rank straight after a win must not break
  expect(errors).toEqual([]);
});

test('Junior plays two puzzles to a lead: a short decode puzzle, then the lead\'s own grid', async ({ page }) => {
  await startCase(page, 'junior');
  await expect(card(page, 'J1')).toContainText('Puzzle 1 of 2');
  await expect(card(page, 'J1a')).toHaveCount(0);
  await solveLead(page, 'junior', 'J1');
  await clearDialogs(page, { 'wants a word': 'Decline' });
  await expect(card(page, 'J1').locator('.lead-state')).toHaveText('✓ Solved');
  await expect(card(page, 'J2')).toContainText('Puzzle 1 of 2');
  // the first Junior step of the next lead quotes the answers before it as pointers
  await card(page, 'J2').getByRole('button', { name: /Work this lead/ }).click();
  await clearDialogs(page);
  await expect(page.locator('.puzzle')).toContainText(/digit of the answer to “/);
});

test('Inspector plays three puzzles to its first lead, and the later leads stay locked', async ({ page }) => {
  await startCase(page, 'inspector');
  await expect(card(page, 'I1')).toContainText('Puzzle 1 of 3');
  await expect(card(page, 'I1')).toContainText("Crane's alibi dinner");
  await expect(card(page, 'I3')).toContainText('Locked');
  await solveLead(page, 'inspector', 'I1');
  await clearDialogs(page, { 'wants a word': 'Decline' });
  await expect(card(page, 'I2')).toContainText('Puzzle 1 of 3');
});

test('Chief plays chains of three and four puzzles, with the same pointers back', async ({ page }) => {
  await startCase(page, 'chief');
  await expect(card(page, 'C1')).toContainText('Puzzle 1 of 3');
  await expect(card(page, 'C2')).toContainText('Locked');
  await solveLead(page, 'chief', 'C1');
  await clearDialogs(page, { 'wants a word': 'Decline' });
  await expect(card(page, 'C2')).toContainText('Puzzle 1 of 4');
});

test('the answer box of a decode puzzle takes digits and Backspace like any text box', async ({ page }) => {
  await startCase(page, 'detective');
  await page.locator('article.lead', { has: page.locator('.lead-id', { hasText: /^L1$/ }) }).getByRole('button', { name: /Work this lead/ }).click();
  await clearDialogs(page);
  const box = page.getByRole('textbox', { name: 'Your answer' });
  await box.click();
  await page.keyboard.type('6512');
  await expect(box).toHaveValue('6512');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Backspace');
  await expect(box).toHaveValue('65');
});
