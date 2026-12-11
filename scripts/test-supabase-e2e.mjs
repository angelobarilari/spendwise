import { spawn, execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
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
const playwrightCli = resolve("node_modules/@playwright/test/cli.js");
if (!existsSync(supabaseBinary) || !existsSync(playwrightCli)) {
  throw new Error("Install the project dependencies before running the Supabase browser tests.");
}

execFileSync(supabaseBinary, ["start"], { stdio: "ignore" });
const status = JSON.parse(
  execFileSync(supabaseBinary, ["status", "-o", "json"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  }),
);
const functionServer = spawn(supabaseBinary, ["functions", "serve", "api"], {
  stdio: "ignore",
});

try {
  const functionsUrl = status.FUNCTIONS_URL ?? `${status.API_URL}/functions/v1`;
  const healthUrl = `${functionsUrl}/api/api/v1/health`;
  let ready = false;
  let lastHealthError;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (functionServer.exitCode !== null) {
      throw new Error("The local Supabase API function exited before becoming ready.");
    }
    try {
      const response = await fetch(healthUrl);
      if (response.ok) {
        ready = true;
        break;
      }
      lastHealthError = `Health check returned HTTP ${response.status}: ${await response.text()}`;
    } catch (error) {
      lastHealthError = error instanceof Error ? error.message : String(error);
    }
    await delay(1000);
  }
  if (!ready) {
    throw new Error(
      `The local Supabase API function did not become ready. Last health-check error: ${lastHealthError ?? "unknown error"}`,
    );
  }

  const playwright = spawn(process.execPath, [playwrightCli, "test"], { stdio: "inherit" });
  const [exitCode] = await new Promise((resolveExit, reject) => {
    playwright.once("error", reject);
    playwright.once("exit", (code) => resolveExit([code]));
  });
  if (exitCode !== 0) throw new Error(`Playwright exited with code ${exitCode}.`);
} finally {
  if (functionServer.exitCode === null) {
    functionServer.kill();
  }
}
