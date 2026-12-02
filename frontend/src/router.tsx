import { createRootRoute, createRoute, createRouter, Link, Outlet } from "@tanstack/react-router";
import { LandingPage } from "./features/landing/components/landing-page/LandingPage";
import { ToolsPage } from "./features/calculators/components/tools-page/ToolsPage";

const rootRoute = createRootRoute({
  component: () => (
    <>
      <Outlet />
    </>
  ),
  notFoundComponent: () => (
    <main className="mx-auto max-w-3xl px-6 py-24 text-center">
      <h1 className="text-3xl font-bold text-emerald-950">Page not found</h1>
      <Link to="/" className="mt-4 inline-flex text-emerald-800 underline">
        Return home
      </Link>
    </main>
  ),
});

const landingRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: LandingPage,
});

const toolsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/tools",
  component: ToolsPage,
});

const routeTree = rootRoute.addChildren([landingRoute, toolsRoute]);
export const router = createRouter({ routeTree });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
