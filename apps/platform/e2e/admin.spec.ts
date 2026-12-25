import { expect, test, type Page } from '@playwright/test';
import { E2E_ADMIN } from './adminCredentials';

test.skip(
  !!process.env.E2E_EXTERNAL_BASE_URL,
  'An external server does not have the admin login of the tests'
);

async function enterParty(page: Page, tab: string, name: string, code?: string) {
  await page.goto('/');
  await page.getByRole('tab', { name: tab }).click();
  await page.fill('#name', name);
  if (code) await page.fill('#code', code);
  await page.click('button[type="submit"]');
  await page.waitForURL(/\/party\/[A-Z0-9]+/);
  return page.url().split('/party/')[1]!;
}

test('admin signs in, removes a player from a party and signs out', async ({ browser }) => {
  const contexts = await Promise.all([1, 2, 3].map(() => browser.newContext()));
  const [host, bob, admin] = await Promise.all(contexts.map((context) => context.newPage()));
  try {
    const code = await enterParty(host!, 'Host a Party', 'Alice');
    await enterParty(bob!, 'Join with Code', 'Bob', code);

    await admin!.goto('/admin/parties');
    await admin!.getByLabel('Username').fill(E2E_ADMIN.username);
    await admin!.getByLabel('Password').fill(E2E_ADMIN.password);
    await admin!.getByRole('button', { name: 'Sign In' }).click();
    // Other tests run at the same time, so pick this party by its code.
    await admin!.getByRole('button', { name: new RegExp(code) }).click();
    await expect(admin!.getByRole('heading', { name: code })).toBeVisible();

    // The session survives a reload. Without the dialog confirmed, nobody is removed.
    await admin!.reload();
    await admin!.getByRole('button', { name: new RegExp(code) }).click();
    const bobRow = admin!.locator('.admin-member-row').filter({ hasText: 'Bob' });
    admin!.once('dialog', (dialog) => dialog.dismiss());
    await bobRow.getByRole('button', { name: 'Kick' }).click();
    await expect(host!.getByRole('heading', { name: 'Players (2)' })).toBeVisible();

    admin!.once('dialog', (dialog) => dialog.accept());
    await bobRow.getByRole('button', { name: 'Kick' }).click();
    await expect(admin!.getByText('Bob was removed from the party.')).toBeVisible();
    await expect(host!.getByRole('heading', { name: 'Players (1)' })).toBeVisible();
    await expect(bob!.getByText('You were removed from the party.')).toBeVisible();

    // Deleting everything asks first and starts on the safe choice. Never confirm it
    // here: it would end the parties of the tests running next to this one.
    await admin!.getByRole('button', { name: 'Delete All Parties' }).click();
    const dialog = admin!.getByRole('alertdialog', { name: 'Delete All Parties?' });
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
    await admin!.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);

    await admin!.getByRole('button', { name: 'Logout' }).click();
    await admin!.goto('/admin/parties');
    await expect(admin!.getByRole('button', { name: 'Sign In' })).toBeVisible();
  } finally {
    await Promise.all(contexts.map((context) => context.close()));
  }
});
