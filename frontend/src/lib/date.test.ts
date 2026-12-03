import { describe, expect, it } from "vitest";
import { formatCivilDate } from "./date";

describe("formatCivilDate", () => {
  it("formats a civil date with the requested locale and style", () => {
    expect(formatCivilDate("2025-01-02", "en-US", { dateStyle: "medium" })).toBe("Jan 2, 2025");
  });

  it("keeps civil dates in UTC even if a different time zone is requested", () => {
    expect(
      formatCivilDate("2025-01-02", "en-US", {
        dateStyle: "full",
        timeZone: "Pacific/Kiritimati",
      }),
    ).toBe("Thursday, January 2, 2025");
  });
});
