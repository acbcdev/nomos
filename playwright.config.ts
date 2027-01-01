import { defineConfig, devices } from "@playwright/test";

const port = process.env.PLAYWRIGHT_PORT ?? "4173";
// The demo backend answers on this same origin, so nothing reaches the hosted project.
const baseURL = `http://localhost:${port}`;

export default defineConfig({
  testDir: "./e2e",
  // Every test opens its own business, so they can run side by side.
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  use: {
    baseURL,
    locale: "es-CO",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "chromium-mobile", use: { ...devices["Pixel 7"] } },
    { name: "webkit-mobile", use: { ...devices["iPhone 17"], browserName: "webkit" } },
  ],
  webServer: {
    command:
      "pnpm exec vite build --config dev/vite.config.ts && pnpm exec vite preview --config dev/vite.config.ts",
    url: baseURL,
    env: { DEMO_PORT: port },
  },
});
