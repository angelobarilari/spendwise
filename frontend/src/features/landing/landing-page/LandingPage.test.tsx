import { I18nProvider } from "@lingui/react";
import { fireEvent, render, screen } from "@testing-library/react";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { beforeEach, describe, expect, it } from "vitest";
import { i18n } from "../../localization/i18n";
import { LandingPage } from "./LandingPage";

function renderLandingPage() {
  const rootRoute = createRootRoute({ component: LandingPage });
  const route = createRoute({ getParentRoute: () => rootRoute, path: "/" });
  const router = createRouter({
    routeTree: rootRoute.addChildren([route]),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  render(
    <I18nProvider i18n={i18n}>
      <RouterProvider router={router} />
    </I18nProvider>,
  );
}

describe("LandingPage", () => {
  beforeEach(() => {
    i18n.activate("en");
    document.documentElement.lang = "en";
  });

  it("introduces Spendwise and shows the available calculators", async () => {
    renderLandingPage();
    expect(
      await screen.findByRole("heading", { name: "Plan your money with confidence." }),
    ).toBeVisible();
    expect(screen.getByRole("link", { name: /Try the free tools/i })).toBeVisible();
    expect(screen.getByRole("heading", { name: "Free financial tools" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "Daily budget" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "Can I afford it?" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "Financial runway" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "Payment delay" })).toBeVisible();
  });

  it("switches the landing page to the Brazilian Portuguese catalog", async () => {
    renderLandingPage();
    const language = await screen.findByLabelText("Language");
    fireEvent.change(language, { target: { value: "pt-BR" } });

    expect(
      await screen.findByRole("heading", { name: "Planeje seu dinheiro com confiança." }),
    ).toBeVisible();
  });

  it("switches from Portuguese to English and back in the same session", async () => {
    i18n.activate("pt-BR");
    document.documentElement.lang = "pt-BR";
    renderLandingPage();
    const language = await screen.findByRole("combobox");

    expect(
      screen.getByRole("heading", { name: "Planeje seu dinheiro com confiança." }),
    ).toBeVisible();

    fireEvent.change(language, { target: { value: "en" } });
    expect(
      await screen.findByRole("heading", { name: "Plan your money with confidence." }),
    ).toBeVisible();
    expect(screen.getByRole("combobox")).toHaveValue("en");
    expect(document.documentElement.lang).toBe("en");

    fireEvent.change(screen.getByRole("combobox"), { target: { value: "pt-BR" } });
    expect(
      await screen.findByRole("heading", { name: "Planeje seu dinheiro com confiança." }),
    ).toBeVisible();
    expect(screen.getByRole("combobox")).toHaveValue("pt-BR");
    expect(document.documentElement.lang).toBe("pt-BR");
  });

  it("persists each selected locale", async () => {
    renderLandingPage();
    const language = await screen.findByRole("combobox");

    fireEvent.change(language, { target: { value: "pt-BR" } });
    expect(window.localStorage.getItem("spendwise.locale")).toBe("pt-BR");

    fireEvent.change(language, { target: { value: "en" } });
    expect(window.localStorage.getItem("spendwise.locale")).toBe("en");
  });
});
