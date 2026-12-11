import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiRequest, ApiRequestError, resolveApiUrl } from "./client";

const authMocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock("../../features/auth/supabase", () => ({
  getSupabaseClient: () => ({
    auth: {
      getSession: authMocks.getSession,
      signOut: authMocks.signOut,
    },
  }),
}));

beforeEach(() => {
  vi.stubEnv("VITE_API_BASE_URL", "");
  vi.stubEnv("VITE_SUPABASE_URL", "");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("apiRequest", () => {
  it("uses the relative API path by default and supports an explicit deployment base URL", () => {
    expect(resolveApiUrl("/api/v1/health", "")).toBe("/api/v1/health");
    expect(resolveApiUrl("/api/v1/health", "https://api.example.com/spendwise/")).toBe(
      "https://api.example.com/spendwise/api/v1/health",
    );
    expect(resolveApiUrl("/api/v1/health", "http://127.0.0.1:5001")).toBe(
      "http://127.0.0.1:5001/api/v1/health",
    );
    expect(() => resolveApiUrl("/api/v1/health", "http://api.example.com")).toThrow(
      "VITE_API_BASE_URL must use HTTPS",
    );
  });

  it("parses successful responses through the supplied contract parser", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ status: "ok" }), { status: 200 })),
    );
    await expect(apiRequest("/api/v1/health", {}, (value) => value)).resolves.toEqual({
      status: "ok",
    });
  });

  it("attaches the Supabase access token to authenticated requests", async () => {
    authMocks.getSession.mockResolvedValue({
      data: { session: { access_token: "supabase-access-token" } },
      error: null,
    });
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ status: "ok" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await apiRequest("/api/v1/health", { auth: "required" }, (value) => value);

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/health",
      expect.objectContaining({
        headers: expect.objectContaining({ authorization: "Bearer supabase-access-token" }),
      }),
    );
  });

  it("rejects authenticated requests without a Supabase session", async () => {
    authMocks.getSession.mockResolvedValue({ data: { session: null }, error: null });
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      apiRequest("/api/v1/private", { auth: "required" }, (value) => value),
    ).rejects.toThrow("Sign in is required");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("clears the Supabase session when the API rejects authentication", async () => {
    authMocks.getSession.mockResolvedValue({
      data: { session: { access_token: "expired-token" } },
      error: null,
    });
    authMocks.signOut.mockResolvedValue({ error: null });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            requestId: "c2dba49d-4c44-4d58-ae7e-3c15840473b5",
            code: "unauthenticated",
            message: "Sign in again.",
          }),
          { status: 401 },
        ),
      ),
    );

    await expect(
      apiRequest("/api/v1/private", { auth: "required" }, (value) => value),
    ).rejects.toBeInstanceOf(ApiRequestError);
    expect(authMocks.signOut).toHaveBeenCalledOnce();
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
