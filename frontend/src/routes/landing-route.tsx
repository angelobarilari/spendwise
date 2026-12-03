import { createRoute } from "@tanstack/react-router";
import { LandingPage } from "../features/landing/landing-page/LandingPage";
import { rootRoute } from "./root-route";

export const landingRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: LandingPage,
});
