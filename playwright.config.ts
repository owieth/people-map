import { createHash } from "node:crypto";
import { defineConfig, devices } from "@playwright/test";

// Each checkout gets its own port, so tests in parallel worktrees never meet
// each other or the app itself on port 3777.
const checkoutHash = createHash("sha256").update(__dirname).digest();
const port = 20000 + (checkoutHash.readUInt16BE(0) % 10000);
const baseURL = `http://localhost:${port}`;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: { baseURL, trace: "retain-on-failure" },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
  ],
  webServer: {
    command: `node scripts/check-port.mjs ${port} && node scripts/serve-export.mjs ${port}`,
    url: baseURL,
    reuseExistingServer: false,
  },
});
