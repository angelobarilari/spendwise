import type { User } from "@supabase/supabase-js";
import { I18nProvider } from "@lingui/react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "../../../localization/i18n";
import { AccountDeletionDialog } from "./AccountDeletionDialog";

const mocks = vi.hoisted(() => ({ navigate: vi.fn() }));

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => mocks.navigate,
}));

const passwordUser = {
  identities: [{ provider: "email" }],
} as User;

describe("AccountDeletionDialog", () => {
  beforeEach(() => {
    i18n.activate("en");
    document.documentElement.lang = "en";
    mocks.navigate.mockReset();
  });

  it("requires recent-account acknowledgement and the exact confirmation text", async () => {
    const user = userEvent.setup();
    render(
      <I18nProvider i18n={i18n}>
        <AccountDeletionDialog user={passwordUser} />
      </I18nProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Delete account" }));
    expect(
      await screen.findByRole("button", { name: "Download account export before deletion" }),
    ).toBeVisible();
    const confirmation = await screen.findByLabelText("Type DELETE to confirm");
    const submit = screen.getByRole("button", { name: "Confirm permanent deletion" });
    expect(submit).toBeDisabled();

    await user.type(screen.getByLabelText("Current password"), "current-password");
    await user.type(confirmation, "delete");
    await user.click(
      screen.getByRole("checkbox", {
        name: "I understand this permanently deletes my account data.",
      }),
    );
    expect(submit).toBeDisabled();

    await user.clear(confirmation);
    await user.type(confirmation, "DELETE");
    await waitFor(() => expect(submit).toBeEnabled());
  });
});
