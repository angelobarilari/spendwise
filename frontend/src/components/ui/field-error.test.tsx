import { I18nProvider } from "@lingui/react";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { i18n } from "../../features/localization/i18n";
import { FieldError } from "./field-error";

describe("FieldError", () => {
  beforeEach(() => i18n.activate("en"));

  it("replaces raw schema diagnostics with a user-friendly message", () => {
    render(
      <I18nProvider i18n={i18n}>
        <FieldError message="Too small: expected string to have >=1 characters" />
      </I18nProvider>,
    );

    expect(screen.getByRole("alert")).toHaveTextContent("Check the values and try again.");
    expect(screen.getByRole("alert")).not.toHaveTextContent("Too small");
  });

  it("replaces serialized schema diagnostics in form-level errors", () => {
    render(
      <I18nProvider i18n={i18n}>
        <FieldError message='[{"expected":"string","code":"invalid_type"}]' />
      </I18nProvider>,
    );

    expect(screen.getByRole("alert")).toHaveTextContent("Check the values and try again.");
  });

  it("keeps actionable validation messages", () => {
    render(
      <I18nProvider i18n={i18n}>
        <FieldError message="Enter the actual amount." />
      </I18nProvider>,
    );

    expect(screen.getByRole("alert")).toHaveTextContent("Enter the actual amount.");
  });

  it("translates the next-occurrence date validation", () => {
    render(
      <I18nProvider i18n={i18n}>
        <FieldError message="Choose a future date for the next occurrence." />
      </I18nProvider>,
    );

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Choose a future date for the next occurrence.",
    );
  });
});
