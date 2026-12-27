import { expect, test } from '@playwright/test';
import { GAME_URL, clearDialogs, startCase } from './helpers';

// The town is for PC screens; phones keep the evidence board.
test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'PC only');
});

test('walk to the fish market, talk to a witness and open the first lead from its door', async ({ page }) => {
  // the town renders in software on CI, so a walk can take a while
  test.setTimeout(240_000);
  await startCase(page, 'junior');
  await page.getByRole('button', { name: /Walk the town/ }).click();
  await expect(page).toHaveURL(/#\/town$/);
  await expect(page.locator('canvas.town-canvas')).toBeVisible();
  await expect(page.locator('.town-fallback')).toHaveCount(0);

  // straight north from the start is the Fish hall door
  const prompt = page.locator('.town-prompt');
  await page.keyboard.down('ArrowUp');
  await expect(prompt).toContainText('Fish hall', { timeout: 30_000 });
  await page.keyboard.up('ArrowUp');
  await expect(prompt).toContainText('work "The festival notebook"');

  // E at the door starts the lead (Junior plays without a clock)
  await page.keyboard.press('KeyE');
  await expect(page).toHaveURL(/#\/lead\/J1a$/);

  // back out: the detective is still at the door
  await page.getByRole('button', { name: '← Town' }).click();
  await expect(page).toHaveURL(/#\/town$/);
  await expect(prompt).toContainText('keep working on "The festival notebook"');

  // Meena stands just west of the door
  await page.keyboard.down('ArrowLeft');
  await expect(prompt).toContainText('Talk to Meena Selvi', { timeout: 30_000 });
  await page.keyboard.up('ArrowLeft');
  await page.keyboard.press('KeyE');
  const talk = page.getByRole('dialog');
  await expect(talk.getByRole('heading')).toHaveText('Meena Selvi');
  await expect(talk).toContainText('Has statements in: J1 The festival notebook');
  // ask Meena what she thinks of Kane: the answer comes with how she says it
  await talk.getByRole('group', { name: 'Ask about someone' }).getByRole('button', { name: 'Kane Hollis' }).click();
  await expect(talk).toContainText('Kane is grumpy... I think he was near my stall that night.');
  // the words appear one by one and the whole line ends up on screen (slow on CI while the town renders in software)
  await expect(talk.locator('.spoken').last()).toHaveAttribute('data-done', 'true', { timeout: 20_000 });
  await page.keyboard.press('Escape');
  await expect(talk).toHaveCount(0);

  // camera switch and the way back to the board
  await page.keyboard.press('KeyC');
  await expect(page.getByRole('button', { name: /Camera: Behind/ })).toBeVisible();
  await page.keyboard.press('KeyB');
  await expect(page.getByRole('heading', { name: 'Leads' })).toBeVisible();
  // what Meena said is kept on Kane's card
  await expect(page.getByRole('list', { name: 'What others say about Kane Hollis' })).toContainText('Meena Selvi:');
});

test('story shots play once when new leads open, and can be skipped', async ({ page }) => {
  // the town renders in software on CI, so a walk can take a while
  test.setTimeout(240_000);
  await startCase(page, 'detective');
  // close the first two leads in the save, then come back straight into the town
  await page.evaluate(() => {
    const key = 'syndicate-ledger:save:v1';
    const save = JSON.parse(localStorage.getItem(key)!);
    save.leads.L1.started = true;
    save.leads.L1.solved = true;
    save.leads.L2.started = true;
    save.leads.L2.solved = true;
    localStorage.setItem(key, JSON.stringify(save));
  });
  await page.goto(GAME_URL + '#/town');
  await page.reload();

  const caption = page.locator('.shot-caption');
  await expect(caption).toContainText('camera post', { timeout: 30_000 });
  await expect(page.locator('.town-prompt')).toHaveCount(0);
  await page.keyboard.press('KeyE');
  await expect(caption).toContainText('Net loft', { timeout: 30_000 });
  await page.getByRole('button', { name: /Skip/ }).click();
  await expect(page.getByRole('button', { name: /Camera: Angled/ })).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('syndicate-ledger:save:v1')!).shotsSeen)).toEqual(['cameras-open', 'lockup-open']);

  // seen shots stay seen
  await page.reload();
  await expect(page.getByRole('button', { name: /Camera: Angled/ })).toBeVisible();
  await page.waitForTimeout(3000);
  await expect(caption).toHaveCount(0);
});

