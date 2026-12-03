import { createRoute } from "@tanstack/react-router";
import { AuthPage } from "../features/auth/auth-page/AuthPage";
import { rootRoute } from "./root-route";

export const signInRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/sign-in",
  component: () => <AuthPage key="sign-in" mode="sign-in" />,
});
