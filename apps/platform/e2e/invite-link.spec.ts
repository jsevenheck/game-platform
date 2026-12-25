import { expect, test } from '@playwright/test';

test('a guest opening the invite link only has to enter a name', async ({ browser }) => {
  const hostContext = await browser.newContext();
  const guestContext = await browser.newContext();
  const host = await hostContext.newPage();
  const guest = await guestContext.newPage();

  await host.goto('/?tab=host');
  await host.fill('#name', 'Alice');
  await host.click('button[type="submit"]');
  await host.waitForURL(/\/party\/[A-Z0-9]+$/);
  const inviteLink = host.url();
  const inviteCode = inviteLink.split('/party/')[1]!;
  await expect(host.getByRole('button', { name: 'Invite friends' })).toBeVisible();

  await guest.goto(inviteLink);
  await expect(guest.locator('#code')).toHaveValue(inviteCode);
  await expect(guest).toHaveURL(/\/\?tab=join$/);
  await guest.fill('#name', 'Bob');
  await guest.click('button[type="submit"]');
  await guest.waitForURL(inviteLink);
  await expect(host.getByText('Bob')).toBeVisible();

  await host.getByRole('button', { name: /Imposter/ }).click();
  await expect(host.getByText('Imposter needs at least 3 players (2 online).')).toBeVisible();

  await hostContext.close();
  await guestContext.close();
});
