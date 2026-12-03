import { formatCurrencyMinorUnits, type CurrencyCode } from "@spendwise/domain";

export function parseAmountToMinorUnits(value: string, allowNegative = false): number {
  const normalized = value.trim();
  const pattern = allowNegative ? /^-?\d+(?:\.\d{0,2})?$/ : /^\d+(?:\.\d{0,2})?$/;
  if (!pattern.test(normalized)) {
    throw new RangeError("Enter an amount with up to two decimal places.");
  }

  const negative = normalized.startsWith("-");
  const unsigned = negative ? normalized.slice(1) : normalized;
  const [whole = "0", fraction = ""] = unsigned.split(".");
  const minor = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
  const signedMinor = negative ? -minor : minor;
  if (
    signedMinor > BigInt(Number.MAX_SAFE_INTEGER) ||
    signedMinor < BigInt(Number.MIN_SAFE_INTEGER)
  ) {
    throw new RangeError("The amount is outside the supported range.");
  }
  return Number(signedMinor);
}

export function formatMoney(amountMinor: number, currency: CurrencyCode, locale: string): string {
  return formatCurrencyMinorUnits(amountMinor, currency, locale);
}
