import { createRoute } from "@tanstack/react-router";
import { SettingsPage } from "../features/settings/settings-page/SettingsPage";
import { appRoute } from "./app-route";

export const settingsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/settings",
  component: SettingsPage,
});
