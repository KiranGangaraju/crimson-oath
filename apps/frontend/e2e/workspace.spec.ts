import { expect, test } from '@playwright/test';
import { ADMIN, STRONG_PASSWORD, login, registerMember } from './helpers';

test('create a project, add a task and open it from the board', async ({ page }) => {
  await login(page, ADMIN.email, ADMIN.password);
  await page.goto('/projects');
  await page.getByRole('button', { name: 'New project' }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Name').fill('Siege preparations');
  await dialog.getByLabel('Key').fill('SIEGE');
  await dialog.getByRole('button', { name: 'Create project' }).click();
  await expect(page.getByText('“Siege preparations” is ready')).toBeVisible();
  await expect(page).toHaveURL(/\/projects\/[0-9a-f-]+/);

  await page.getByRole('button', { name: 'Add task' }).first().click();
  await page.getByLabel('New task in To do').fill('Sharpen every blade');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByText('Sharpen every blade')).toBeVisible();
  await expect(page.getByText('SIEGE-1')).toBeVisible();

  await page.getByRole('button', { name: 'Sharpen every blade' }).click();
  await expect(page).toHaveURL(/task=/);
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('schedule an event and see it on the dashboard', async ({ page }) => {
  await login(page, ADMIN.email, ADMIN.password);
  await page.goto('/calendar');
  await page.getByRole('button', { name: 'New event' }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Title').fill('War council');
  // Tomorrow, so the event is still upcoming whatever time the suite runs.
  const d = new Date(Date.now() + 86_400_000);
  const tomorrow = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  await dialog.getByLabel('Starts').fill(tomorrow);
  await dialog.getByLabel('Ends').fill(tomorrow);
  await dialog.getByRole('button', { name: 'Schedule event' }).click();
  await expect(page.getByText('“War council” scheduled')).toBeVisible();

  await page.goto('/dashboard');
  await expect(page.getByRole('region', { name: 'Upcoming battles' }).getByText('War council')).toBeVisible();
});

test('API logs record requests and members cannot open them', async ({ page }) => {
  await login(page, ADMIN.email, ADMIN.password);
  await page.goto('/logs');
  await expect(page.getByRole('heading', { name: /API & audit logs/i })).toBeVisible();
  await expect(page.getByText('/api/v1/auth/me').first()).toBeVisible();

  await page.context().clearCookies();
  const email = await registerMember(page, 'Rook');
  await login(page, email, STRONG_PASSWORD);
  await expect(page.getByRole('link', { name: 'API logs' })).toHaveCount(0);
  await page.goto('/notifications');
  await expect(page.getByRole('heading', { name: /notifications/i }).first()).toBeVisible();
});
