import { I18nProvider } from "@lingui/react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { i18n } from "../../localization/i18n";
import { AuthPage } from "./AuthPage";

const mocks = vi.hoisted(() => ({
  registerWithEmail: vi.fn(),
  updatePassword: vi.fn(),
  navigate: vi.fn(),
  useAuthSession: vi.fn(),
}));

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
  useNavigate: () => mocks.navigate,
}));

vi.mock("../auth-service", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../auth-service")>();
  return {
    ...actual,
    registerWithEmail: mocks.registerWithEmail,
    updatePassword: mocks.updatePassword,
  };
});

vi.mock("../auth-session", () => ({
  useAuthSession: mocks.useAuthSession,
}));

function renderSignUp() {
  return render(
    <I18nProvider i18n={i18n}>
      <AuthPage mode="sign-up" />
    </I18nProvider>,
  );
}

function renderPasswordRecovery() {
  return render(
    <I18nProvider i18n={i18n}>
      <AuthPage mode="recovery" />
    </I18nProvider>,
  );
}

describe("AuthPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    i18n.activate("en");
    mocks.useAuthSession.mockReturnValue({
      status: "ready",
      user: null,
      error: null,
      passwordRecovery: false,
    });
  });

  it("does not create an account when password confirmation does not match", async () => {
    const user = userEvent.setup();
    renderSignUp();

    await user.type(screen.getByLabelText("Email address"), "person@example.com");
    await user.type(screen.getByLabelText("Password"), "password123");
    await user.type(screen.getByLabelText("Confirm password"), "different123");
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(await screen.findByText("The passwords do not match.")).toBeVisible();
    expect(mocks.registerWithEmail).not.toHaveBeenCalled();
  });

  it("creates an account and asks the user to verify their email", async () => {
    mocks.registerWithEmail.mockResolvedValue("verification-required");
    const user = userEvent.setup();
    renderSignUp();

    await user.type(screen.getByLabelText("Email address"), "person@example.com");
    await user.type(screen.getByLabelText("Password"), "password123");
    await user.type(screen.getByLabelText("Confirm password"), "password123");
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(mocks.registerWithEmail).toHaveBeenCalledWith("person@example.com", "password123");
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Check your inbox to verify your email before signing in.",
    );
    expect(mocks.navigate).not.toHaveBeenCalled();
  });

  it("continues to the dashboard when local registration skips email verification", async () => {
    mocks.registerWithEmail.mockResolvedValue("signed-in");
    const user = userEvent.setup();
    renderSignUp();

    await user.type(screen.getByLabelText("Email address"), "person@example.com");
    await user.type(screen.getByLabelText("Password"), "password123");
    await user.type(screen.getByLabelText("Confirm password"), "password123");
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(mocks.navigate).toHaveBeenCalledWith(expect.objectContaining({ to: "/app/dashboard" }));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("updates the password when opened from a Supabase recovery link", async () => {
    mocks.useAuthSession.mockReturnValue({
      status: "ready",
      user: { id: "synthetic-user", email: "person@example.com" },
      error: null,
      passwordRecovery: true,
    });
    const user = userEvent.setup();
    renderPasswordRecovery();

    const accountEmail = await screen.findByLabelText("Email address");
    expect(accountEmail).toHaveValue("person@example.com");
    expect(accountEmail).toHaveAttribute("readonly");
    await user.type(accountEmail, "other@example.com");
    expect(accountEmail).toHaveValue("person@example.com");
    await user.type(screen.getByLabelText("New password"), "new-password123");
    await user.type(screen.getByLabelText("Confirm new password"), "new-password123");
    await user.click(screen.getByRole("button", { name: "Update password" }));

    expect(mocks.updatePassword).toHaveBeenCalledWith("new-password123");
    expect(mocks.navigate).toHaveBeenCalledWith(expect.objectContaining({ to: "/app/dashboard" }));
  });
});
