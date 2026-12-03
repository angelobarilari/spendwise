import { createRoute } from "@tanstack/react-router";
import { z } from "zod";
import { CalendarPage } from "../features/calendar/calendar-page/CalendarPage";
import { appRoute } from "./app-route";

const calendarSearchSchema = z.object({
  month: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
    .optional(),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

export const calendarRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/calendar",
  validateSearch: calendarSearchSchema.parse,
  component: CalendarPage,
});
