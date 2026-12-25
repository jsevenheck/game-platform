import {
  expect,
  test,
  type Browser,
  type BrowserContext,
  type Locator,
  type Page,
} from '@playwright/test';

const NAMES = ['Anna', 'Ben', 'Clara', 'David'];

interface Session {
  contexts: BrowserContext[];
  pages: Page[];
}

async function createParty(page: Page, name: string): Promise<string> {
  await page.goto('/');
  await page.getByRole('tab', { name: 'Host a Party' }).click();
  const form = page.locator('form');
  await form.getByLabel('Your Name').fill(name);
  await form.getByRole('button', { name: 'Create Party', exact: true }).click();
  await page.waitForURL(/\/party\/[A-Z0-9]+/);
  return page.url().split('/party/')[1]?.split('/')[0] ?? '';
}

async function joinParty(page: Page, name: string, code: string): Promise<void> {
  await page.goto('/');
  await page.getByRole('tab', { name: 'Join with Code' }).click();
  const form = page.locator('form');
  await form.getByLabel('Your Name').fill(name);
  await form.getByLabel('Invite Code').fill(code);
  await form.getByRole('button', { name: 'Join Party', exact: true }).click();
  await page.waitForURL(/\/party\/[A-Z0-9]+/);
}

async function launch(browser: Browser): Promise<Session> {
  const contexts = await Promise.all(NAMES.map(() => browser.newContext()));
  const pages = await Promise.all(contexts.map((context) => context.newPage()));
  const [anna, ...guests] = pages as [Page, ...Page[]];
  const code = await createParty(anna, NAMES[0]!);
  for (const [index, page] of guests.entries()) await joinParty(page, NAMES[index + 1]!, code);
  await expect(anna.getByRole('heading', { name: 'Players (4)' })).toBeVisible();
  await anna.getByRole('button', { name: /Krakelpost/ }).click();
  await anna.getByRole('button', { name: 'Launch Game' }).click();
  await Promise.all(pages.map((page) => page.waitForURL(/\/game\/krakelpost/)));
  await expect(anna.getByTestId('krakelpost-lobby')).toBeVisible();
  return { contexts, pages };
}

async function closeSession(session: Session): Promise<void> {
  await Promise.all(session.contexts.map((context) => context.close()));
}

async function setValue(host: Page, testId: string, direction: 'minus' | 'plus', target: string) {
  const value = host.getByTestId(`${testId}-value`);
  while ((await value.textContent())?.trim() !== target) {
    const before = (await value.textContent())!;
    await host.getByTestId(`${testId}-${direction}`).click();
    await expect(value).not.toHaveText(before);
  }
}

/** Draws one line across the board without handing the sheet in. */
async function drawLine(page: Page, y = 0.5): Promise<void> {
  const board = page.getByTestId('krakelpost-board');
  await board.scrollIntoViewIfNeeded();
  const box = (await board.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * (y - 0.2), { steps: 5 });
  await page.mouse.move(box.x + box.width * 0.8, box.y + box.height * y, { steps: 5 });
  await page.mouse.up();
  // The finished stroke is simplified and repainted in the next frame.
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
  );
}

async function passText(page: Page, text: string): Promise<void> {
  await page.getByTestId('krakelpost-text-input').fill(text);
  await page.getByTestId('krakelpost-text-submit').click();
}

/** Number of non-paper pixels on a canvas. */
function inkOn(canvas: Locator): Promise<number> {
  return canvas.evaluate((element: HTMLCanvasElement) => {
    const { data } = element.getContext('2d')!.getImageData(0, 0, element.width, element.height);
    let ink = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i]! < 200) ink += 1;
    return ink;
  });
}

