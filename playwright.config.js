import { existsSync } from 'node:fs';
import process from 'node:process';
import { defineConfig } from '@playwright/test';

const cachedChrome = process.env.LOCALAPPDATA
  ? `${process.env.LOCALAPPDATA}\\ms-playwright\\chromium-1243\\chrome-win64\\chrome.exe`
  : null;

export default defineConfig({
  testDir: './ui-tests',
  timeout: 30 * 60 * 1000,
  workers: 1,
  reporter: 'list',
  outputDir: 'artifacts/playwright-results',
  use: {
    baseURL: 'http://127.0.0.1:4173',
    headless: true,
    launchOptions: {
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || (cachedChrome && existsSync(cachedChrome) ? cachedChrome : undefined)
    }
  },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 4173',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: { VITE_DEMO_MODE: 'true' }
  }
});
