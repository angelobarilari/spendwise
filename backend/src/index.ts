import { onRequest } from "firebase-functions/v2/https";
import { environment } from "./config/environment.js";
import { app } from "./app.js";

void environment;

export const api = onRequest({ region: "southamerica-east1" }, app);
