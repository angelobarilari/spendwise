import { environmentSchema } from "./schemas/environment-schema.js";

export const environment = environmentSchema.parse(process.env);
