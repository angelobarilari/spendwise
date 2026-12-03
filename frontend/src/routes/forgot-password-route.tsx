import { createRoute } from "@tanstack/react-router";
import { AuthPage } from "../features/auth/auth-page/AuthPage";
import { rootRoute } from "./root-route";

export const forgotPasswordRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/forgot-password",
  component: () => <AuthPage key="recovery" mode="recovery" />,
});
