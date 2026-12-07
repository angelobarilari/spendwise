import { defineConfig, devices } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

const platformSuffix = {
  win32: "windows-x64",
  linux: "linux-x64",
  darwin: "darwin-x64",
}[process.platform];
if (!platformSuffix) {
  throw new Error(`The Supabase CLI is not configured for ${process.platform}.`);
}

const supabaseBinary = resolve(
  `node_modules/@supabase/cli-${platformSuffix}/bin/supabase${process.platform === "win32" ? ".exe" : ""}`,
);
if (!existsSync(supabaseBinary)) {
  throw new Error("Install the project dependencies before running the Supabase browser tests.");
}
const supabaseStatus = JSON.parse(
  execFileSync(supabaseBinary, ["status", "-o", "json"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  }),
);
process.env.VITE_SUPABASE_URL = supabaseStatus.API_URL;
process.env.VITE_SUPABASE_ANON_KEY = supabaseStatus.ANON_KEY;
process.env.VITE_API_BASE_URL = `${supabaseStatus.FUNCTIONS_URL ?? `${supabaseStatus.API_URL}/functions/v1`}/api`;
process.env.E2E_SUPABASE_URL = supabaseStatus.API_URL;
process.env.E2E_SUPABASE_SERVICE_ROLE_KEY = supabaseStatus.SERVICE_ROLE_KEY;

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
