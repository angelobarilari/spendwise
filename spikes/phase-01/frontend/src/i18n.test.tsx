import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nProvider } from "@lingui/react";
import { Trans } from "@lingui/react/macro";
import { describe, expect, it } from "vitest";
import { Label } from "./components/ui/label";
import { Select } from "./components/ui/select";
import { DaysRemaining } from "./features/dashboard/DaysRemaining";
import { i18n } from "./i18n";

function LanguageProbe() {
  return (
    <>
      <Label htmlFor="language">Language</Label>
      <Select
        id="language"
        defaultValue="en"
        onChange={(event) => i18n.activate(event.currentTarget.value)}
      >
        <option value="en">English</option>
        <option value="pt-BR">Português (Brasil)</option>
      </Select>
      <p>
        <Trans>Confirm a transaction</Trans>
      </p>
      <DaysRemaining days={2} />
    </>
  );
}

describe("Lingui locale switching", () => {
  it("switches the same message from English to Brazilian Portuguese", async () => {
    const user = userEvent.setup();
    i18n.activate("en");
    render(
      <I18nProvider i18n={i18n}>
        <LanguageProbe />
      </I18nProvider>,
    );

    expect(screen.getByText("Confirm a transaction")).toBeInTheDocument();
    expect(screen.getByText("2 days remaining")).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText("Language"), "pt-BR");
    expect(screen.getByText("Confirmar uma movimentação")).toBeInTheDocument();
    expect(screen.getByText("2 dias restantes")).toBeInTheDocument();
  });
});
