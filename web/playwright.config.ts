import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  workers: 1,
  retries: 0,
  timeout: 60_000,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { baseURL: 'http://localhost:3000', trace: 'retain-on-failure' },
  projects: [
    { name: 'setup', testMatch: /auth\.setup\.ts/ },
    {
      name: 'anonymous',
      testMatch: /(?:login|site|automation)\.spec\.ts/,
      use: { browserName: 'chromium' },
    },
    {
      name: 'owner',
      testMatch: /dashboard\.spec\.ts/,
      dependencies: ['setup'],
      use: { browserName: 'chromium', storageState: 'e2e/.auth/owner.json' },
    },
  ],
});