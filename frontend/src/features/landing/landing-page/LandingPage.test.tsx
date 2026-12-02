import { I18nProvider } from "@lingui/react";
import { render, screen } from "@testing-library/react";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { describe, expect, it } from "vitest";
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
});
