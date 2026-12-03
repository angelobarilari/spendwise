import { I18nProvider } from "@lingui/react";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { i18n } from "../../../localization/i18n";
import { AuthErrorMessage } from "./AuthErrorMessage";

const authErrorCases = [
  { code: "email-not-verified", message: "Verify your email before signing in." },
  { code: "password-mismatch", message: "The passwords do not match." },
  {
    code: "auth/email-already-in-use",
    message: "An account with this email already exists.",
  },
  {
    code: "auth/weak-password",
    message: "Choose a password with at least eight characters.",
  },
  { code: "auth/invalid-credential", message: "The email or password is incorrect." },
  { code: "auth/wrong-password", message: "The email or password is incorrect." },
  { code: "auth/too-many-requests", message: "Too many attempts. Wait a little and try again." },
];

function renderMessage(code: string) {
  return render(
    <I18nProvider i18n={i18n}>
      <AuthErrorMessage code={code} />
    </I18nProvider>,
  );
}

describe("AuthErrorMessage", () => {
  beforeEach(() => {
    i18n.activate("en");
  });

  it.each(authErrorCases)("maps $code to its user-facing message", ({ code, message }) => {
    renderMessage(code);
    expect(screen.getByRole("alert")).toHaveTextContent(message);
  });

  it("uses a safe fallback message for unknown codes", () => {
    renderMessage("auth/unrecognized-error");
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Authentication could not be completed. Check your connection and try again.",
    );
  });
});