test('look closely at a clue object: turn it, light it, and it lands in the Notebook once', async ({ page }) => {
  // the town renders in software on CI, so a walk can take a while: allow it, and run (Shift)
  test.setTimeout(240_000);
  await startCase(page, 'detective');
  await page.getByRole('button', { name: /Walk the town/ }).click();
  await expect(page.locator('canvas.town-canvas')).toBeVisible();
  const prompt = page.locator('.town-prompt');
  await page.keyboard.down('Shift');
  await page.keyboard.down('ArrowUp');
  await expect(prompt).toContainText('Fish hall', { timeout: 30_000 });
  await page.keyboard.up('ArrowUp');
  // the cash box lies a little east of the fish hall door
  await page.keyboard.down('ArrowRight');
  await expect(prompt).toContainText("Look closely at Meena's cash box", { timeout: 30_000 });
  await page.keyboard.up('ArrowRight');
  await page.keyboard.up('Shift');
  await page.keyboard.press('KeyE');

  const closeup = page.getByRole('dialog', { name: /Close look/ });
  await expect(closeup).toContainText('lock has been forced');
  // a torn slip: swap the pieces into reading order and it reads whole (flavour only)
  const expected = ['Fish hall, daily takings slip', 'torn in two when the lid was forced,', 'so only half of it is left to read.'];
  const pieces = closeup.locator('.piece');
  await expect(pieces).toHaveCount(3);
  await expect(closeup.locator('.joined')).toHaveCount(0);
  for (let i = 0; i < expected.length; i++) {
    const texts = await pieces.allInnerTexts();
    if (texts[i] !== expected[i]) {
      await pieces.nth(i).click();
      await pieces.nth(texts.indexOf(expected[i])).click();
    }
  }
  await expect(closeup.locator('.joined')).toContainText('daily takings slip');
  await page.keyboard.press('KeyT');
  await expect(closeup).toContainText('V.L. at ten');
  const faint = closeup.locator('.faint');
  await expect(faint).toHaveCSS('color', 'rgba(0, 0, 0, 0)');
  await page.keyboard.press('KeyL');
  await expect(faint).not.toHaveCSS('color', 'rgba(0, 0, 0, 0)');
  await page.screenshot({ path: 'test-results/closeup-cash-box.png' });

  // walking is paused while it is held; E puts it back and the walk goes on
  await page.keyboard.press('KeyE');
  await expect(closeup).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('syndicate-ledger:save:v1')!).found)).toEqual(['cash-box']);
  await page.getByRole('button', { name: 'Notebook' }).click();
  const notes = page.getByLabel('Your notes');
  await expect(notes).toHaveValue(/Meena's cash box: forced and counted twice/);
  await expect(notes).toHaveValue(/Meena's cash box, pieced together: Fish hall, daily takings slip/);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('syndicate-ledger:save:v1')!).pieced)).toEqual(['cash-box']);

  // looking again adds nothing
  await page.keyboard.press('Escape');
  await page.keyboard.press('KeyE');
  await expect(closeup).toBeVisible();
  await page.keyboard.press('Escape');
  expect((await notes.inputValue()).match(/cash box: forced/g)).toHaveLength(1);
});

