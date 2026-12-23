import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';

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
  const contexts = await Promise.all([1, 2, 3].map(() => browser.newContext()));
  const pages = await Promise.all(contexts.map((context) => context.newPage()));
  const [anna, ben, clara] = pages as [Page, Page, Page];
  const code = await createParty(anna, 'Anna');
  await joinParty(ben, 'Ben', code);
  await joinParty(clara, 'Clara', code);
  await expect(anna.getByRole('heading', { name: 'Players (3)' })).toBeVisible();
  await anna.getByRole('button', { name: /Bluff Quiz/ }).click();
  await anna.getByRole('button', { name: 'Launch Game' }).click();
  await Promise.all(pages.map((page) => page.waitForURL(/\/game\/bluff-quiz/)));
  await expect(anna.getByTestId('bluff-quiz-lobby')).toBeVisible();
  return { contexts, pages };
}

async function closeSession(session: Session): Promise<void> {
  await Promise.all(session.contexts.map((context) => context.close()));
}

async function setRounds(host: Page, rounds: number): Promise<void> {
  const value = host.getByTestId('bluff-quiz-rounds-value');
  for (let current = 5; current > rounds; current -= 1) {
    await host.getByTestId('bluff-quiz-rounds-minus').click();
    await expect(value).toHaveText(String(current - 1));
  }
}

async function writeBluff(page: Page, bluff: string): Promise<void> {
  await page.getByTestId('bluff-quiz-bluff-input').fill(bluff);
  await page.getByTestId('bluff-quiz-bluff-submit').click();
}

async function vote(page: Page, text: string): Promise<void> {
  await page.getByTestId('bluff-quiz-option').filter({ hasText: text }).click();
  await page.getByTestId('bluff-quiz-vote-submit').click();
}

test.describe('Bluff Quiz', () => {
  test('keeps bluffs secret, survives a reload, scores and ends the match', async ({ browser }) => {
    const session = await launch(browser);
    try {
      const [anna, ben, clara] = session.pages as [Page, Page, Page];
      await expect(ben.getByTestId('bluff-quiz-rounds-minus')).toHaveCount(0);
      await setRounds(anna, 1);
      await anna.getByTestId('bluff-quiz-start').click();

      await expect(anna.getByTestId('bluff-quiz-writing')).toBeVisible();
      await anna.getByTestId('bluff-quiz-bluff-submit').click();
      await expect(anna.getByText('Please enter a bluff.')).toBeVisible();
      await writeBluff(anna, 'Zz alpha');
      await expect(anna.getByTestId('bluff-quiz-waiting-detail')).toContainText('Zz alpha');
      await expect(ben.getByText('Zz alpha')).toHaveCount(0);
      await anna.reload();
      await expect(anna.getByTestId('bluff-quiz-waiting-detail')).toContainText('Zz alpha');

      await writeBluff(ben, 'Zz beta');
      await writeBluff(clara, 'Zz gamma');
      for (const page of session.pages) {
        await expect(page.getByTestId('bluff-quiz-option')).toHaveCount(4);
      }
      await expect(
        anna.getByTestId('bluff-quiz-option').filter({ hasText: 'Zz alpha' }).getByRole('radio')
      ).toBeDisabled();

      await vote(anna, 'Zz beta');
      await vote(clara, 'Zz beta');
      await expect(ben.getByTestId('bluff-quiz-reveal')).toHaveCount(0);
      await vote(ben, 'Zz gamma');

      for (const page of session.pages) {
        await expect(page.getByTestId('bluff-quiz-truth')).toBeVisible();
        await expect(page.getByTestId('bluff-quiz-bluffs')).toContainText('Bluff by Ben');
        await expect(page.getByTestId('bluff-quiz-standings').getByRole('listitem')).toHaveCount(3);
      }

      // The host role can move for a moment while the host reloads.
      await expect(anna.getByTestId('bluff-quiz-next-button')).toBeVisible();
      await expect(ben.getByTestId('bluff-quiz-next-button')).toHaveCount(0);
      await anna.getByTestId('bluff-quiz-next-button').click();

      await expect(anna.getByRole('dialog', { name: 'Game over' })).toBeVisible();
      await expect(ben.getByTestId('bluff-quiz-gameover')).toContainText('Ben wins!');
      await anna.getByTestId('platform-replay').click();
      await expect(ben.getByTestId('bluff-quiz-lobby')).toBeVisible({ timeout: 15_000 });
    } finally {
      await closeSession(session);
    }
  });

  test('lets the host continue without an idle player and fits a small screen', async ({
    browser,
  }) => {
    const session = await launch(browser);
    try {
      const [anna, ben, clara] = session.pages as [Page, Page, Page];
      await setRounds(anna, 2);
      await anna.getByTestId('bluff-quiz-start').click();
      await writeBluff(anna, 'Zz alpha');
      await expect(anna.getByTestId('bluff-quiz-waiting')).toBeVisible();
      await expect(anna.getByTestId('bluff-quiz-skip')).toHaveCount(0);
      await writeBluff(ben, 'Zz beta');
      await expect(ben.getByTestId('bluff-quiz-waiting')).toBeVisible();
      await expect(ben.getByTestId('bluff-quiz-skip')).toHaveCount(0);
      await anna.getByTestId('bluff-quiz-skip').click();
      await expect(clara.getByTestId('bluff-quiz-option')).toHaveCount(3);

      await clara.setViewportSize({ width: 320, height: 800 });
      await clara.evaluate(() => {
        document.documentElement.style.fontSize = '200%';
        // The question is random; a long word makes the check independent of it.
        document.querySelector('#bluff-quiz-voting-title')!.textContent =
          'Was erfand der Reinigungsmittelfachhändler?';
      });
      await expect
        .poll(() =>
          clara.evaluate(
            () => document.documentElement.scrollWidth <= document.documentElement.clientWidth
          )
        )
        .toBe(true);

      await vote(anna, 'Zz beta');
      await anna.getByTestId('bluff-quiz-skip').click();
      await anna.getByTestId('bluff-quiz-next-button').click();
      await expect(clara.getByTestId('bluff-quiz-writing')).toBeVisible();
      await expect(clara.getByTestId('bluff-quiz-bluff-input')).toHaveValue('');
    } finally {
      await closeSession(session);
    }
  });
});
