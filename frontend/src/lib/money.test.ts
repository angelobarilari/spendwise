import { describe, expect, it } from "vitest";
import { formatMinorUnitsInput } from "./money";

describe("formatMinorUnitsInput", () => {
  it.each([
    { amountMinor: 0, expected: "0.00" },
    { amountMinor: 5, expected: "0.05" },
    { amountMinor: 123, expected: "1.23" },
    { amountMinor: -5, expected: "-0.05" },
    { amountMinor: -123, expected: "-1.23" },
  ])("formats $amountMinor minor units as $expected", ({ amountMinor, expected }) => {
    expect(formatMinorUnitsInput(amountMinor)).toBe(expected);
  });

  it("rejects values that are not safe integer minor units", () => {
    expect(() => formatMinorUnitsInput(1.5)).toThrow(RangeError);
    expect(() => formatMinorUnitsInput(Number.MAX_SAFE_INTEGER + 1)).toThrow(RangeError);
  });
});
