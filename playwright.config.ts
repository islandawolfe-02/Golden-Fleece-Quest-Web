// Our own end-to-end tests (plan row 16). They run against the composed backend and the Vite dev server that
// tests/e2e/run-e2e-composed.sh starts (127.0.0.1 only), never against a server this file starts.
// E2E_BASE_URL is the page address; E2E_HINT_MODE is the model's HINT_MODE for this run (success, validation, timeout).
import { defineConfig } from '@playwright/test';

const SLOW_MACHINE_MS = 120_000; // the dev server and the backend can be slow while another build runs on the laptop
const SLOW_ACTION_MS = 30_000; // one click or one expectation; the whole test may take up to SLOW_MACHINE_MS

export default defineConfig({
  testDir: 'tests',
  testMatch: '{e2e,a11y}/*.spec.ts',
  // One worker: every test starts its own session, but the backend holds one SQLite file and the laptop is small.
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: SLOW_MACHINE_MS,
  expect: { timeout: SLOW_ACTION_MS },
  reporter: 'list',
  outputDir: 'test-results',
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
    { name: 'firefox', use: { browserName: 'firefox' } },
    { name: 'webkit', use: { browserName: 'webkit' } },
  ],
  metadata: { hintMode: process.env.E2E_HINT_MODE ?? 'success', platform: process.platform },
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://127.0.0.1:15173',
    navigationTimeout: SLOW_MACHINE_MS,
    actionTimeout: SLOW_ACTION_MS,
    trace: 'off',
    screenshot: 'only-on-failure',
    video: 'off',
  },
});
