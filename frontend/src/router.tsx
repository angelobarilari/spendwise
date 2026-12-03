import { createRouter } from "@tanstack/react-router";
import { appRoute } from "./routes/app-route";
import { calendarRoute } from "./routes/calendar-route";
import { calculatorRoute } from "./routes/calculator-route";
import { dashboardRoute } from "./routes/dashboard-route";
import { forgotPasswordRoute } from "./routes/forgot-password-route";
import { landingRoute } from "./routes/landing-route";
import { rootRoute } from "./routes/root-route";
import { settingsRoute } from "./routes/settings-route";
import { signInRoute } from "./routes/sign-in-route";
import { signUpRoute } from "./routes/sign-up-route";
import { toolsRoute } from "./routes/tools-route";
import { transactionsRoute } from "./routes/transactions-route";

const routeTree = rootRoute.addChildren([
  landingRoute,
  toolsRoute,
  calculatorRoute,
  signInRoute,
  signUpRoute,
  forgotPasswordRoute,
  appRoute.addChildren([dashboardRoute, transactionsRoute, calendarRoute, settingsRoute]),
]);

export const router = createRouter({ routeTree });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
