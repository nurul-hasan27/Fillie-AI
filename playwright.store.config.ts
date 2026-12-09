import { defineConfig, devices } from '@playwright/test';

/** Captures the real extension for the Chrome Web Store images (see scripts/store-assets). */
export default defineConfig({
  testDir: './tests/store',
  outputDir: './test-results-store',
  workers: 1,
  timeout: 120_000,
  use: { baseURL: 'http://127.0.0.1:4321' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], channel: 'chromium', headless: true, viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 } }],
  webServer: { command: 'node scripts/serve-fixtures.mjs', url: 'http://127.0.0.1:4321/health', reuseExistingServer: true, timeout: 30_000, stdout: 'ignore' },
});
