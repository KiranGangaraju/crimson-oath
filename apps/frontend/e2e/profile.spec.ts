import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { STRONG_PASSWORD, login, registerMember } from './helpers';

test('edit profile details and manage the avatar', async ({ page }) => {
  const email = await registerMember(page, 'Lena');
  await login(page, email, STRONG_PASSWORD);
  await page.goto('/profile');

  await page.getByLabel('Job title').fill('Records lead');
  await page.getByLabel('Phone').fill('abc');
  await page.getByLabel('Department').click();
  await expect(page.getByText('Enter a valid phone number')).toBeVisible();
  await page.getByLabel('Phone').fill('+44 20 7946 0958');
  await page.getByRole('button', { name: 'Save profile' }).click();
  await expect(page.getByText('Profile saved')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Job title')).toHaveValue('Records lead');

  await page.locator('input[type=file][aria-label="Choose a profile photo"]').setInputFiles(join(__dirname, 'fixtures', 'avatar.png'));
  await expect(page.getByText('Photo updated')).toBeVisible();
  await page.getByRole('button', { name: 'Remove', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remove photo' }).click();
  await expect(page.getByText('Photo removed')).toBeVisible();
});

test('theme choice persists across full page loads', async ({ page }) => {
  const email = await registerMember(page, 'Theo');
  await login(page, email, STRONG_PASSWORD);
  await page.getByRole('radio', { name: 'Dark' }).click();
  await expect(page.locator('html')).toHaveClass(/\bdark\b/);
  await page.reload();
  await expect(page.locator('html')).toHaveClass(/\bdark\b/);
  await expect(page.getByRole('radio', { name: 'Dark' })).toHaveAttribute('aria-checked', 'true');
});

test('change password and see active sessions', async ({ page }) => {
  const email = await registerMember(page, 'Tomas');
  await login(page, email, STRONG_PASSWORD);
  await page.goto('/profile');
  await page.getByRole('tab', { name: 'Security' }).click();
  await expect(page.getByText('This device')).toBeVisible();
  await page.getByLabel('Current password').fill(STRONG_PASSWORD);
  await page.getByRole('textbox', { name: 'New password', exact: true }).fill('Another-Strong-Pass-99');
  await page.getByLabel('Confirm new password').fill('Another-Strong-Pass-99');
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByText(/Password changed/)).toBeVisible();
});
