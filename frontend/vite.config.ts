import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import { lingui } from "@lingui/vite-plugin";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const root = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  envDir: resolve(root, ".."),
  plugins: [react(), lingui({ macroTransform: true }), tailwindcss()],
  optimizeDeps: {
    exclude: ["@lingui/core/macro", "@lingui/react/macro"],
  },
  server: {
    fs: { allow: [resolve(root, "..")] },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    restoreMocks: true,
  },
});
