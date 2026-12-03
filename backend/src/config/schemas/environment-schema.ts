import { z } from "zod";

export const environmentSchema = z.object({
  GCLOUD_PROJECT: z.string().optional(),
  FIREBASE_CONFIG: z.string().optional(),
  FUNCTIONS_EMULATOR: z.string().optional(),
});
