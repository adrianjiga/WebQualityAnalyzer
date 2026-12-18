import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  projects: [
    { name: 'extension', testMatch: 'extension.spec.ts' },
    {
      name: 'library-chromium',
      testMatch: 'library.spec.ts',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'library-firefox',
      testMatch: 'library.spec.ts',
      use: { ...devices['Desktop Firefox'] },
    },
  ],
});
