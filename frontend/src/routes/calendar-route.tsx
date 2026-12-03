import { createRoute } from "@tanstack/react-router";
import { CalendarPage } from "../features/calendar/calendar-page/CalendarPage";
import { appRoute } from "./app-route";
import { calendarSearchSchema } from "./schemas/calendar-route-search-schema";

export const calendarRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/calendar",
  validateSearch: calendarSearchSchema.parse,
  component: CalendarPage,
});
