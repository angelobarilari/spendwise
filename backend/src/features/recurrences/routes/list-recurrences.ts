import { Router } from "express";
import { recurrenceListSchema, recurrenceSchema } from "@spendwise/contracts";
import { authenticate } from "../../../middleware/authenticate.js";
import { getUid } from "../../../lib/auth-context.js";
import { firestore } from "../../../lib/firebase-admin.js";
import { HttpError } from "../../../lib/http-error.js";
import { maxRecurrences } from "../recurrence-common.js";

const router = Router();

router.get("/recurrences", authenticate, async (_request, response) => {
  const uid = getUid(response.locals);
  const snapshot = await firestore
    .collection("users")
    .doc(uid)
    .collection("recurrences")
    .limit(maxRecurrences + 1)
    .get();
  if (snapshot.size > maxRecurrences) {
    throw new HttpError(
      413,
      "recurrence_limit_exceeded",
      "This account exceeds the current recurrence response limit.",
    );
  }
  response
    .status(200)
    .json(
      recurrenceListSchema.parse(
        snapshot.docs.map((document) => recurrenceSchema.parse(document.data())),
      ),
    );
});

export { router as listRecurrencesRouter };
