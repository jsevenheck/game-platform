import { expect, test, type Browser, type Page } from '@playwright/test';

async function openParty(browser: Browser) {
  const names = ['Alice', 'Bob', 'Carol'];
  const contexts = await Promise.all(names.map(() => browser.newContext()));
  const pages = await Promise.all(contexts.map((context) => context.newPage()));
  const [host, ...guests] = pages;

  await host.goto('/');
  await host.getByRole('tab', { name: 'Host a Party' }).click();
  await host.fill('#name', names[0]);
  await host.click('button[type="submit"]');
  await host.waitForURL(/\/party\/[A-Z0-9]+/);
  const code = host.url().split('/party/')[1];
  for (const [index, guest] of guests.entries()) await join(guest, names[index + 1], code);
  await expect(host.getByRole('heading', { name: 'Players (3)' })).toBeVisible();
  const close = () => Promise.all(contexts.map((context) => context.close()));
  return { host, bob: guests[0], carol: guests[1], pages, code, close };
}

async function join(page: Page, name: string, code: string) {
  await page.goto('/');
  await page.getByRole('tab', { name: 'Join with Code' }).click();
  await page.fill('#name', name);
  await page.fill('#code', code);
  await page.click('button[type="submit"]');
  await page.waitForURL(/\/party\/[A-Z0-9]+/);
}

test('host removes a player in the lobby, who can come back with the code', async ({ browser }) => {
  const { host, bob, code, close } = await openParty(browser);
  try {
    await expect(bob.getByTestId('party-kick')).toHaveCount(0);
    await expect(host.getByTestId('party-kick')).toHaveCount(2);

    await host.getByRole('button', { name: 'Remove Bob' }).click();
    await host.getByRole('button', { name: 'Cancel' }).click();
    await expect(host.getByRole('heading', { name: 'Players (3)' })).toBeVisible();

    await host.getByRole('button', { name: 'Remove Bob' }).click();
    await host.getByTestId('party-kick-confirm').click();
    await expect(host.getByRole('heading', { name: 'Players (2)' })).toBeVisible();
    await expect(bob).toHaveURL(/\/(\?.*)?$/);
    await expect(bob.getByText('You were removed from the party.')).toBeVisible();

    await join(bob, 'Bob', code);
    await expect(host.getByRole('heading', { name: 'Players (3)' })).toBeVisible();
  } finally {
    await close();
  }
});

test('rules are readable before and during a game, and guests can ask for another round', async ({
  browser,
}) => {
  const { host, bob, pages, close } = await openParty(browser);
  try {
    await host.getByRole('button', { name: /Fingerzeig/ }).click();
    for (const page of [host, bob]) {
      await page.getByRole('button', { name: 'Rules for Fingerzeig' }).click();
      await expect(page.getByRole('dialog', { name: 'How to play Fingerzeig' })).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('rules-dialog')).toHaveCount(0);
    }

    await host.getByRole('button', { name: 'Launch Game' }).click();
    await Promise.all(pages.map((page) => page.waitForURL(/\/game\/fingerzeig/)));
    await bob.getByRole('button', { name: 'Rules for Fingerzeig' }).click();
    await bob.getByTestId('rules-close').click();

    for (let rounds = 7; rounds >= 3; rounds -= 1) {
      await host.getByTestId('fingerzeig-rounds-minus').click();
      await expect(host.getByTestId('fingerzeig-rounds-value')).toHaveText(String(rounds));
    }
    await host.getByTestId('fingerzeig-start').click();
    for (let round = 1; round <= 3; round += 1) {
      for (const page of pages) {
        await expect(page.getByText(`Round ${round} of 3`)).toBeVisible();
        await page.getByTestId('fingerzeig-person').filter({ hasText: 'Carol' }).click();
      }
      await host.getByTestId('fingerzeig-next-button').click();
    }

    await expect(host.getByTestId('replay-wish')).toHaveCount(0);
    await bob.getByTestId('replay-wish').click();
    for (const page of pages) {
      await expect(page.getByTestId('replay-wishes')).toHaveText('Want to play again: Bob');
    }
    await expect(bob.getByTestId('replay-wish')).toHaveCount(0);

    await host.getByTestId('platform-replay').click();
    await expect(bob.getByTestId('fingerzeig-lobby')).toBeVisible({ timeout: 15_000 });
    await expect(bob.getByTestId('replay-wishes')).toHaveCount(0);
  } finally {
    await close();
  }
});
