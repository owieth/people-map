import { defineConfig } from '@playwright/test';
import exportConfig from './playwright.config';

// The port is part of what `pnpm dev` promises, so it cannot be changed here.
const url = 'http://localhost:3777';

/** Runs against `pnpm dev`, without a build. */
export default defineConfig({
  ...exportConfig,
  testDir: './e2e/dev-server',
  testIgnore: [],
  // A retry meets a warm server and would hide a problem of the first start.
  retries: 0,
  use: { ...exportConfig.use, baseURL: url },
  webServer: {
    command: 'pnpm dev',
    url,
    // An app already on this port may be another version.
    reuseExistingServer: false,
  },
});
