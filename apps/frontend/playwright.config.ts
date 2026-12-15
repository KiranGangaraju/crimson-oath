import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests run the real stack on the only two application ports: the API on 3001 (NODE_ENV=test,
 * isolated *_test database, mail written to the outbox) and the production frontend build on 3000.
 * Existing servers are never reused: if a port is busy, Playwright reports it and stops.
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://localhost:3000',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'node test/prepare-e2e.js && pnpm run build && node dist/main.js',
      cwd: '../backend',
      env: { NODE_ENV: 'test' },
      url: 'http://localhost:3001/api/v1/health/live',
      reuseExistingServer: false,
      timeout: 240_000,
      stdout: 'ignore',
      stderr: 'pipe',
    },
    {
      command: 'pnpm run build && pnpm exec next start --port 3000',
      url: 'http://localhost:3000/login',
      reuseExistingServer: false,
      timeout: 300_000,
      stdout: 'ignore',
      stderr: 'pipe',
    },
  ],
});
