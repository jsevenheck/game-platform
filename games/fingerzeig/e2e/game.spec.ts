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
  await anna.getByRole('button', { name: /Fingerzeig/ }).click();
  await anna.getByRole('button', { name: 'Launch Game' }).click();
  await Promise.all(pages.map((page) => page.waitForURL(/\/game\/fingerzeig/)));
  await expect(anna.getByTestId('fingerzeig-lobby')).toBeVisible();
  return { contexts, pages };
}

const person = (page: Page, name: string) =>
  page.getByTestId('fingerzeig-person').filter({ hasText: name });

test.describe('Fingerzeig', () => {
  test('keeps votes secret, allows a change of mind and ends the match', async ({ browser }) => {
    const { contexts, pages } = await launch(browser);
    try {
      const [anna, ben, clara] = pages;
      await expect(ben.getByTestId('fingerzeig-rounds-minus')).toHaveCount(0);
      for (let rounds = 7; rounds >= 3; rounds -= 1) {
        await anna.getByTestId('fingerzeig-rounds-minus').click();
        await expect(anna.getByTestId('fingerzeig-rounds-value')).toHaveText(String(rounds));
      }
      await anna.getByTestId('fingerzeig-start').click();

      for (let round = 1; round <= 3; round += 1) {
        for (const page of pages) {
          await expect(page.getByText(`Round ${round} of 3`)).toBeVisible();
        }
        await person(anna, 'Anna').click();
        await expect(anna.getByTestId('fingerzeig-status')).toContainText('at yourself');
        await person(anna, 'Clara').click();
        await expect(anna.getByTestId('fingerzeig-status')).toContainText('Clara');
        await expect(person(ben, 'Clara')).toHaveAttribute('aria-pressed', 'false');
        if (round === 1) {
          await anna.reload();
          await expect(person(anna, 'Clara')).toHaveAttribute('aria-pressed', 'true');
        }
        await person(ben, 'Clara').click();
        await person(clara, 'Ben').click();
        for (const page of pages) {
          await expect(page.getByTestId('fingerzeig-verdict')).toContainText('Clara');
          await expect(page.getByTestId('fingerzeig-tally')).toContainText(
            /from (Anna, Ben|Ben, Anna)/
          );
        }
        await expect(ben.getByTestId('fingerzeig-next-button')).toHaveCount(0);
        await anna.getByTestId('fingerzeig-next-button').click();
      }

      // Names follow the order in which the clients reached the game.
      await expect(ben.getByTestId('fingerzeig-gameover')).toContainText(/Anna, Ben|Ben, Anna/);
      await expect(ben.getByTestId('fingerzeig-most-chosen')).toContainText('Clara');
      await anna.getByTestId('platform-replay').click();
      await expect(ben.getByTestId('fingerzeig-lobby')).toBeVisible({ timeout: 15_000 });
    } finally {
      await Promise.all(contexts.map((context) => context.close()));
    }
  });

  test('lets the host continue without an idle player and fits a small screen', async ({
    browser,
  }) => {
    const { contexts, pages } = await launch(browser);
    try {
      const [anna, ben, clara] = pages;
      await anna.getByTestId('fingerzeig-start').click();
      await person(anna, 'Ben').click();
      await expect(anna.getByTestId('fingerzeig-status')).toContainText('Ben');
      await expect(anna.getByTestId('fingerzeig-skip')).toHaveCount(0);
      await person(ben, 'Ben').click();
      await expect(ben.getByTestId('fingerzeig-status')).toContainText('at yourself');
      await expect(ben.getByTestId('fingerzeig-skip')).toHaveCount(0);

      await clara.setViewportSize({ width: 320, height: 800 });
      await clara.evaluate(() => {
        document.documentElement.style.fontSize = '200%';
      });
      const fits = () =>
        clara.evaluate(
          () => document.documentElement.scrollWidth <= document.documentElement.clientWidth
        );
      await expect.poll(fits).toBe(true);
      await anna.getByTestId('fingerzeig-skip').click();
      await expect(clara.getByTestId('fingerzeig-verdict')).toContainText('Ben');
      await expect.poll(fits).toBe(true);
    } finally {
      await Promise.all(contexts.map((context) => context.close()));
    }
  });
});
