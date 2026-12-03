import { accountImportSchema, type AccountExport, type AccountImport } from "@spendwise/contracts";

export function toAccountImport(data: AccountExport): AccountImport {
  if (data.formatVersion === 1) {
    return accountImportSchema.parse({
      formatVersion: 1,
      wallet: data.wallet,
      transactions: data.transactions,
      confirmImport: true,
    });
  }
  return accountImportSchema.parse({
    formatVersion: 2,
    wallet: data.wallet,
    transactions: data.transactions,
    recurrences: data.recurrences,
    adjustments: data.adjustments,
    confirmImport: true,
  });
}
