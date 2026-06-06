import { defineConfig, devices } from "@playwright/test";

/**
 * E2E del flujo crítico. Levanta la web en dev y corre los specs de e2e/.
 * El chat (que requiere AWS Bedrock) queda fuera del smoke; se cubre el flujo
 * verificable sin credenciales: landing → upload de balance → partidas.
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: "http://localhost:3000",
    trace: "on-first-retry",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "pnpm dev",
    url: "http://localhost:3000",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
