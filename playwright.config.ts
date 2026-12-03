import { defineConfig, devices } from "@playwright/test";

process.env.VITE_FIREBASE_API_KEY = "demo-api-key";
process.env.VITE_FIREBASE_AUTH_DOMAIN = "127.0.0.1";
process.env.VITE_FIREBASE_PROJECT_ID = "demo-spendwise";
process.env.VITE_FIREBASE_APP_ID = "demo-app-id";
process.env.VITE_FIREBASE_USE_EMULATORS = "true";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  workers: 1,
  use: {
    baseURL: "http://127.0.0.1:4173",
    locale: "en-US",
    timezoneId: "UTC",
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "desktop-chromium",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "mobile-chromium",
      use: { ...devices["Pixel 7"] },
    },
  ],
  webServer: {
    command:
      "npm run dev --workspace=@spendwise/frontend -- --host 127.0.0.1 --port 4173 --bypass-lock",
    url: "http://127.0.0.1:4173",
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
