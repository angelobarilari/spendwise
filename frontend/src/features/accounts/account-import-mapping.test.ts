import { accountExportSchema, accountImportSchema } from "@spendwise/contracts";
import { describe, expect, it } from "vitest";
import { toAccountImport } from "./account-import-mapping";

const wallet = {
  id: "c2dba49a-4c44-4d58-ae7e-3c15840473b5",
  name: "Primary",
  currency: "BRL",
  openingBalanceMinor: 0,
  snapshotLocalDate: "2026-12-01",
  timeZone: "America/Sao_Paulo",
  version: 1,
};
const exportedAt = "2026-12-01T12:00:00.000Z";

describe("toAccountImport", () => {
  it("adds explicit import confirmation to a version 1 export", () => {
    const data = accountExportSchema.parse({
      formatVersion: 1,
      wallet,
      transactions: [],
      exportedAt,
    });

    const result = toAccountImport(data);

    expect(result).toEqual({
      formatVersion: 1,
      wallet,
      transactions: [],
      confirmImport: true,
    });
    expect(accountImportSchema.safeParse(result).success).toBe(true);
  });

  it("preserves version 2 recurrences and adjustments when preparing an import", () => {
    const data = accountExportSchema.parse({
      formatVersion: 2,
      wallet,
      transactions: [],
      recurrences: [],
      adjustments: [],
      exportedAt,
    });

    const result = toAccountImport(data);

    expect(result).toEqual({
      formatVersion: 2,
      wallet,
      transactions: [],
      recurrences: [],
      adjustments: [],
      confirmImport: true,
    });
    expect(accountImportSchema.safeParse(result).success).toBe(true);
  });
});
