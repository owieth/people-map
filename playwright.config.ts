import { createHash } from 'node:crypto';
import { defineConfig, devices } from '@playwright/test';

// Each checkout gets its own port, so tests in parallel worktrees never meet
// each other or the app itself on port 3777.
const checkoutHash = createHash('sha256').update(__dirname).digest();
const PORT = Number(
  process.env.E2E_PORT ?? 20000 + (checkoutHash.readUInt16BE(0) % 10000)
);
const baseURL = `http://localhost:${PORT}`;
const isCI = Boolean(process.env.CI);

/** Runs against the static export, so run `pnpm build` first. */
export default defineConfig({
  testDir: './e2e',
  // Runs with `playwright.dev.config.ts`.
  testIgnore: 'dev-server/**',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: isCI
    ? [['github'], ['list'], ['html', { open: 'never' }]]
    : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL,
    locale: 'en-US',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
  webServer: {
    command: `node scripts/check-port.mjs ${PORT} && node scripts/serve-export.mjs ${PORT}`,
    url: baseURL,
    // A server already on this port may be serving another build.
    reuseExistingServer: false,
  },
});
