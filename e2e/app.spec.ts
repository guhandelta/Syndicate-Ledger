import type { GeneratedPuzzle } from '../src/engine/types';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { PRESET_RULES } from '../src/game/presets';
import { caseForRank } from '../src/game/rankStory';
import { newGame } from '../src/game/state';
import { t } from '../src/game/text';
import { book, cf, clearDialogs, GAME_URL, solveLead, startCase, unlockUpTo, workLead } from './helpers';

// @axe-core/playwright is typed against its own copy of Playwright
type AxePage = ConstructorParameters<typeof AxeBuilder>[0]['page'];

async function expectAccessible(page: Page) {
  const { violations } = await new AxeBuilder({ page: page as unknown as AxePage }).analyze();
  const serious = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(serious.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`)).toEqual([]);
}

test('a v1 save loads and continues', async ({ page }) => {
  const g = newGame(caseForRank(cf, 'inspector'), book, 'inspector');
  g.s.leads.I1.started = true;
  g.s.leads.I1.solved = true;
  g.s.hoursUsed = 2;
  await page.addInitScript((save) => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('syndicate-ledger:save:v1', save);
      sessionStorage.setItem('seeded', '1');
    }
  }, JSON.stringify(g.s));
  await page.goto(GAME_URL);
  await page.getByRole('button', { name: 'Continue case (Inspector)' }).click();
  await expect(page.locator('article.lead', { hasText: 'I1' }).locator('.lead-state')).toHaveText('✓ Solved');
  await expect(page.getByText('40 hours left, until dusk on Day 3')).toBeVisible();
});

test('progress survives a reload, and back returns to the board', async ({ page }) => {
  await startCase(page, 'junior');
  await solveLead(page, 'junior', 'J1');
  await clearDialogs(page, { 'wants a word': 'Decline' });
  await page.locator('article.lead', { hasText: 'J2' }).getByRole('button').click();
  await expect(page).toHaveURL(/#\/lead\/J2a$/);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/./);
  await expect(page.getByRole('textbox', { name: 'Your answer' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Leads' })).toBeVisible();
  await expect(page.locator('article.lead', { hasText: 'J1' }).locator('.lead-state')).toHaveText('✓ Solved');
});

test('pencil marks, undo and redo work from the keyboard', async ({ page }) => {
  await startCase(page, 'junior');
  await workLead(page, 'junior', 'J1', 1);
  const p = book['J1:junior'] as GeneratedPuzzle;
  const given = new Set(p.givens.map((x) => `${x.cell[0]},${x.cell[1]}`));
  const [r, c] = [...Array(p.size * p.size).keys()].map((i) => [Math.floor(i / p.size), i % p.size]).find(([r, c]) => !given.has(`${r},${c}`))!;
  const cell = page.locator('table.grid tbody tr').nth(r).locator('td').nth(c);
  await cell.click();
  await page.keyboard.press('p');
  await page.keyboard.press('1');
  await page.keyboard.press('2');
  await expect(cell.locator('.notes')).toHaveText('12');
  await page.keyboard.press('p');
  await page.keyboard.press('3');
  await expect(cell.locator('.val')).toHaveText('3');
  await page.keyboard.press('Control+z');
  await expect(cell.locator('.val')).toHaveCount(0);
  await page.keyboard.press('Control+Shift+z');
  await expect(cell.locator('.val')).toHaveText('3');
});

test('screens have no serious accessibility problems', async ({ page }) => {
  await page.goto(GAME_URL);
  await expectAccessible(page);
  await startCase(page, 'detective');
  await expectAccessible(page);
  await page.locator('article.lead', { hasText: 'L1' }).getByRole('button').click();
  await clearDialogs(page);
  await expectAccessible(page);
});

test('help opens from anywhere and follows the chosen rank', async ({ page }) => {
  await page.goto(GAME_URL);
  await page.getByRole('radio', { name: /Chief/ }).click();
  await page.getByRole('button', { name: 'Help', exact: true }).click();
  const help = page.getByRole('dialog', { name: /Help/ });
  await expect(help).toContainText('Chief rank');
  await help.getByRole('tab', { name: 'Your rank' }).click();
  await expect(help).toContainText('48 hours, until dusk on Day 3');
  await expectAccessible(page);
  await page.keyboard.press('Escape');
  await expect(help).toBeHidden();

  await startCase(page, 'junior');
  await page.keyboard.press('?');
  await help.getByRole('tab', { name: 'The case' }).click();
  await expect(help).toContainText('Open now');
  await expect(help).not.toContainText('hours');
  await help.getByRole('button', { name: 'Close help' }).click();
  await expect(help).toBeHidden();
});

test('a tip pops up after 5 minutes without a move, and says what to do there', async ({ page }) => {
  await page.clock.install();
  await startCase(page, 'junior');
  await page.clock.fastForward('04:00');
  await expect(page.getByRole('status', { name: 'Tip' })).toBeHidden();
  await page.clock.fastForward('01:10');
  const tip = page.getByRole('status', { name: 'Tip' });
  await expect(tip).toContainText('The evidence board');
  await expect(tip).toContainText(`Open ${t(cf.rankStories!.junior!.leads!.find((l) => l.id === 'J1')!.title, PRESET_RULES.junior.tone)}`);
  await tip.getByRole('button', { name: 'Dismiss tip' }).click();
  await expect(tip).toBeHidden();
  // any click starts the countdown again
  await page.clock.fastForward('03:00');
  await page.mouse.click(5, 300);
  await page.clock.fastForward('03:00');
  await expect(tip).toBeHidden();
});

test('the case notebook keeps notes across reloads, and typing in it does not touch the grid', async ({ page }) => {
  await startCase(page, 'junior');
  await workLead(page, 'junior', 'J1', 1);
  await page.locator('table.grid tbody td').first().click();
  const filled = await page.locator('table.grid .val').count();
  await page.getByRole('button', { name: 'Notebook', exact: true }).click();
  const notes = page.getByRole('textbox', { name: 'Your notes' });
  await expect(notes).toBeFocused();
  await page.getByRole('button', { name: '+ Clue' }).click();
  await page.keyboard.type('Meena 2 at 8pm');
  await expect(notes).toHaveValue('Clue (lead and fact): Meena 2 at 8pm');
  await expect(page.locator('table.grid .val')).toHaveCount(filled);
  await expect(page.getByText('Saved')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(notes).toBeHidden();
  await page.reload();
  await page.getByRole('button', { name: 'Notebook', exact: true }).click();
  await expect(notes).toHaveValue('Clue (lead and fact): Meena 2 at 8pm');
  await expectAccessible(page);
});

test('the What now? button shows what to do on the current screen, on demand', async ({ page }) => {
  await startCase(page, 'junior');
  const tip = page.getByRole('status', { name: 'Tip' });
  await expect(tip).toBeHidden();
  const ask = page.getByRole('button', { name: 'What now?' });
  await ask.click();
  await expect(tip).toContainText('The evidence board');
  await expect(tip).toContainText('You can:');
  await expect(tip).toContainText(`Open ${t(cf.rankStories!.junior!.leads!.find((l) => l.id === 'J1')!.title, PRESET_RULES.junior.tone)}`);
  await ask.click();
  await expect(tip).toBeHidden();
  await workLead(page, 'junior', 'J1', 1);
  await ask.click();
  await expect(tip).toContainText('Mark each witness statement True or Lie');
  await expect(tip).toContainText('Look at');
  await expectAccessible(page);
});

test('a returning player sees a welcome-back page, and can still start a new case', async ({ page }) => {
  const g = newGame(caseForRank(cf, 'inspector'), book, 'inspector');
  g.s.leads.I1.started = true;
  g.s.leads.I1.solved = true;
  g.s.hoursUsed = 2;
  await page.addInitScript((save) => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('syndicate-ledger:save:v1', save);
      sessionStorage.setItem('seeded', '1');
    }
  }, JSON.stringify(g.s));
  await page.goto(GAME_URL);
  await expect(page.getByRole('heading', { name: 'Welcome back, Inspector' })).toBeVisible();
  await expect(page.getByText('1 of 4 leads solved')).toBeVisible();
  await expect(page.getByRole('radiogroup', { name: 'Difficulty' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Start a new case' }).click();
  await expect(page.getByRole('radiogroup', { name: 'Difficulty' }).getByRole('radio')).toHaveCount(4);
  await page.getByRole('button', { name: 'Back to my case' }).click();
  await expect(page.getByRole('button', { name: 'Continue case (Inspector)' })).toBeVisible();
});

test('ranks open in order: Junior first, the rest locked until the part below is uncovered', async ({ page }) => {
  await page.goto(GAME_URL);
  const ranks = page.getByRole('radiogroup', { name: 'Difficulty' });
  await expect(ranks.getByRole('radio', { name: /Junior/ })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('heading', { name: 'The case so far: 0 parts uncovered' })).toBeVisible();
  // the board gives nothing away: only the question to work on now, and hidden slots for the rest
  const parts = page.locator('.case-board .parts');
  await expect(parts).toContainText('What happened to the festival coins?');
  await expect(parts).toContainText('There is more to this case');
  await expect(parts).not.toContainText('Who did it?');
  await expect(parts).not.toContainText(/of 4/);
  await expect(parts).not.toContainText('How did they hide it?');
  await expect(parts).not.toContainText('Who is really behind it');
  await ranks.getByRole('radio', { name: /Detective/ }).click();
  await expect(page.getByText('Detective opens once you solve the Junior part of the case.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open the case' })).toBeDisabled();
  // no character pick: who the player plays next is revealed at the handover
  await expect(page.getByRole('radiogroup', { name: 'Character' })).toHaveCount(0);
  await expectAccessible(page);

  await unlockUpTo(page, 'detective');
  await expect(page.getByRole('heading', { name: 'The case so far: 1 part uncovered' })).toBeVisible();
  // the part found is shown, the next question appears, and the ranks after it stay hidden
  await expect(parts).toContainText('The friendly face');
  await expect(parts).toContainText('Who did it?');
  await expect(parts).toContainText('There is more to this case');
  await expect(parts).not.toContainText('How did they hide it?');
  await expect(ranks.getByRole('radio', { name: /Detective/ })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('button', { name: 'Open the case' })).toBeEnabled();
});

test('the sound button and the M key mute, and the game plays with audio blocked', async ({ page }) => {
  // a browser with no Web Audio at all must change nothing
  await page.addInitScript(() => {
    delete (window as unknown as Record<string, unknown>).AudioContext;
    delete (window as unknown as Record<string, unknown>).webkitAudioContext;
  });
  await startCase(page, 'junior');
  const button = page.locator('.sound summary');
  await expect(button).toHaveAttribute('aria-label', 'Sound is on');
  await page.keyboard.press('m');
  await expect(button).toHaveAttribute('aria-label', 'Sound is off');
  await page.reload();
  await expect(page.locator('.sound summary')).toHaveAttribute('aria-label', 'Sound is off');
  await page.keyboard.press('m');
  await expect(page.locator('.sound summary')).toHaveAttribute('aria-label', 'Sound is on');
  await solveLead(page, 'junior', 'J1');
});

test('the background music has its own switch that survives a reload and leaves the other sounds on', async ({ page }) => {
  await startCase(page, 'junior');
  await page.locator('.sound summary').click();
  const music = page.getByLabel('Background music (N)');
  await expect(music).toBeChecked();
  await page.keyboard.press('n');
  await expect(music).not.toBeChecked();
  await expect(page.locator('.sound summary')).toHaveAttribute('aria-label', 'Sound is on');
  await page.reload();
  await page.locator('.sound summary').click();
  await expect(page.getByLabel('Background music (N)')).not.toBeChecked();
  await page.getByLabel('Background music (N)').check();
  await expect(page.getByLabel('Background music (N)')).toBeChecked();
});

test('closing a lead stamps it, shows who was caught lying, and the board pins it with a red string', async ({ page }) => {
  await startCase(page, 'junior');
  await solveLead(page, 'junior', 'J1');
  const modal = page.getByRole('dialog');
  await expect(modal.locator('.stamp')).toHaveText('CLOSED');
  await expect(modal.getByRole('list', { name: 'Caught lying' }).locator('li')).not.toHaveCount(0);
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'test-results/land-modal.png' });
  await clearDialogs(page, { 'wants a word': 'Decline' });
  await expect(page.locator('article.lead', { hasText: 'J1' }).locator('.pin')).toBeVisible();
  // a string needs two solved leads that follow each other
  await solveLead(page, 'junior', 'J2');
  await clearDialogs(page, { 'wants a word': 'Decline' });
  await expect(page.locator('svg.strings path')).toHaveCount(1);
  await page.waitForTimeout(1100);
  await page.locator('.lead-grid').screenshot({ path: 'test-results/land-board.png' });
});

test('the music and sound bed make sound, stay clear of clipping, and mute silences them', async ({ page }) => {
  // tee everything that reaches the speakers into one analyser so the test can measure it
  await page.addInitScript(() => {
    const w = window as unknown as { __tap?: AnalyserNode };
    const connect = AudioNode.prototype.connect as (this: AudioNode, ...a: unknown[]) => unknown;
    AudioNode.prototype.connect = function (this: AudioNode, dest: unknown, ...rest: unknown[]) {
      const ctx = this.context as AudioContext;
      if (dest === ctx.destination) {
        if (!w.__tap) {
          w.__tap = ctx.createAnalyser();
          w.__tap.fftSize = 2048;
        }
        connect.call(this, w.__tap);
      }
      return connect.call(this, dest, ...rest);
    } as typeof AudioNode.prototype.connect;
  });
  await startCase(page, 'junior');
  const measure = () =>
    page.evaluate(async () => {
      const an = (window as unknown as { __tap?: AnalyserNode }).__tap;
      if (!an) return { peak: -1, rms: -1 };
      const buf = new Float32Array(an.fftSize);
      let peak = 0;
      let sum = 0;
      let n = 0;
      for (let i = 0; i < 15; i++) {
        an.getFloatTimeDomainData(buf);
        for (const v of buf) {
          peak = Math.max(peak, Math.abs(v));
          sum += v * v;
          n++;
        }
        await new Promise((r) => setTimeout(r, 120));
      }
      return { peak, rms: Math.sqrt(sum / n) };
    });
  await page.waitForTimeout(2500);
  const on = await measure();
  expect(on.peak).toBeGreaterThan(0.002);
  expect(on.peak).toBeLessThan(0.9);
  await page.keyboard.press('m');
  await page.waitForTimeout(300);
  const off = await measure();
  expect(off.peak).toBeLessThan(0.0005);
  await page.keyboard.press('m');
});
