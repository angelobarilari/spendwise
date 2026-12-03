import { describe, expect, it } from "vitest";
import { AuthFlowError, getAuthErrorCode } from "./auth-errors";

describe("getAuthErrorCode", () => {
  it("returns an application auth error code", () => {
    expect(getAuthErrorCode(new AuthFlowError("Verify email", "email-not-verified"))).toBe(
      "email-not-verified",
    );
  });

  it("returns a string code from an external auth error", () => {
    expect(getAuthErrorCode({ code: "auth/invalid-credential" })).toBe("auth/invalid-credential");
  });

  it("uses the unknown code when the error has no usable code", () => {
    expect(getAuthErrorCode({ code: 42 })).toBe("unknown");
    expect(getAuthErrorCode(new Error("Unexpected failure"))).toBe("unknown");
    expect(getAuthErrorCode(null)).toBe("unknown");
  });
});
