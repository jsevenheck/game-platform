import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';

interface Session {
  contexts: BrowserContext[];
  pages: [Page, Page];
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
  const contexts = await Promise.all([1, 2].map(() => browser.newContext()));
  const pages = (await Promise.all(contexts.map((context) => context.newPage()))) as [Page, Page];
  const [anna, ben] = pages;
  const code = await createParty(anna, 'Anna');
  await joinParty(ben, 'Ben', code);
  await expect(anna.getByRole('heading', { name: 'Players (2)' })).toBeVisible();
  await anna.getByRole('button', { name: /Zeitstrahl/ }).click();
  await anna.getByRole('button', { name: 'Launch Game' }).click();
  await Promise.all(pages.map((page) => page.waitForURL(/\/game\/zeitstrahl/)));
  await expect(anna.getByTestId('zeitstrahl-lobby')).toBeVisible();
  return { contexts, pages };
}

const gaps = (page: Page) => page.getByTestId('zeitstrahl-gap');
const events = (page: Page) => page.getByTestId('zeitstrahl-event');

async function years(page: Page): Promise<number[]> {
  const labels = await events(page).locator('strong').allTextContents();
  return labels.map((label) => (label.endsWith(' BC') ? -parseInt(label, 10) : Number(label)));
}

test.describe('Zeitstrahl', () => {
  test('grows a sorted timeline and ends the match', async ({ browser }) => {
    const { contexts, pages } = await launch(browser);
    try {
      const [anna, ben] = pages;
      for (let rounds = 7; rounds >= 4; rounds -= 1) {
        await anna.getByTestId('zeitstrahl-rounds-minus').click();
        await expect(anna.getByTestId('zeitstrahl-rounds-value')).toHaveText(String(rounds));
      }
      for (const label of ['30 s', 'off']) {
        await anna.getByTestId('zeitstrahl-seconds-minus').click();
        await expect(anna.getByTestId('zeitstrahl-seconds-value')).toHaveText(label);
      }
      await anna.getByTestId('zeitstrahl-start').click();

      for (let round = 1; round <= 4; round += 1) {
        for (const page of pages) {
          await expect(page.getByText(`Round ${round} of 4`)).toBeVisible();
          await expect(events(page)).toHaveCount(2 + round);
          await expect(page.getByTestId('zeitstrahl-time')).toHaveCount(0);
        }
        await gaps(anna).first().click();
        await expect(anna.getByTestId('zeitstrahl-status')).toContainText('Your choice: before');
        if (round === 1) {
          await anna.reload();
          await expect(gaps(anna).first()).toHaveAttribute('aria-pressed', 'true');
        }
        await anna.getByTestId('zeitstrahl-confirm').click();
        await expect(anna.getByTestId('zeitstrahl-status')).toContainText('Confirmed: before');
        await expect(anna.getByText('Still missing: Ben')).toBeVisible();
        await gaps(ben).last().click();
        await ben.getByTestId('zeitstrahl-confirm').click();

        for (const page of pages) {
          await expect(page.getByTestId('zeitstrahl-year')).toBeVisible();
          await expect(events(page)).toHaveCount(3 + round);
          const shown = await years(page);
          expect(shown).toEqual([...shown].sort((a, b) => a - b));
        }
        await expect(ben.getByTestId('zeitstrahl-next-button')).toHaveCount(0);
        await anna.getByTestId('zeitstrahl-next-button').click();
      }

      await expect(ben.getByTestId('zeitstrahl-gameover')).toBeVisible();
      await expect(events(ben)).toHaveCount(7);
      await anna.getByTestId('platform-replay').click();
      await expect(ben.getByTestId('zeitstrahl-lobby')).toBeVisible({ timeout: 15_000 });
    } finally {
      await Promise.all(contexts.map((context) => context.close()));
    }
  });

  test('shows the clock, lets the host continue and fits a small screen', async ({ browser }) => {
    const { contexts, pages } = await launch(browser);
    try {
      const [anna, ben] = pages;
      await anna.getByTestId('zeitstrahl-start').click();
      await expect(ben.getByTestId('zeitstrahl-time')).toHaveText(/^\d+ s$/);
      await ben.setViewportSize({ width: 320, height: 800 });
      await ben.evaluate(() => {
        document.documentElement.style.fontSize = '200%';
      });
      const fits = () =>
        ben.evaluate(
          () => document.documentElement.scrollWidth <= document.documentElement.clientWidth
        );
      // Tapped but not confirmed: this choice still counts when the host moves on.
      await gaps(ben).nth(1).click();
      await expect(ben.getByTestId('zeitstrahl-status')).toContainText('Your choice');
      await expect.poll(fits).toBe(true);

      await expect(anna.getByTestId('zeitstrahl-skip')).toHaveCount(0);
      await gaps(anna).nth(1).click();
      await anna.getByTestId('zeitstrahl-confirm').click();
      await anna.getByTestId('zeitstrahl-skip').click();
      await expect(ben.getByTestId('zeitstrahl-year')).toBeVisible();
      await expect(ben.getByTestId('zeitstrahl-verdict')).not.toContainText('did not pick');
      await expect.poll(fits).toBe(true);
    } finally {
      await Promise.all(contexts.map((context) => context.close()));
    }
  });
});
