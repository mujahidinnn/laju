import { defineConfig } from '@playwright/test';

const baseURL = process.env['BASE_URL'] ?? 'http://localhost:4200';

export default defineConfig({
  testDir: 'e2e',
  timeout: 90_000,
  fullyParallel: false,
  workers: 1,
  use: { baseURL, locale: 'id-ID', viewport: { width: 1280, height: 800 } },
  webServer: process.env['BASE_URL'] ? undefined : { command: 'npm start', url: baseURL, reuseExistingServer: true, timeout: 120_000 },
});
