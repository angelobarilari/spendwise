import { createRoute } from "@tanstack/react-router";
import { AuthPage } from "../features/auth/auth-page/AuthPage";
import { rootRoute } from "./root-route";

export const signUpRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/sign-up",
  component: () => <AuthPage key="sign-up" mode="sign-up" />,
});
