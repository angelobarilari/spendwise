import { entityIdSchema, type walletSchema } from "@spendwise/contracts";
import { HttpError } from "../../lib/http-error.js";

export function nextVersion(version: number, label: string): number {
  if (version >= Number.MAX_SAFE_INTEGER) {
    throw new HttpError(409, "version_exhausted", `The ${label} version limit was reached.`);
  }
  return version + 1;
}

export function getPathId(value: string | string[] | undefined): string {
  const parsedId = entityIdSchema.safeParse(value);
  if (!parsedId.success) {
    throw new HttpError(400, "invalid_transaction_id", "A valid transaction ID is required.");
  }
  return parsedId.data;
}

export function assertWalletCurrency(
  wallet: ReturnType<typeof walletSchema.parse>,
  currency: string,
): void {
  if (wallet.currency !== currency) {
    throw new HttpError(
      422,
      "currency_mismatch",
      "Transaction currency must match the wallet currency.",
      { currency: ["Transaction currency must match the wallet currency."] },
    );
  }
}
