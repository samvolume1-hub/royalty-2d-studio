import { defineConfig, devices } from '@playwright/test';
import { env } from 'node:process';

const baseURL = env.STUDIO_BASE_URL || 'https://royalty-2d-studio.onrender.com';

export default defineConfig({
  testDir: './e2e-cloud',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 300_000,
  expect: { timeout: 20_000 },
  reporter: 'list',
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    ...devices['Desktop Chrome'],
  },
});
