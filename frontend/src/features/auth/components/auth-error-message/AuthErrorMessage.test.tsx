import { I18nProvider } from "@lingui/react";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { i18n } from "../../../localization/i18n";
import { AuthErrorMessage } from "./AuthErrorMessage";

const authErrorCases = [
  { code: "email-not-verified", message: "Verify your email before signing in." },
  { code: "password-mismatch", message: "The passwords do not match." },
  { code: "email_exists", message: "An account with this email already exists." },
  { code: "user_already_exists", message: "An account with this email already exists." },
  { code: "weak_password", message: "Choose a password with at least eight characters." },
  { code: "invalid_credentials", message: "The email or password is incorrect." },
  { code: "email_not_confirmed", message: "Verify your email before signing in." },
  {
    code: "over_request_rate_limit",
    message: "Too many attempts. Wait a little and try again.",
  },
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