test('a toy swings and speaks and changes nothing; a rumor spot repeats what the board says', async ({ page }) => {
  // the town renders in software on CI, so a walk can take a while: allow it, and run (Shift)
  test.setTimeout(240_000);
  await startCase(page, 'detective');
  await page.getByRole('button', { name: /Walk the town/ }).click();
  await expect(page.locator('canvas.town-canvas')).toBeVisible();
  const prompt = page.locator('.town-prompt');
  const save = () => page.evaluate(() => localStorage.getItem('syndicate-ledger:save:v1'));
  const before = await save();

  // the harbor bell stands just east of the start, away from the people who walk the street
  await page.keyboard.down('Shift');
  await page.keyboard.down('ArrowRight');
  await expect(prompt).toContainText('Use The harbor bell', { timeout: 60_000 });
  await page.keyboard.up('ArrowRight');
  await page.keyboard.up('Shift');
  await page.keyboard.press('KeyE');
  await expect(prompt).toContainText('The bell rings out over the water');
  // it settles again, and the game's save is exactly as it was
  await expect(prompt).toContainText('Use The harbor bell', { timeout: 10_000 });
  expect(await save()).toBe(before);

  // the dockhands by the Net loft say what the Rumors list on the board says
  await page.getByRole('button', { name: /Case board/ }).click();
  const board = await page.locator('ul.rumors').innerText();
  expect(board).toContain('Tip was seen counting the planks of a rowing boat');
  // a reload puts the detective back at the start of the street
  await page.goto(GAME_URL + '#/town');
  await page.reload();
  await expect(page.locator('canvas.town-canvas')).toBeVisible();
  await page.keyboard.down('Shift');
  await page.keyboard.down('ArrowUp');
  await expect(prompt).toContainText('Fish hall', { timeout: 30_000 });
  await page.keyboard.up('ArrowUp');
  await page.keyboard.down('ArrowRight');
  await expect(prompt).toContainText('Listen in: Dockhands at the nets', { timeout: 60_000 });
  await page.keyboard.up('ArrowRight');
  await page.keyboard.up('Shift');
  await page.keyboard.press('KeyE');
  const card = page.getByRole('dialog', { name: /Overheard/ });
  await expect(card).toContainText('Tip was seen counting the planks of a rowing boat');
  await page.screenshot({ path: 'test-results/overheard.png' });
  await page.keyboard.press('KeyE');
  await expect(card).toHaveCount(0);
});

test('pocket a keepsake into the satchel: it leaves the street and nothing else changes', async ({ page }) => {
  test.setTimeout(240_000);
  await startCase(page, 'detective');
  await page.getByRole('button', { name: /Walk the town/ }).click();
  await expect(page.locator('canvas.town-canvas')).toBeVisible();
  const prompt = page.locator('.town-prompt');
  await expect(page.getByRole('button', { name: /Satchel \(0\)/ })).toBeVisible();
  await page.keyboard.down('Shift');
  await page.keyboard.down('ArrowLeft');
  await expect(prompt).toContainText('Pocket A gull feather', { timeout: 60_000 });
  await page.keyboard.up('ArrowLeft');
  await page.keyboard.up('Shift');
  await page.keyboard.press('KeyE');
  await expect(page.getByRole('button', { name: /Satchel \(1\)/ })).toBeVisible();
  await expect(page.locator('.town-prompt', { hasText: 'gull feather' })).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('syndicate-ledger:save:v1')!).keepsakes)).toEqual(['gull-feather']);
  await page.keyboard.press('KeyI');
  const satchel = page.getByRole('dialog', { name: 'Your satchel' });
  await expect(satchel).toContainText('A gull feather');
  await page.keyboard.press('Escape');
  await expect(satchel).toHaveCount(0);
  await page.getByRole('button', { name: 'Notebook' }).click();
  await expect(page.getByLabel('Your notes')).toHaveValue(/Pocketed A gull feather/);
});

