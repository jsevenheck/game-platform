import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';

interface Session {
  contexts: BrowserContext[];
  pages: [Page, Page, Page];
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
  const contexts = await Promise.all([1, 2, 3].map(() => browser.newContext()));
  const pages = (await Promise.all(
    contexts.map((context) => context.newPage())
  )) as Session['pages'];
  const [anna, ben, clara] = pages;
  const code = await createParty(anna, 'Anna');
  await joinParty(ben, 'Ben', code);
  await joinParty(clara, 'Clara', code);
  await expect(anna.getByRole('heading', { name: 'Players (3)' })).toBeVisible();
  await anna.getByRole('button', { name: /Pinselblitz/ }).click();
  await anna.getByRole('button', { name: 'Launch Game' }).click();
  await Promise.all(pages.map((page) => page.waitForURL(/\/game\/pinselblitz/)));
  await expect(anna.getByTestId('pinselblitz-start')).toBeEnabled();
  return { contexts, pages };
}

/** The order of arrival decides who draws first. */
async function startDrawing(pages: Page[]) {
  let drawer: Page | undefined;
  await expect
    .poll(async () => {
      for (const page of pages)
        if (await page.getByTestId('pinselblitz-choice').first().isVisible()) drawer = page;
      return drawer !== undefined;
    })
    .toBe(true);
  const word = await drawer!.getByTestId('pinselblitz-choice').first().innerText();
  await drawer!.getByTestId('pinselblitz-choice').first().click();
  await expect(drawer!.getByTestId('pinselblitz-word')).toHaveText(word);
  const guessers = pages.filter((page) => page !== drawer) as [Page, Page];
  for (const page of guessers) await expect(page.getByTestId('pinselblitz-input')).toBeVisible();
  return { drawer: drawer!, guessers, word };
}

async function drawLine(page: Page): Promise<void> {
  const box = (await page.getByTestId('pinselblitz-board').boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.8, box.y + box.height * 0.5, { steps: 20 });
  await page.mouse.up();
}

/** Number of pixels on the board that are not white. */
const inkOn = (page: Page) =>
  page.getByTestId('pinselblitz-board').evaluate((element) => {
    const canvas = element as HTMLCanvasElement;
    const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
    let ink = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i]! < 128) ink += 1;
    return ink;
  });

async function guess(page: Page, text: string): Promise<void> {
  await page.getByTestId('pinselblitz-input').fill(text);
  await page.getByTestId('pinselblitz-input').press('Enter');
}

test.describe('Pinselblitz', () => {
  test('streams the drawing, keeps the word secret and scores until the end', async ({
    browser,
  }) => {
    test.setTimeout(120_000);
    const { contexts, pages } = await launch(browser);
    try {
      const [anna, ben, clara] = pages;
      await expect(ben.getByTestId('pinselblitz-start')).toHaveCount(0);
      await anna.getByTestId('pinselblitz-passes-minus').click();
      await expect(ben.getByTestId('pinselblitz-settings')).toContainText('3 drawings');
      await anna.getByTestId('pinselblitz-start').click();

      const { drawer, guessers, word } = await startDrawing(pages);
      await drawLine(drawer);
      for (const page of pages) await expect.poll(() => inkOn(page)).toBeGreaterThan(100);
      await drawer.getByTestId('pinselblitz-clear').click();
      for (const page of pages) await expect.poll(() => inkOn(page)).toBe(0);
      await drawer.getByTestId('pinselblitz-undo').click();
      for (const page of pages) await expect.poll(() => inkOn(page)).toBeGreaterThan(100);

      const [first, second] = guessers;
      await expect(first.getByText(word, { exact: true })).toHaveCount(0);
      await guess(first, 'definitely wrong');
      await expect(first.getByTestId('pinselblitz-feedback')).toContainText('definitely wrong');
      await expect(first.getByTestId('pinselblitz-input')).toBeFocused();
      await expect(second.getByTestId('pinselblitz-guesses')).toContainText('definitely wrong');
      await guess(first, `my ${word}`);
      await expect(first.getByTestId('pinselblitz-feedback')).toContainText('close');
      await guess(first, word.toUpperCase());
      await expect(first.getByTestId('pinselblitz-solved')).toContainText(word);
      await expect(second.getByTestId('pinselblitz-guesses')).toContainText('got it!');
      await expect(second.getByTestId('pinselblitz-guess')).not.toContainText(word);
      await guess(second, word);
      for (const page of pages) {
        await expect(page.getByTestId('pinselblitz-reveal')).toContainText(word);
        await expect.poll(() => inkOn(page)).toBeGreaterThan(50);
      }

      for (const turn of [2, 3]) {
        await anna.getByTestId('pinselblitz-next').click();
        await expect(clara.getByText(`Drawing ${turn} of 3`)).toBeVisible();
        const next = await startDrawing(pages);
        for (const page of pages) expect(await inkOn(page)).toBe(0);
        for (const page of next.guessers) await guess(page, next.word);
        await expect(anna.getByTestId('pinselblitz-reveal')).toBeVisible();
      }
      await anna.getByTestId('pinselblitz-next').click();
      await expect(clara.getByTestId('pinselblitz-gameover')).toContainText('win');
      await anna.getByTestId('platform-replay').click();
      await expect(ben.getByTestId('pinselblitz-lobby')).toBeVisible({ timeout: 15_000 });
    } finally {
      await Promise.all(contexts.map((context) => context.close()));
    }
  });

  test('keeps the picture across a reload, lets the host skip and fits a small screen', async ({
    browser,
  }) => {
    const { contexts, pages } = await launch(browser);
    try {
      const [anna, ben, clara] = pages;
      for (const page of [ben, clara]) {
        await page.setViewportSize({ width: 320, height: 800 });
        await page.evaluate(() => {
          document.documentElement.style.fontSize = '200%';
        });
      }
      const fits = async () => {
        for (const page of [ben, clara]) {
          await expect
            .poll(() =>
              page.evaluate(
                () => document.documentElement.scrollWidth <= document.documentElement.clientWidth
              )
            )
            .toBe(true);
        }
      };
      await fits();
      await anna.getByTestId('pinselblitz-start').click();
      const { drawer, guessers } = await startDrawing(pages);
      await fits();
      await drawer.getByTestId('pinselblitz-board').scrollIntoViewIfNeeded();
      await drawLine(drawer);
      await expect.poll(() => inkOn(guessers[0])).toBeGreaterThan(50);
      for (const page of [drawer, guessers[0]]) {
        await page.reload();
        await expect.poll(() => inkOn(page)).toBeGreaterThan(50);
      }
      if (drawer !== anna) {
        await anna.getByTestId('pinselblitz-skip').click();
        await expect(ben.getByTestId('pinselblitz-reveal')).toContainText('Skipped by the host');
        await fits();
      }
    } finally {
      await Promise.all(contexts.map((context) => context.close()));
    }
  });
});
