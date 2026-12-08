import type { User } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { reauthenticateUser, registerWithEmail, updatePassword } from "./auth-service";

const authMocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  getClaims: vi.fn(),
  signInWithOAuth: vi.fn(),
  signInWithPassword: vi.fn(),
  signUp: vi.fn(),
  updateUser: vi.fn(),
}));

vi.mock("./supabase", () => ({
  getSupabaseClient: () => ({
    auth: authMocks,
  }),
}));

describe("Supabase auth service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
  });

  it("requires email verification when registration returns no session", async () => {
    authMocks.signUp.mockResolvedValue({
      data: { session: null, user: { id: "synthetic-user" } },
      error: null,
    });

    await expect(registerWithEmail("person@example.com", "password123")).resolves.toBe(
      "verification-required",
    );
    expect(authMocks.signUp).toHaveBeenCalledWith({
      email: "person@example.com",
      password: "password123",
      options: { emailRedirectTo: new URL("/sign-in", window.location.origin).toString() },
    });
  });

  it("updates only the password of the authenticated recovery session", async () => {
    authMocks.updateUser.mockResolvedValue({ error: null });

    await updatePassword("new-password123");

    expect(authMocks.updateUser).toHaveBeenCalledExactlyOnceWith({ password: "new-password123" });
  });

  it("requires recent Google authentication before continuing account deletion", async () => {
    const nowSeconds = Math.floor(Date.now() / 1000);
    authMocks.getSession.mockResolvedValue({
      data: { session: { access_token: "google-token", user: { id: "google-user" } } },
      error: null,
    });
    authMocks.getClaims.mockResolvedValue({
      data: { claims: { amr: [{ method: "oauth", timestamp: nowSeconds - 60 }] } },
      error: null,
    });
    const user = {
      id: "google-user",
      identities: [{ provider: "google" }],
      app_metadata: { provider: "google" },
    } as User;

    await expect(reauthenticateUser(user)).resolves.toBe("reauthenticated");
    expect(authMocks.signInWithOAuth).not.toHaveBeenCalled();
  });

  it("redirects Google users to reauthenticate when their session is stale", async () => {
    const nowSeconds = Math.floor(Date.now() / 1000);
    authMocks.getSession.mockResolvedValue({
      data: { session: { access_token: "google-token", user: { id: "google-user" } } },
      error: null,
    });
    authMocks.getClaims.mockResolvedValue({
      data: { claims: { amr: [{ method: "oauth", timestamp: nowSeconds - 10 * 60 }] } },
      error: null,
    });
    authMocks.signInWithOAuth.mockResolvedValue({
      data: { url: "https://accounts.example" },
      error: null,
    });
    const user = {
      id: "google-user",
      identities: [{ provider: "google" }],
      app_metadata: { provider: "google" },
    } as User;

    await expect(reauthenticateUser(user)).resolves.toBe("redirecting");
    expect(window.sessionStorage.getItem("spendwise.deletion-reauth-pending")).toBe("true");
    expect(authMocks.signInWithOAuth).toHaveBeenCalledWith({
      provider: "google",
      options: {
        redirectTo: window.location.href,
        queryParams: { prompt: "select_account" },
      },
    });
  });
});
