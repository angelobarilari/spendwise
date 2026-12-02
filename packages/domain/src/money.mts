export const SUPPORTED_CURRENCIES = ["BRL", "USD", "EUR", "GBP"] as const;

export type CurrencyCode = (typeof SUPPORTED_CURRENCIES)[number];

export function assertCurrencyCode(value: string): asserts value is CurrencyCode {
  if (!SUPPORTED_CURRENCIES.some((currency) => currency === value)) {
    throw new RangeError(`Unsupported currency: ${value}`);
  }
}

export function assertMinorUnits(value: number, label: string): void {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`${label} must be a safe integer in minor units`);
  }
}

export function assertNonNegativeMinorUnits(value: number, label: string): void {
  assertMinorUnits(value, label);
  if (value < 0) {
    throw new RangeError(`${label} must not be negative`);
  }
}

export function toSafeMinorUnits(value: bigint, label: string): number {
  if (value > BigInt(Number.MAX_SAFE_INTEGER) || value < BigInt(Number.MIN_SAFE_INTEGER)) {
    throw new RangeError(`${label} exceeds the safe integer range`);
  }
  return Number(value);
}

export function formatCurrencyMinorUnits(
  amountMinor: number,
  currency: CurrencyCode,
  locale: string,
): string {
  assertMinorUnits(amountMinor, "amountMinor");
  assertCurrencyCode(currency);

  const formatter = new Intl.NumberFormat(locale, { style: "currency", currency });
  const fractionDigits = formatter.resolvedOptions().maximumFractionDigits;
  if (fractionDigits === undefined) {
    throw new RangeError(`Unable to determine minor-unit precision for ${currency}`);
  }
  const scale = 10n ** BigInt(fractionDigits);
  const amount = BigInt(amountMinor);
  const absoluteAmount = amount < 0n ? -amount : amount;
  const majorUnits = absoluteAmount / scale;
  const minorUnits = (absoluteAmount % scale).toString().padStart(fractionDigits, "0");
  const decimalAmount =
    fractionDigits === 0
      ? `${amount < 0n ? "-" : ""}${majorUnits}`
      : `${amount < 0n ? "-" : ""}${majorUnits}.${minorUnits}`;

  // ECMA-402 accepts decimal strings exactly; current TypeScript Intl typings omit this overload.
  const exactFormatter = formatter as Intl.NumberFormat & { format(value: string): string };
  return exactFormatter.format(decimalAmount);
}
