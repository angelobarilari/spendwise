import { createRoute } from "@tanstack/react-router";
import { ToolsPage } from "../features/calculators/tools-page/ToolsPage";
import { rootRoute } from "./root-route";

export const toolsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/tools",
  component: ToolsPage,
});
