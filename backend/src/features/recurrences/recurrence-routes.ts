import { Router } from "express";
import { createRecurrenceRouter } from "./routes/create-recurrence.js";
import { listRecurrencesRouter } from "./routes/list-recurrences.js";
import { listRecurrenceOccurrencesRouter } from "./routes/list-recurrence-occurrences.js";
import { updateRecurrenceRouter } from "./routes/update-recurrence.js";

const router = Router();
router.use(
  createRecurrenceRouter,
  listRecurrencesRouter,
  listRecurrenceOccurrencesRouter,
  updateRecurrenceRouter,
);

export { router as recurrenceRouter };
