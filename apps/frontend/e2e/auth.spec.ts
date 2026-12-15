import { expect, test } from '@playwright/test';
import { STRONG_PASSWORD, linkFromOutbox, login, logout, registerMember } from './helpers';

test('register, verify email, sign in and sign out', async ({ page }) => {
  const email = await registerMember(page, 'Aiko');
  await login(page, email, STRONG_PASSWORD);
  await expect(page.getByRole('heading', { name: /Aiko/ })).toBeVisible();
  await logout(page);

  // Signed-out visitors are sent to sign-in and returned afterwards.
  await page.goto('/documents');
  await expect(page).toHaveURL(/\/login\?next=%2Fdocuments/);
});

test('rejects wrong credentials without revealing which part was wrong', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email').fill('nobody@example.test');
  await page.getByRole('textbox', { name: 'Password', exact: true }).fill('Wrong-Password-123');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert').filter({ hasText: /incorrect email or password/i })).toBeVisible();
});

test('password reset via emailed link', async ({ page }) => {
  const email = await registerMember(page, 'Rafa');
  await page.goto('/forgot-password');
  await page.getByLabel('Email').fill(email);
  await page.getByRole('button', { name: 'Send reset link' }).click();
  await expect(page.getByText(/If an account exists/)).toBeVisible();

  const link = await linkFromOutbox(email, 'reset your password');
  await page.goto(link);
  await expect(page).not.toHaveURL(/token=/); // the token is stripped from the address bar
  const newPassword = `${STRONG_PASSWORD}-New`;
  await page.getByLabel('New password').fill(newPassword);
  await page.getByLabel('Confirm password').fill(newPassword);
  await page.getByRole('button', { name: 'Update password' }).click();
  await expect(page).toHaveURL(/\/login\?reset=1/);
  await login(page, email, newPassword);

  // The link is single-use.
  await page.goto(link);
  await expect(page.getByRole('heading', { name: /invalid or has expired/ })).toBeVisible();
});
