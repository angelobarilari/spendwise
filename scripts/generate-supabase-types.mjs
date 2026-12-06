import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { format, resolveConfig } from "prettier";

const outputPath = fileURLToPath(
  new URL("../supabase/functions/_shared/database.types.ts", import.meta.url),
);
const checkOnly = process.argv.includes("--check");
const rawGenerated = execFileSync(
  "supabase",
  ["gen", "types", "typescript", "--schema", "public"],
  {
    encoding: "utf8",
    shell: process.platform === "win32",
    stdio: ["ignore", "pipe", "inherit"],
  },
).replace(/\r\n/g, "\n");
const generated = await format(rawGenerated, {
  ...(await resolveConfig(outputPath)),
  filepath: outputPath,
});

if (checkOnly) {
  let current;
  try {
    current = await readFile(outputPath, "utf8");
  } catch (error) {
    if (error.code !== "ENOENT") {
      throw error;
    }
  }

  if (current !== generated) {
    throw new Error("Supabase database types are out of date; run npm run supabase:types.");
  }

  console.log("Generated Supabase database types match the local schema.");
} else {
  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, generated, "utf8");
  console.log(`Generated Supabase database types at ${outputPath}.`);
}
