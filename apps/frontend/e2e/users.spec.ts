import { expect, test } from '@playwright/test';
import { ADMIN, STRONG_PASSWORD, linkFromOutbox, login, logout, uniqueEmail } from './helpers';

test('admin invites, the invitee activates, admin deactivates', async ({ page }) => {
  const email = uniqueEmail('invitee');
  await login(page, ADMIN.email, ADMIN.password);
  await page.goto('/users');
  await page.getByRole('button', { name: 'Invite person' }).click();
  const dialog = page.getByRole('dialog', { name: 'Invite a person' });
  await dialog.getByLabel('First name').fill('Noor');
  await dialog.getByLabel('Last name').fill('Haddad');
  await dialog.getByLabel('Email').fill(email);
  await dialog.getByLabel('Role').selectOption({ label: 'Member' });
  await dialog.getByRole('button', { name: 'Send invitation' }).click();
  await expect(page).toHaveURL(/\/users\/[0-9a-f-]{36}$/);
  const profileUrl = page.url();
  await logout(page);

  await page.goto(await linkFromOutbox(email, 'invited you'));
  await expect(page.getByRole('heading', { name: 'Welcome, Noor' })).toBeVisible();
  await page.getByLabel('New password').fill(STRONG_PASSWORD);
  await page.getByLabel('Confirm password').fill(STRONG_PASSWORD);
  await page.getByRole('button', { name: 'Activate account' }).click();
  await login(page, email, STRONG_PASSWORD);
  await logout(page);

  await login(page, ADMIN.email, ADMIN.password);
  await page.goto(profileUrl);
  await page.getByRole('button', { name: 'Account actions' }).click();
  await page.getByRole('menuitem', { name: 'Deactivate account' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Deactivate' }).click();
  await expect(page.getByText('Deactivated', { exact: true }).first()).toBeVisible();
  await logout(page);

  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByRole('textbox', { name: 'Password', exact: true }).fill(STRONG_PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert').filter({ hasText: /has been deactivated/ })).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
});

test('people list supports search and filters', async ({ page }) => {
  await login(page, ADMIN.email, ADMIN.password);
  await page.goto('/users');
  await page.getByLabel('Search people').fill('root@vellum.test');
  await expect(page).toHaveURL(/search=root%40vellum.test/);
  await expect(page.getByRole('link', { name: /root@vellum.test/ }).first()).toBeVisible();
  await page.getByLabel('Status').selectOption('DEACTIVATED');
  await expect(page.getByText('No people match')).toBeVisible();
});
