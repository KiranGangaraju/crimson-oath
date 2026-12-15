import { expect, type Page } from '@playwright/test';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

export const ADMIN = { email: 'root@vellum.test', password: 'Test-Harbor-Ledger-42' };
export const STRONG_PASSWORD = 'Quiet-Meadow-Lantern-77';
const OUTBOX = join(__dirname, '..', '..', 'backend', 'storage-test', 'outbox');

export const uniqueEmail = (prefix: string) => `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e4)}@example.test`;

/** Reads the newest email sent to an address from the API's test outbox and returns its link path. */
export async function linkFromOutbox(to: string, subjectIncludes: string): Promise<string> {
  for (let attempt = 0; attempt < 20; attempt++) {
    const files = await readdir(OUTBOX).catch(() => [] as string[]);
    for (const file of files.sort().reverse()) {
      const mail = JSON.parse(await readFile(join(OUTBOX, file), 'utf8')) as { to: string; subject: string; text: string };
      if (mail.to === to && mail.subject.toLowerCase().includes(subjectIncludes.toLowerCase())) {
        const match = /https?:\/\/[^\s]+#token=[A-Za-z0-9_-]+/.exec(mail.text);
        if (match) return new URL(match[0]).pathname + new URL(match[0]).hash;
      }
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`No "${subjectIncludes}" email for ${to}`);
}

export async function login(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByRole('textbox', { name: 'Password', exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/dashboard/);
}

export async function logout(page: Page) {
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login/);
}

/** Registers and verifies a new member account through the real UI and email flow. */
export async function registerMember(page: Page, firstName = 'Mira') {
  const email = uniqueEmail(firstName.toLowerCase());
  await page.goto('/register');
  await page.getByLabel('First name').fill(firstName);
  await page.getByLabel('Last name').fill('Okafor');
  await page.getByLabel('Work email').fill(email);
  await page.getByRole('textbox', { name: 'Password', exact: true }).fill(STRONG_PASSWORD);
  await page.getByLabel('Confirm password').fill(STRONG_PASSWORD);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Check your inbox' })).toBeVisible();
  await page.goto(await linkFromOutbox(email, 'confirm your email'));
  await expect(page.getByRole('heading', { name: 'Email verified' })).toBeVisible();
  return email;
}
