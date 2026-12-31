import { expect, test } from '@playwright/test';

const expectedGames = [
  'Blackout',
  'Imposter',
  'Secret Signals',
  'Flip 7',
  'Scout',
  'Estimate',
  'Kritzelagent',
  'Herd Mentality',
  'Bluff Quiz',
  'Krakelpost',
  'Fingerzeig',
  'Peilung',
  'Wortsperre',
  'Pinselblitz',
  'Tierlist',
  'Zeitstrahl',
];

test.describe('home library', () => {
  test.beforeEach(async ({ page }) => {
    // Avoid waiting on computed animation opacity; assert on visible cards instead.
    await page.emulateMedia({ reducedMotion: 'reduce' });
  });

  test('renders every registered game', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('game-library-card')).toHaveCount(expectedGames.length);

    for (const name of expectedGames) {
      await expect(page.getByTestId('game-library-card').filter({ hasText: name })).toBeVisible();
    }
  });

  test('filters the games by group size', async ({ page }) => {
    await page.goto('/');
    const cards = page.getByTestId('game-library-card');
    await page.getByLabel('How many are you?').selectOption('2');
    await expect(cards).toHaveCount(4);
    await expect(cards.filter({ hasText: 'Scout' })).toBeVisible();
    await expect(cards.filter({ hasText: 'Zeitstrahl' })).toBeVisible();
    await expect(cards.filter({ hasText: 'Kritzelagent' })).toHaveCount(0);
    await expect(page.getByText('4 games fit')).toBeVisible();

    await page.getByLabel('How many are you?').selectOption('Any number');
    await expect(cards).toHaveCount(expectedGames.length);
  });

  test('does not block creating a party', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('tab', { name: 'Host a Party' }).click();
    await page.fill('#name', 'Alice');
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/party\/[A-Z0-9]+/);
  });
});
