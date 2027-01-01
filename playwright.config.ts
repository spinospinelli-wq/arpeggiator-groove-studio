import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:4200',
    viewport: { width: 412, height: 924 }
  },
  webServer: {
    command: 'npm start',
    url: 'http://localhost:4200/song',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000
  }
});