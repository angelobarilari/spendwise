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
import type { CalculatorToolId } from "../data/calculator-tools";
import { CalculatorPage } from "./CalculatorPage";

function renderCalculator(toolId: CalculatorToolId = "daily-budget") {
  const rootRoute = createRootRoute({
    component: () => <CalculatorPage toolId={toolId} />,
  });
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

describe("CalculatorPage", () => {
  beforeEach(() => {
    i18n.activate("en");
    document.documentElement.lang = "en";
  });

  it("calculates an estimate from the entered balance, reserve, bills, and date", async () => {
    renderCalculator();

    fireEvent.change(await screen.findByLabelText("Current balance"), {
      target: { value: "1000" },
    });
    fireEvent.change(screen.getByLabelText("Reserve"), { target: { value: "100" } });
    fireEvent.change(screen.getByLabelText("Bills due by that date"), {
      target: { value: "300" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Calculate" }));

    expect(
      await screen.findByRole("heading", { name: "Estimated available per day" }),
    ).toBeVisible();
    expect(screen.getByText(/\$/)).toBeVisible();
  });

  it("calculates the impact of a planned purchase", async () => {
    renderCalculator("affordability");

    fireEvent.click(await screen.findByRole("button", { name: "Calculate" }));

    expect(await screen.findByRole("heading", { name: "After this purchase" })).toBeVisible();
  });

  it("calculates an estimated financial runway", async () => {
    renderCalculator("runway");

    fireEvent.click(await screen.findByRole("button", { name: "Calculate" }));

    expect(
      await screen.findByRole("heading", { name: "Estimated financial runway" }),
    ).toBeVisible();
  });

  it("calculates the impact of delayed income", async () => {
    renderCalculator("payment-delay");

    fireEvent.click(await screen.findByRole("button", { name: "Calculate" }));

    expect(
      await screen.findByRole("heading", { name: "Impact of the delayed payment" }),
    ).toBeVisible();
  });
});
