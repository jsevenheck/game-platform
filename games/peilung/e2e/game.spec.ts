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
  const pages = (await Promise.all(contexts.map((context) => context.newPage()))) as [
    Page,
    Page,
    Page,
  ];
  const [anna, ben, clara] = pages;
  const code = await createParty(anna, 'Anna');
  await joinParty(ben, 'Ben', code);
  await joinParty(clara, 'Clara', code);
  await expect(anna.getByRole('heading', { name: 'Players (3)' })).toBeVisible();
  await anna.getByRole('button', { name: /Peilung/ }).click();
  await anna.getByRole('button', { name: 'Launch Game' }).click();
  await Promise.all(pages.map((page) => page.waitForURL(/\/game\/peilung/)));
  await expect(anna.getByTestId('peilung-lobby')).toBeVisible();
  return { contexts, pages };
}

const turnTitle = (page: Page, round: number, total: number) =>
  page.getByText(`Turn ${round} of ${total}`);

/** Moves the slider with the keyboard, like a screen reader user would. */
async function guess(page: Page, value: number): Promise<void> {
  const slider = page.getByTestId('peilung-slider');
  await slider.fill(String(value));
  await expect(slider).toHaveValue(String(value));
  await page.getByTestId('peilung-guess-submit').click();
}

async function readTarget(page: Page): Promise<number> {
  const text = await page.getByTestId('peilung-target-text').innerText();
  return Number(/(\d+) percent/.exec(text)![1]);
}

/** Turns follow the order of arrival in the game, which differs from run to run. */
async function findGiver(pages: Page[]): Promise<Page> {
  const isGiver = (page: Page) => page.getByTestId('peilung-clue-input').isVisible();
  let giver: Page | undefined;
  await expect
    .poll(async () => {
      for (const page of pages) if (await isGiver(page)) giver = page;
      return giver !== undefined;
    })
    .toBe(true);
  return giver!;
}

test.describe('Peilung', () => {
  test('hides the target, scores guesses as a team and ends the match', async ({ browser }) => {
    const { contexts, pages } = await launch(browser);
    try {
      const [anna, ben, clara] = pages;
      await expect(ben.getByTestId('peilung-settings')).toContainText('Together');
      await expect(ben.getByTestId('peilung-mode-versus')).toHaveCount(0);
      await anna.getByTestId('peilung-start').click();

      for (const round of [1, 2, 3]) {
        for (const page of pages) await expect(turnTitle(page, round, 3)).toBeVisible();
        const giver = await findGiver(pages);
        const others = pages.filter((page) => page !== giver) as [Page, Page];
        for (const page of others) await expect(page.getByTestId('peilung-target')).toHaveCount(0);
        if (round === 1) {
          await giver.getByTestId('peilung-swap').click();
          await expect(giver.getByTestId('peilung-swap')).toHaveCount(0);
          await giver.getByTestId('peilung-clue-input').fill('about 70');
          await giver.getByTestId('peilung-clue-submit').click();
          await expect(giver.getByText('Numbers are not allowed.')).toBeVisible();
        }
        const target = await readTarget(giver);
        await giver.getByTestId('peilung-clue-input').fill('lukewarm tea');
        await giver.getByTestId('peilung-clue-submit').click();
        for (const page of others) {
          await expect(page.getByRole('heading', { name: 'lukewarm tea' })).toBeVisible();
          await expect(page.getByTestId('peilung-target')).toHaveCount(0);
        }
        await guess(others[0], target);
        await expect(others[0].getByTestId('peilung-waiting')).toContainText('1 of 2');
        await guess(others[1], target);
        for (const page of pages) {
          await expect(page.getByTestId('peilung-reveal')).toContainText('Bullseye!');
          await expect(page.getByTestId('peilung-team')).toContainText(
            `${round * 4} of ${round * 4} points`
          );
        }
        await expect(ben.getByTestId('peilung-next-button')).toHaveCount(0);
        await anna.getByTestId('peilung-next-button').click();
      }

      await expect(clara.getByTestId('peilung-gameover')).toContainText('read each other');
      await anna.getByTestId('platform-replay').click();
      await expect(ben.getByTestId('peilung-lobby')).toBeVisible({ timeout: 15_000 });
    } finally {
      await Promise.all(contexts.map((context) => context.close()));
    }
  });

  test('plays against each other, lets the host skip and fits a small screen', async ({
    browser,
  }) => {
    const { contexts, pages } = await launch(browser);
    try {
      const [anna, ben, clara] = pages;
      await anna.getByTestId('peilung-mode-versus').click();
      await expect(ben.getByTestId('peilung-settings')).toContainText('Against each other');
      await anna.getByTestId('peilung-start').click();

      await clara.setViewportSize({ width: 320, height: 800 });
      await clara.evaluate(() => {
        document.documentElement.style.fontSize = '200%';
      });
      const fits = () =>
        clara.evaluate(
          () => document.documentElement.scrollWidth <= document.documentElement.clientWidth
        );
      // Everyone would give one hint; the host skips the turns of Ben and Clara.
      for (const round of [1, 2, 3]) {
        await expect(turnTitle(clara, round, 3)).toBeVisible();
        const giver = await findGiver(pages);
        await expect.poll(fits).toBe(true);
        if (giver === anna) {
          await anna.getByTestId('peilung-clue-input').fill('lukewarm tea');
          await anna.getByTestId('peilung-clue-submit').click();
          await expect(clara.getByTestId('peilung-slider')).toBeVisible();
          await expect.poll(fits).toBe(true);
          await guess(clara, 0);
          await anna.getByTestId('peilung-skip').click();
          await expect(clara.getByTestId('peilung-standings').getByRole('listitem')).toHaveCount(3);
          await expect.poll(fits).toBe(true);
          await anna.getByTestId('peilung-next-button').click();
        } else {
          await anna.getByTestId('peilung-skip').click();
        }
      }
      await expect(clara.getByTestId('peilung-gameover')).toBeVisible();
    } finally {
      await Promise.all(contexts.map((context) => context.close()));
    }
  });
});
