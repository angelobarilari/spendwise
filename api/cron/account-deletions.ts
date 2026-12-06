import type { IncomingMessage, ServerResponse } from "node:http";
import { isAuthorizedCronRequest } from "../../backend/.build/lib/cron-auth.js";
import { runAccountDeletionBatch } from "../../backend/.build/features/accounts/account-deletion-batch.js";

export default async function accountDeletionCron(
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  if (request.method !== "GET") {
    response.writeHead(405, { Allow: "GET", "Cache-Control": "no-store" }).end();
    return;
  }

  const secret = process.env.CRON_SECRET;
  if (!secret) {
    response.writeHead(503, { "Cache-Control": "no-store" }).end();
    return;
  }
  if (!isAuthorizedCronRequest(request.headers.authorization, secret)) {
    response.writeHead(401, { "Cache-Control": "no-store" }).end();
    return;
  }

  await runAccountDeletionBatch();
  response.writeHead(204, { "Cache-Control": "no-store" }).end();
}
