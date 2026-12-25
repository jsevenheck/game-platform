import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const englishPrompts = readFileSync(
  resolve(__dirname, '../../../games/fingerzeig/server/data/prompts.en.txt'),
  'utf8'
).split('\n');

async function join(page: Page, name: string, code: string) {
  await page.goto(`/?tab=join`);
  await page.fill('#name', name);
  await page.fill('#code', code);
  await page.click('button[type="submit"]');
  await page.waitForURL(/\/party\/[A-Z0-9]+/);
}

test('the interface language is per player, the content language is for the match', async ({
  browser,
}) => {
  const contexts = await Promise.all([1, 2, 3].map(() => browser.newContext()));
  const pages = await Promise.all(contexts.map((context) => context.newPage()));
  const [host, bob, carol] = pages as [Page, Page, Page];
  try {
    await host.goto('/');
    await expect(host.getByRole('tab', { name: 'Host a Party' })).toBeVisible();
    await host.getByTestId('language-de').click();
    await expect(host.getByRole('tab', { name: 'Runde hosten' })).toBeVisible();
    await host.reload();
    await expect(host.getByRole('tab', { name: 'Runde hosten' })).toBeVisible();
    await expect(host.locator('html')).toHaveAttribute('lang', 'de');

    await host.getByRole('tab', { name: 'Runde hosten' }).click();
    await host.fill('#name', 'Alice');
    await host.click('button[type="submit"]');
    await host.waitForURL(/\/party\/[A-Z0-9]+/);
    const code = host.url().split('/party/')[1]!;
    await join(bob, 'Bob', code);
    await join(carol, 'Carol', code);
    await expect(host.getByRole('heading', { name: 'Spieler (3)' })).toBeVisible();
    await expect(bob.getByRole('heading', { name: 'Players (3)' })).toBeVisible();

    // The content follows the host's language until they choose another one.
    const contentLanguage = host.getByTestId('party-content-locale');
    await expect(contentLanguage).toHaveValue('de');
    await contentLanguage.selectOption('en');
    await host.getByRole('button', { name: /Fingerzeig/ }).click();
    await host.getByRole('button', { name: 'Spiel starten' }).click();
    await Promise.all(pages.map((page) => page.waitForURL(/\/game\/fingerzeig/)));
    await host.getByTestId('fingerzeig-start').click();

    const prompt = (page: Page) => page.getByTestId('fingerzeig-voting').locator('.prompt');
    await expect(prompt(host)).toBeVisible();
    const question = (await prompt(host).innerText()).trim();
    expect(englishPrompts).toContain(question);
    await expect(prompt(bob)).toHaveText(question);
    await expect(host.getByText('Runde 1 von')).toBeVisible();
    await expect(bob.getByText('Round 1 of')).toBeVisible();
  } finally {
    await Promise.all(contexts.map((context) => context.close()));
  }
});
