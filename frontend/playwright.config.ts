import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests run against the app in mock-API mode, so no backend is needed.
 *   npx playwright install chromium   (once)
 *   npm run e2e
 * Set CHROME_PATH to use an already-installed Chrome instead of Playwright's download.
 */
const executablePath = process.env['CHROME_PATH'] || undefined;
const PORT = 4300;

export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  fullyParallel: true,
  retries: process.env['CI'] ? 1 : 0,
  reporter: process.env['CI'] ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    launchOptions: { executablePath, args: executablePath ? ['--no-sandbox'] : [] },
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: `npx ng serve --configuration mock --port ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env['CI'],
    timeout: 120_000,
  },
});
