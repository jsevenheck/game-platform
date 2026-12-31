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
  await anna.getByRole('button', { name: /Tierlist/ }).click();
  await anna.getByRole('button', { name: 'Launch Game' }).click();
  await Promise.all(pages.map((page) => page.waitForURL(/\/game\/tierlist/)));
  await expect(anna.getByTestId('tierlist-lobby')).toBeVisible();
  return { contexts, pages };
}

/** Puts every item into the given tier; the next open item is chosen automatically. */
async function sortAll(page: Page, tier: string): Promise<void> {
  for (let open = 8; open > 0; open -= 1) {
    await expect(page.getByText(`Still open: ${open}`)).toBeVisible();
    await page.getByTestId(`tierlist-tier-${tier}`).click();
  }
  await expect(page.getByTestId('tierlist-current')).toContainText('All sorted');
}

const submit = (page: Page) => page.getByTestId('tierlist-submit').click();

test.describe('Tierlist', () => {
  test('sorts, compares with the group and ends the match', async ({ browser }) => {
    const { contexts, pages } = await launch(browser);
    try {
      const [anna, ben, clara] = pages;
      await expect(ben.getByTestId('tierlist-rounds-minus')).toHaveCount(0);
      for (const rounds of [3, 2]) {
        await anna.getByTestId('tierlist-rounds-minus').click();
        await expect(anna.getByTestId('tierlist-rounds-value')).toHaveText(String(rounds));
      }
      await anna.getByTestId('tierlist-start').click();

      // The unfinished list survives a reload.
      await anna.getByTestId('tierlist-tier-S').click();
      await expect(anna.getByText('Still open: 7')).toBeVisible();
      await anna.reload();
      await expect(anna.getByText('Still open: 7')).toBeVisible();
      await expect(anna.getByTestId('tierlist-submit')).toBeDisabled();

      // Pick the placed item up again and finish the list in tier A.
      await anna.getByTestId('tierlist-row-S').getByTestId('tierlist-item').click();
      await anna.getByTestId('tierlist-row-A').click();
      for (let open = 7; open > 0; open -= 1) {
        await expect(anna.getByText(`Still open: ${open}`)).toBeVisible();
        await anna.getByTestId('tierlist-tier-A').click();
      }
      await submit(anna);
      await expect(anna.getByTestId('tierlist-current')).toContainText('Your list is in');
      await sortAll(ben, 'A');
      await submit(ben);
      await expect(ben.getByText('Still missing: Clara')).toBeVisible();
      await sortAll(clara, 'C');
      await submit(clara);

      await expect(anna.getByTestId('tierlist-gain')).toContainText('16 of 16');
      await expect(clara.getByTestId('tierlist-gain')).toContainText('0 of 16');
      await expect(ben.getByTestId('tierlist-group-board')).toContainText('You: A');
      await expect(ben.getByTestId('tierlist-disputed')).toContainText('C: Clara');
      await expect(ben.getByTestId('tierlist-next-button')).toHaveCount(0);
      await anna.getByTestId('tierlist-next-button').click();

      for (const page of pages) {
        await expect(page.getByText('Round 2 of 2')).toBeVisible();
        await sortAll(page, 'B');
        await submit(page);
      }
      await expect(ben.getByTestId('tierlist-disputed')).toHaveCount(0);
      await anna.getByTestId('tierlist-next-button').click();
      await expect(ben.getByTestId('tierlist-closest-pair')).toContainText('100%');
      await expect(ben.getByTestId('tierlist-closest-pair')).not.toContainText('Clara');
      await anna.getByTestId('platform-replay').click();
      await expect(ben.getByTestId('tierlist-lobby')).toBeVisible({ timeout: 15_000 });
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
      await anna.getByTestId('tierlist-start').click();
      await clara.setViewportSize({ width: 320, height: 800 });
      await clara.evaluate(() => {
        document.documentElement.style.fontSize = '200%';
      });
      const fits = () =>
        clara.evaluate(
          () => document.documentElement.scrollWidth <= document.documentElement.clientWidth
        );
      await expect(clara.getByTestId('tierlist-ranking')).toBeVisible();
      await expect.poll(fits).toBe(true);
      await clara.getByTestId('tierlist-tier-B').click();
      await expect.poll(fits).toBe(true);

      await sortAll(anna, 'S');
      await submit(anna);
      await expect(anna.getByText('Still missing: ')).toBeVisible();
      await expect(anna.getByTestId('tierlist-skip')).toHaveCount(0);
      await sortAll(ben, 'A');
      await submit(ben);
      await expect(ben.getByTestId('tierlist-skip')).toHaveCount(0);
      await anna.getByTestId('tierlist-skip').click();
      await expect(clara.getByTestId('tierlist-gain')).toContainText('did not hand in');
      await expect.poll(fits).toBe(true);
    } finally {
      await Promise.all(contexts.map((context) => context.close()));
    }
  });
});