test.describe('Krakelpost', () => {
  test('passes chains around, reveals them and lets everyone browse', async ({ browser }) => {
    const session = await launch(browser);
    try {
      const [anna, ben, clara] = session.pages as [Page, Page, Page, Page];
      await setValue(anna, 'krakelpost-chain-length', 'minus', '3');
      await anna.getByTestId('krakelpost-start').click();

      await anna.getByTestId('krakelpost-text-submit').click();
      await expect(anna.getByText('Please enter a text.')).toBeVisible();
      await anna.getByTestId('krakelpost-idea').click();
      await expect(anna.getByTestId('krakelpost-text-input')).not.toHaveValue('');
      for (const [index, page] of session.pages.entries())
        await passText(page, `Sentence of ${NAMES[index]}`);

      for (const page of session.pages)
        await expect(page.getByTestId('krakelpost-prompt')).toContainText('Sentence of');
      await expect(ben.getByTestId('krakelpost-prompt')).not.toHaveText('Sentence of Ben');

      // Undo also brings a cleared sheet back; the draft survives a reload.
      const board = anna.getByTestId('krakelpost-board');
      await expect(anna.getByTestId('krakelpost-draw-submit')).toBeDisabled();
      await drawLine(anna, 0.4);
      await drawLine(anna, 0.8);
      await expect.poll(() => inkOn(board)).toBeGreaterThan(0);
      const twoLines = await inkOn(board);
      await anna.getByTestId('krakelpost-clear').click();
      await expect.poll(() => inkOn(board)).toBe(0);
      await anna.getByTestId('krakelpost-undo').click();
      await expect.poll(() => inkOn(board)).toBe(twoLines);
      await anna.reload();
      await expect.poll(() => inkOn(board)).toBe(twoLines);
      await anna.getByTestId('krakelpost-undo').click();
      await expect.poll(() => inkOn(board)).toBeLessThan(twoLines);
      await anna.getByTestId('krakelpost-draw-submit').click();
      await expect(anna.getByTestId('krakelpost-waiting')).toContainText('Ben');
      for (const page of session.pages.slice(1)) {
        await drawLine(page);
        await page.getByTestId('krakelpost-draw-submit').click();
      }

      for (const page of session.pages) {
        await expect(page.getByText('Sentence of')).toHaveCount(0);
        await expect.poll(() => inkOn(page.locator('canvas'))).toBeGreaterThan(0);
        await passText(page, 'A bridge');
      }

      const next = anna.getByTestId('krakelpost-next');
      await expect(ben.getByTestId('krakelpost-sheet')).toHaveCount(1);
      await expect(ben.getByTestId('krakelpost-next')).toHaveCount(0);
      await next.click();
      await expect(clara.getByTestId('krakelpost-sheet')).toHaveCount(2);
      await next.click();
      await expect(clara.getByTestId('krakelpost-sheet')).toHaveCount(3);
      await expect(clara.getByTestId('krakelpost-sheet').last()).toContainText('A bridge');
      for (let chain = 2; chain <= 4; chain += 1) {
        await next.click();
        await expect(ben.getByText(`Chain ${chain} of 4`)).toBeVisible();
        for (const count of [2, 3]) {
          await next.click();
          await expect(ben.getByTestId('krakelpost-sheet')).toHaveCount(count);
        }
      }
      await next.click();

      await expect(anna.getByRole('dialog', { name: 'Game over' })).toBeVisible();
      await ben.getByTestId('krakelpost-chain').filter({ hasText: 'Clara' }).click();
      await expect(ben.getByTestId('krakelpost-sheet')).toHaveCount(3);
      await expect(ben.getByTestId('krakelpost-sheet').first()).toContainText('Sentence of Clara');
      await anna.getByTestId('platform-replay').click();
      await expect(ben.getByTestId('krakelpost-lobby')).toBeVisible({ timeout: 15_000 });
    } finally {
      await closeSession(session);
    }
  });

  test('hands in the unfinished drawing when the time is up and fits a small screen', async ({
    browser,
  }) => {
    test.setTimeout(120_000);
    const session = await launch(browser);
    try {
      const [anna, ben] = session.pages as [Page, Page, Page, Page];
      await setValue(anna, 'krakelpost-draw-seconds', 'minus', '30 s');
      await anna.getByTestId('krakelpost-start').click();
      for (const page of session.pages) await passText(page, 'Reinigungsmittelfachhändler');

      await ben.setViewportSize({ width: 320, height: 800 });
      await ben.evaluate(() => {
        document.documentElement.style.fontSize = '200%';
      });
      await expect
        .poll(() =>
          ben.evaluate(
            () => document.documentElement.scrollWidth <= document.documentElement.clientWidth
          )
        )
        .toBe(true);

      // Everybody draws, but only two hand their sheet in.
      for (const page of session.pages) await drawLine(page);
      for (const page of session.pages.slice(2))
        await page.getByTestId('krakelpost-draw-submit').click();
      for (const page of session.pages) {
        await expect(page.getByTestId('krakelpost-text')).toBeVisible({ timeout: 75_000 });
        await expect.poll(() => inkOn(page.locator('canvas'))).toBeGreaterThan(0);
        await expect(page.getByRole('alert')).toHaveCount(0);
      }
    } finally {
      await closeSession(session);
    }
  });
});