test('solving a lead changes the world: a mark appears beside its door once, with a line', async ({ page }) => {
  test.setTimeout(240_000);
  await startCase(page, 'detective');
  await page.evaluate(() => {
    const key = 'syndicate-ledger:save:v1';
    const save = JSON.parse(localStorage.getItem(key)!);
    save.leads.L1.started = true;
    save.leads.L1.solved = true;
    save.shotsSeen = ['cameras-open', 'lockup-open', 'lockup-open'];
    localStorage.setItem(key, JSON.stringify(save));
  });
  await page.goto(GAME_URL + '#/town');
  await page.reload();
  const skip = page.getByRole('button', { name: /Skip/ });
  if (await skip.isVisible().catch(() => false)) await skip.click();
  // DIAGNOSTIC (temporary): log what the town shows every 2 s while waiting for the payoff line
  const diag = setInterval(() => {
    void page
      .evaluate(() => {
        const save = JSON.parse(localStorage.getItem('syndicate-ledger:save:v1') ?? '{}');
        return JSON.stringify({
          t: Math.round(performance.now()),
          url: location.hash,
          stage: (document.querySelector('.town-stage') as HTMLElement | null)?.innerText.slice(0, 300),
          dialogs: [...document.querySelectorAll('[role=dialog]')].map((d) => (d as HTMLElement).innerText.slice(0, 200)),
          fallback: !!document.querySelector('.town-fallback'),
          payoffsSeen: save.payoffsSeen,
          shotsSeen: save.shotsSeen,
          clock: save.clock ?? save.time ?? save.steps,
        });
      })
      .then((s) => console.log('DIAG', s))
      .catch(() => undefined);
  }, 2000);
  await expect(page.locator('.town-prompt.payoff')).toBeVisible({ timeout: 30_000 }).finally(() => clearInterval(diag));
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('syndicate-ledger:save:v1')!).payoffsSeen), { timeout: 15_000 }).toHaveLength(1);
  // once only: after a reload the line is not shown again
  await page.reload();
  await page.waitForTimeout(4000);
  await expect(page.locator('.town-prompt.payoff')).toHaveCount(0);
});

test('a puzzle says where it comes from', async ({ page }) => {
  await startCase(page, 'detective');
  await page.locator('article.lead', { has: page.locator('.lead-id', { hasText: 'L1' }) }).getByRole('button').click();
  await clearDialogs(page);
  await expect(page.locator('p.home')).toHaveText("Comes from: Meena's cash box");
});

test('the board hides the town link on phone-sized screens', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await startCase(page, 'inspector');
  await expect(page.getByRole('button', { name: /Walk the town/ })).toBeHidden();
});

test('the mouse swings the camera around the detective and the wheel zooms, while the keys still walk', async ({ page }) => {
  test.setTimeout(240_000);
  await startCase(page, 'junior');
  await page.getByRole('button', { name: /Walk the town/ }).click();
  const canvas = page.locator('canvas.town-canvas');
  await expect(canvas).toBeVisible();
  await expect(page.getByRole('button', { name: /Camera: Angled/ })).toBeVisible();
  // let the opening wide shot finish
  await page.waitForTimeout(2200);

  // a right-button drag over the town switches to the follow camera; no menu pops up
  const box = (await canvas.boundingBox())!;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down({ button: 'right' });
  await expect(canvas).toHaveClass(/dragging/);
  await page.mouse.move(cx + 120, cy - 30, { steps: 6 });
  await page.mouse.up({ button: 'right' });
  await expect(canvas).not.toHaveClass(/dragging/);
  await expect(page.getByRole('button', { name: /Camera: Behind/ })).toBeVisible();

  // the left button drags too, and the wheel zooms without scrolling the page
  await page.mouse.down();
  await page.mouse.move(cx - 200, cy + 20, { steps: 6 });
  await page.mouse.up();
  await page.mouse.wheel(0, 400);
  await page.mouse.wheel(0, -900);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);

  // C still switches the camera, and the keys still walk the detective to the Fish hall door
  await page.keyboard.press('KeyC');
  await expect(page.getByRole('button', { name: /Camera: Angled/ })).toBeVisible();
  const prompt = page.locator('.town-prompt');
  await page.keyboard.down('ArrowUp');
  await expect(prompt).toContainText('Fish hall', { timeout: 30_000 });
  await page.keyboard.up('ArrowUp');

  // while talking the mouse leaves the camera on the person
  await page.keyboard.down('ArrowLeft');
  await expect(prompt).toContainText('Talk to Meena Selvi', { timeout: 30_000 });
  await page.keyboard.up('ArrowLeft');
  await page.keyboard.press('KeyE');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.mouse.move(box.x + 40, box.y + box.height - 40);
  await page.mouse.down();
  await expect(canvas).not.toHaveClass(/dragging/);
  await page.mouse.move(box.x + 240, box.y + box.height - 40, { steps: 4 });
  await page.mouse.up();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: /Camera: Angled/ })).toBeVisible();
});
