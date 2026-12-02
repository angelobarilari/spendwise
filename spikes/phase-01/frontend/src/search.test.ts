import { describe, expect, it } from "vitest";
import { parseDashboardSearch } from "./search";

describe("dashboard search validation", () => {
  it("defaults to month and rejects unsupported view values", () => {
    expect(parseDashboardSearch({})).toEqual({ view: "month" });
    expect(parseDashboardSearch({ view: "week" })).toEqual({ view: "week" });
    expect(() => parseDashboardSearch({ view: "year" })).toThrow();
  });
});
