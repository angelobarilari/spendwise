import { afterEach, describe, expect, it, vi } from "vitest";
import { apiRequest, ApiRequestError } from "./client";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("apiRequest", () => {
  it("parses successful responses through the supplied contract parser", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ status: "ok" }), { status: 200 })),
    );
    await expect(apiRequest("/api/v1/health", {}, (value) => value)).resolves.toEqual({
      status: "ok",
    });
  });

  it("surfaces API errors without returning a success-shaped fallback", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            requestId: "c2dba49d-4c44-4d58-ae7e-3c15840473b5",
            code: "not_found",
            message: "Missing",
          }),
          { status: 404 },
        ),
      ),
    );
    await expect(apiRequest("/api/v1/missing", {}, (value) => value)).rejects.toBeInstanceOf(
      ApiRequestError,
    );
  });
});
