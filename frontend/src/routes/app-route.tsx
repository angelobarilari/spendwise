import { createRoute } from "@tanstack/react-router";
import { AppRouteGate } from "../components/layout/AppShell";
import { rootRoute } from "./root-route";

export const appRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/app",
  component: AppRouteGate,
});
