import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';

interface Session {
  contexts: BrowserContext[];
  pages: [Page, Page, Page, Page];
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
  const contexts = await Promise.all([1, 2, 3, 4].map(() => browser.newContext()));
  const pages = (await Promise.all(
    contexts.map((context) => context.newPage())
  )) as Session['pages'];
  const [anna, ben, clara, david] = pages;
  const code = await createParty(anna, 'Anna');
  await joinParty(ben, 'Ben', code);
  await joinParty(clara, 'Clara', code);
  await joinParty(david, 'David', code);
  await expect(anna.getByRole('heading', { name: 'Players (4)' })).toBeVisible();
  await anna.getByRole('button', { name: /Wortsperre/ }).click();
  await anna.getByRole('button', { name: 'Launch Game' }).click();
  await Promise.all(pages.map((page) => page.waitForURL(/\/game\/wortsperre/)));
  await expect(anna.getByTestId('wortsperre-lobby')).toBeVisible();
  // The order of arrival decides the first teams, so everyone picks one: Anna and Ben against the others.
  for (const [page, team] of [
    [anna, 'a'],
    [ben, 'a'],
    [clara, 'b'],
    [david, 'b'],
  ] as const) {
    const switchButton = page.getByTestId(`wortsperre-join-${team}`);
    const other = page.getByTestId(`wortsperre-join-${team === 'a' ? 'b' : 'a'}`);
    await expect(switchButton.or(other)).toBeVisible();
    if (await switchButton.isVisible()) await switchButton.click();
    await expect(other).toBeVisible();
  }
  return { contexts, pages };
}

async function findExplainer(pages: Page[]): Promise<Page> {
  let explainer: Page | undefined;
  await expect
    .poll(async () => {
      explainer = undefined;
      for (const page of pages)
        if (await page.getByTestId('wortsperre-go').isVisible()) explainer = page;
      return explainer !== undefined;
    })
    .toBe(true);
  return explainer!;
}

test.describe('Wortsperre', () => {
  test('hides the card from the guessing team, scores and ends the match', async ({ browser }) => {
    test.setTimeout(240_000);
    const { contexts, pages } = await launch(browser);
    try {
      const [anna, ben, clara, david] = pages;
      await expect(ben.getByTestId('wortsperre-shuffle')).toHaveCount(0);
      await anna.getByTestId('wortsperre-rounds-minus').click();
      for (const seconds of [45, 30]) {
        await anna.getByTestId('wortsperre-seconds-minus').click();
        await expect(ben.getByTestId('wortsperre-settings')).toContainText(`${seconds} seconds`);
      }
      await expect(ben.getByTestId('wortsperre-settings')).toContainText('4 turns');
      await anna.getByTestId('wortsperre-start').click();

      const explainer = await findExplainer([anna, ben]);
      const guesser = explainer === anna ? ben : anna;
      await explainer.getByTestId('wortsperre-go').click();
      const word = await explainer.getByTestId('wortsperre-word').innerText();
      for (const page of [clara, david])
        await expect(page.getByTestId('wortsperre-word')).toHaveText(word);
      await expect(guesser.getByTestId('wortsperre-guessing')).toBeVisible();
      await expect(guesser.getByTestId('wortsperre-card')).toHaveCount(0);
      await expect(guesser.getByText(word, { exact: true })).toHaveCount(0);

      await explainer.getByTestId('wortsperre-correct').click();
      await expect(guesser.getByTestId('wortsperre-last')).toContainText(`${word}: correct`);
      await clara.getByTestId('wortsperre-buzz').click();
      await expect(guesser.getByTestId('wortsperre-last')).toContainText('forbidden word');
      await expect(guesser.getByTestId('wortsperre-score-a')).toContainText('0');
      await explainer.getByTestId('wortsperre-skip-card').click();
      await expect(guesser.getByTestId('wortsperre-last')).toContainText('skipped');

      // The clock runs out by itself; then the host settles a dispute.
      await expect(anna.getByTestId('wortsperre-turn-end')).toBeVisible({ timeout: 40_000 });
      await expect(ben.getByTestId('wortsperre-played')).toHaveCount(4);
      await expect(ben.getByTestId('wortsperre-result')).toHaveCount(0);
      await anna.getByTestId('wortsperre-result').nth(1).selectOption('correct');
      await expect(ben.getByTestId('wortsperre-score-a')).toContainText('2');

      for (const turn of [2, 3, 4]) {
        await anna.getByTestId('wortsperre-next').click();
        await expect(ben.getByText(`Turn ${turn} of 4`)).toBeVisible();
        const next = await findExplainer(turn % 2 === 0 ? [clara, david] : [anna, ben]);
        await next.getByTestId('wortsperre-go').click();
        await expect(anna.getByTestId('wortsperre-turn-end')).toBeVisible({ timeout: 40_000 });
      }
      await anna.getByTestId('wortsperre-next').click();
      await expect(david.getByTestId('wortsperre-gameover')).toContainText('Team Blue wins!');
      await anna.getByTestId('platform-replay').click();
      await expect(ben.getByTestId('wortsperre-lobby')).toBeVisible({ timeout: 15_000 });
    } finally {
      await Promise.all(contexts.map((context) => context.close()));
    }
  });

  test('keeps the turn across a reload, lets the host swap the explainer and fits a small screen', async ({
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
      await anna.getByTestId('wortsperre-start').click();
      let explainer = await findExplainer([anna, ben]);
      await fits();
      if (explainer === anna) {
        await anna.reload();
        await anna.getByTestId('wortsperre-go').click();
      } else {
        await anna.getByTestId('wortsperre-skip').click();
        explainer = await findExplainer([anna]);
        await explainer.getByTestId('wortsperre-go').click();
      }
      await expect(clara.getByTestId('wortsperre-buzz')).toBeVisible();
      await expect(ben.getByTestId('wortsperre-guessing')).toBeVisible();
      await fits();
      const word = await anna.getByTestId('wortsperre-word').innerText();
      await anna.reload();
      await expect(anna.getByTestId('wortsperre-word')).toHaveText(word);
    } finally {
      await Promise.all(contexts.map((context) => context.close()));
    }
  });
});
