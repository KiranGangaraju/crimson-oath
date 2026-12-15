import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { ADMIN, login } from './helpers';

test('upload, preview, edit, download and delete a document', async ({ page }) => {
  await login(page, ADMIN.email, ADMIN.password);
  await page.goto('/documents');
  await page.getByRole('button', { name: 'Upload', exact: true }).click();

  const dialog = page.getByRole('dialog', { name: 'Upload a document' });
  await dialog.locator('input[type=file]').setInputFiles(join(__dirname, 'fixtures', 'notes.txt'));
  await expect(dialog.getByLabel('Title')).toHaveValue('notes');
  await dialog.getByLabel('Title').fill('Quarterly notes');
  await dialog.getByLabel('Tags').fill('finance');
  await dialog.getByLabel('Tags').press('Enter');
  await dialog.getByRole('button', { name: 'Upload' }).click();

  await expect(page).toHaveURL(/\/documents\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading', { name: 'Quarterly notes' })).toBeVisible();
  await expect(page.getByText('Revenue grew in every region.')).toBeVisible();

  await page.getByRole('tab', { name: 'Edit' }).click();
  await page.getByLabel('Title').fill('Quarterly notes (final)');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('heading', { name: 'Quarterly notes (final)' })).toBeVisible();

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('notes.txt');

  await page.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete document' }).click();
  await expect(page).toHaveURL(/\/documents$/);
  await page.getByLabel('Search documents').fill('Quarterly notes (final)');
  await expect(page.getByText('No documents match')).toBeVisible();
});

test('rejects files whose content does not match their extension', async ({ page }) => {
  await login(page, ADMIN.email, ADMIN.password);
  await page.goto('/documents?upload=1');
  const dialog = page.getByRole('dialog', { name: 'Upload a document' });
  await dialog.locator('input[type=file]').setInputFiles({ name: 'fake.pdf', mimeType: 'application/pdf', buffer: Buffer.from('MZ this is not a pdf') });
  await dialog.getByRole('button', { name: 'Upload' }).click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  await expect(page).toHaveURL(/upload=1/);
});
