import { expect, test } from '@playwright/test';
import { STRONG_PASSWORD, login, registerMember } from './helpers';

test('members cannot reach administration pages or APIs', async ({ page }) => {
  const email = await registerMember(page, 'Ines');
  await login(page, email, STRONG_PASSWORD);

  const nav = page.getByRole('navigation', { name: 'Main' });
  await expect(nav.getByRole('link', { name: 'Documents' })).toBeVisible();
  await expect(nav.getByRole('link', { name: 'People' })).toHaveCount(0);
  await expect(nav.getByRole('link', { name: 'Roles' })).toHaveCount(0);

  await page.goto('/users');
  await expect(page.getByText("You don't have access to this page")).toBeVisible();

  // The API enforces permissions independently of the UI.
  const status = await page.evaluate(async () => (await fetch('http://localhost:3001/api/v1/users', { credentials: 'include' })).status);
  expect(status).toBe(403);
});
