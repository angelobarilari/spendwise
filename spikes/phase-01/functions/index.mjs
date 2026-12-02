import crypto from "node:crypto";
import express from "express";
import {
  OpenAPIRegistry,
  OpenApiGeneratorV3,
  extendZodWithOpenApi,
} from "@asteasolutions/zod-to-openapi";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { initializeApp } from "firebase-admin/app";
import { logger } from "firebase-functions";
import { onRequest } from "firebase-functions/v2/https";
import {
  cancelSchema,
  confirmSchema,
  correctSchema,
  createTransactionSchema,
  rescheduleSchema,
  timeZoneSchema,
  updatePendingTransactionSchema,
  voidSchema,
  walletSchema,
  z,
} from "../contracts/src/index.mjs";
import { assertCivilDate, civilDateAt } from "../../../packages/domain/.build/index.mjs";

initializeApp();
extendZodWithOpenApi(z);

const db = getFirestore();
const app = express();
const registry = new OpenAPIRegistry();
const allowedOrigins = new Set(
  (process.env.SPENDWISE_ALLOWED_ORIGINS || "http://localhost:5173,http://127.0.0.1:5173")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
);

class HttpError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

registry.register("Wallet", walletSchema.omit({ snapshotLocalDate: true }).openapi("Wallet"));
registry.register(
  "CreateTransaction",
  createTransactionSchema.omit({ idempotencyKey: true }).openapi("CreateTransaction"),
);
registry.register(
  "ConfirmTransaction",
  confirmSchema.omit({ idempotencyKey: true }).openapi("ConfirmTransaction"),
);

registry.registerPath({
  method: "put",
  path: "/wallet",
  request: { body: { content: { "application/json": { schema: walletSchema } } } },
  responses: { 200: { description: "Wallet snapshot saved" } },
});
registry.registerPath({
  method: "patch",
  path: "/wallet/time-zone",
  request: { body: { content: { "application/json": { schema: timeZoneSchema } } } },
  responses: {
    200: { description: "Account timezone updated without changing stored civil dates" },
    404: { description: "Wallet not found" },
  },
});
registry.registerPath({
  method: "post",
  path: "/transactions",
  request: { body: { content: { "application/json": { schema: createTransactionSchema } } } },
  responses: {
    201: { description: "Transaction created" },
    409: { description: "Idempotency conflict" },
  },
});
registry.registerPath({
  method: "patch",
  path: "/transactions/{id}",
  request: {
    body: { content: { "application/json": { schema: updatePendingTransactionSchema } } },
  },
  responses: {
    200: { description: "Pending transaction updated" },
    409: { description: "Version conflict" },
  },
});
registry.registerPath({
  method: "get",
  path: "/transactions/{id}",
  responses: { 200: { description: "Owned transaction" }, 404: { description: "Not found" } },
});
registry.registerPath({
  method: "get",
  path: "/transactions/{id}/audit",
  responses: {
    200: { description: "Audit history for an owned transaction" },
    404: { description: "Not found" },
  },
});
registry.registerPath({
  method: "post",
  path: "/transactions/{id}/confirm",
  request: { body: { content: { "application/json": { schema: confirmSchema } } } },
  responses: {
    200: { description: "Transaction confirmed" },
    409: { description: "Version conflict" },
  },
});
registry.registerPath({
  method: "post",
  path: "/transactions/{id}/reschedule",
  request: { body: { content: { "application/json": { schema: rescheduleSchema } } } },
  responses: {
    200: { description: "Pending transaction rescheduled" },
    409: { description: "Version conflict" },
  },
});
registry.registerPath({
  method: "post",
  path: "/transactions/{id}/cancel",
  request: { body: { content: { "application/json": { schema: cancelSchema } } } },
  responses: {
    200: { description: "Pending transaction canceled" },
    409: { description: "Version conflict" },
  },
});
registry.registerPath({
  method: "post",
  path: "/transactions/{id}/correct",
  request: { body: { content: { "application/json": { schema: correctSchema } } } },
  responses: {
    200: { description: "Confirmed transaction corrected" },
    409: { description: "Version conflict" },
  },
});
registry.registerPath({
  method: "post",
  path: "/transactions/{id}/void",
  request: { body: { content: { "application/json": { schema: voidSchema } } } },
  responses: {
    200: { description: "Confirmed transaction voided with an audited reversal" },
    409: { description: "Version conflict" },
  },
});
registry.registerPath({
  method: "get",
  path: "/balance",
  responses: { 200: { description: "Derived balance for the authenticated user" } },
});

const openApiDocument = new OpenApiGeneratorV3(registry.definitions).generateDocument({
  openapi: "3.0.0",
  info: { title: "Spendwise Phase 1 Emulator Spike", version: "0.1.0" },
  security: [{ bearerAuth: [] }],
});
openApiDocument.components.securitySchemes = {
  bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
};

app.disable("x-powered-by");
app.use((req, res, next) => {
  const origin = req.get("origin");
  res.set("Vary", "Origin");
  if (origin && !allowedOrigins.has(origin)) {
    return next(new HttpError(403, "origin_not_allowed", "This origin is not allowed."));
  }
  if (origin) {
    res.set("Access-Control-Allow-Origin", origin);
    res.set("Access-Control-Allow-Headers", "Authorization, Content-Type");
    res.set("Access-Control-Allow-Methods", "GET, PATCH, POST, PUT, OPTIONS");
  }
  if (req.method === "OPTIONS") {
    return res.sendStatus(204);
  }
  return next();
});
app.use(express.json({ limit: "16kb", strict: true }));

function asyncRoute(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

function parseBody(schema, req) {
  const result = schema.safeParse(req.body);
  if (!result.success) {
    throw new HttpError(400, "invalid_request", "The request body is invalid.");
  }
  return result.data;
}

function userRef(uid) {
  return db.collection("users").doc(uid);
}

function stableHash(value) {
  return crypto.createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

function idempotencyRef(uid, key) {
  const id = crypto.createHash("sha256").update(key).digest("hex");
  return userRef(uid).collection("idempotency").doc(id);
}

function directionEffect(direction, amountMinor) {
  return direction === "INCOME" ? amountMinor : -amountMinor;
}

function ensureValidCivilDate(value) {
  try {
    assertCivilDate(value);
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    throw new HttpError(
      400,
      "invalid_date",
      "Dates must be valid calendar dates in YYYY-MM-DD format.",
    );
  }
}

function ensureValidTimeZone(value) {
  try {
    civilDateAt(new Date(), value);
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    throw new HttpError(400, "invalid_time_zone", "Use a valid IANA time zone.");
  }
}

function ensureSnapshotBoundary(effectiveDate, snapshotDate, acknowledged) {
  if (effectiveDate < snapshotDate) {
    throw new HttpError(
      409,
      "before_opening_snapshot",
      "Confirmed movements cannot predate the opening snapshot.",
    );
  }
  if (effectiveDate === snapshotDate && !acknowledged) {
    throw new HttpError(
      409,
      "snapshot_confirmation_required",
      "Confirm that this movement happened after the opening snapshot.",
    );
  }
}

async function authenticate(req, _res, next) {
  const authorization = req.get("authorization") || "";
  const match = /^Bearer (.+)$/.exec(authorization);
  if (!match) {
    return next(new HttpError(401, "unauthenticated", "A valid bearer token is required."));
  }

  try {
    const decoded = await getAuth().verifyIdToken(match[1], true);
    if (decoded.firebase?.sign_in_provider === "password" && decoded.email_verified !== true) {
      return next(
        new HttpError(
          403,
          "email_verification_required",
          "Verify your email address before accessing saved data.",
        ),
      );
    }
    req.uid = decoded.uid;
    return next();
  } catch (error) {
    logger.warn("Authentication token rejected", { code: error.code || "unknown" });
    return next(new HttpError(401, "unauthenticated", "A valid bearer token is required."));
  }
}

function serializeTransaction(data, id) {
  return {
    id,
    direction: data.direction,
    expectedAmountMinor: data.expectedAmountMinor,
    dueDate: data.dueDate,
    status: data.status,
    actualAmountMinor: data.actualAmountMinor ?? null,
    effectiveDate: data.effectiveDate ?? null,
    version: data.version,
    voided: Boolean(data.voidedAt),
  };
}

function checkIdempotency(snapshot, payloadHash) {
  if (!snapshot.exists) return null;
  const previous = snapshot.data();
  if (previous.payloadHash !== payloadHash) {
    throw new HttpError(
      409,
      "idempotency_key_reused",
      "This idempotency key was already used with different content.",
    );
  }
  return previous.response;
}

function saveIdempotency(transaction, ref, payloadHash, response) {
  transaction.create(ref, { payloadHash, response, createdAt: FieldValue.serverTimestamp() });
}

app.get("/openapi.json", (_req, res) => res.json(openApiDocument));
app.use(authenticate);

app.put(
  "/wallet",
  asyncRoute(async (req, res) => {
    const body = parseBody(walletSchema, req);
    ensureValidCivilDate(body.snapshotLocalDate);
    ensureValidTimeZone(body.timeZone);
    const ref = userRef(req.uid).collection("wallets").doc("main");
    await db.runTransaction(async (transaction) => {
      const existing = await transaction.get(ref);
      if (existing.exists) {
        throw new HttpError(
          409,
          "wallet_already_initialized",
          "The opening snapshot can only be initialized once.",
        );
      }
      transaction.create(ref, { ...body, createdAt: FieldValue.serverTimestamp() });
    });
    res.status(200).json({
      openingBalanceMinor: body.openingBalanceMinor,
      snapshotLocalDate: body.snapshotLocalDate,
    });
  }),
);

app.patch(
  "/wallet/time-zone",
  asyncRoute(async (req, res) => {
    const body = parseBody(timeZoneSchema, req);
    ensureValidTimeZone(body.timeZone);
    const ref = userRef(req.uid).collection("wallets").doc("main");
    await db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(ref);
      if (!snapshot.exists) {
        throw new HttpError(
          404,
          "wallet_not_initialized",
          "Initialize an opening snapshot before changing account settings.",
        );
      }
      transaction.update(ref, { timeZone: body.timeZone, updatedAt: FieldValue.serverTimestamp() });
    });
    res.json({ timeZone: body.timeZone });
  }),
);

app.post(
  "/transactions",
  asyncRoute(async (req, res) => {
    const body = parseBody(createTransactionSchema, req);
    ensureValidCivilDate(body.dueDate);
    const payload = {
      direction: body.direction,
      expectedAmountMinor: body.expectedAmountMinor,
      dueDate: body.dueDate,
    };
    const payloadHash = stableHash(payload);
    const keyRef = idempotencyRef(req.uid, body.idempotencyKey);
    const transactionRef = userRef(req.uid).collection("transactions").doc();
    const response = await db.runTransaction(async (transaction) => {
      const keySnapshot = await transaction.get(keyRef);
      const replay = checkIdempotency(keySnapshot, payloadHash);
      if (replay) return replay;

      const value = {
        ...payload,
        status: "PENDING",
        actualAmountMinor: null,
        effectiveDate: null,
        version: 1,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      };
      const result = serializeTransaction(value, transactionRef.id);
      transaction.create(transactionRef, value);
      saveIdempotency(transaction, keyRef, payloadHash, result);
      return result;
    });
    res.status(201).json(response);
  }),
);

app.patch(
  "/transactions/:id",
  asyncRoute(async (req, res) => {
    const body = parseBody(updatePendingTransactionSchema, req);
    ensureValidCivilDate(body.dueDate);
    const transactionRef = userRef(req.uid).collection("transactions").doc(req.params.id);
    const keyRef = idempotencyRef(req.uid, body.idempotencyKey);
    const payload = {
      transactionId: req.params.id,
      expectedVersion: body.expectedVersion,
      direction: body.direction,
      expectedAmountMinor: body.expectedAmountMinor,
      dueDate: body.dueDate,
    };
    const payloadHash = stableHash(payload);
    const response = await db.runTransaction(async (transaction) => {
      const keySnapshot = await transaction.get(keyRef);
      const replay = checkIdempotency(keySnapshot, payloadHash);
      if (replay) return replay;
      const itemSnapshot = await transaction.get(transactionRef);
      if (!itemSnapshot.exists) {
        throw new HttpError(404, "not_found", "The requested resource was not found.");
      }
      const item = itemSnapshot.data();
      if (item.status !== "PENDING") {
        throw new HttpError(409, "not_pending", "Only pending transactions can be edited.");
      }
      if (item.version !== body.expectedVersion) {
        throw new HttpError(
          409,
          "version_conflict",
          "The transaction changed. Reload it before trying again.",
        );
      }
      const next = {
        ...item,
        direction: body.direction,
        expectedAmountMinor: body.expectedAmountMinor,
        dueDate: body.dueDate,
        version: item.version + 1,
        updatedAt: FieldValue.serverTimestamp(),
      };
      const result = serializeTransaction(next, itemSnapshot.id);
      transaction.update(transactionRef, next);
      saveIdempotency(transaction, keyRef, payloadHash, result);
      return result;
    });
    res.json(response);
  }),
);

app.get(
  "/transactions/:id",
  asyncRoute(async (req, res) => {
    const [snapshot, walletSnapshot] = await Promise.all([
      userRef(req.uid).collection("transactions").doc(req.params.id).get(),
      userRef(req.uid).collection("wallets").doc("main").get(),
    ]);
    if (!snapshot.exists || !walletSnapshot.exists) {
      throw new HttpError(404, "not_found", "The requested resource was not found.");
    }
    const data = snapshot.data();
    const accountLocalToday = civilDateAt(new Date(), walletSnapshot.data().timeZone);
    const displayStatus =
      data.status === "PENDING" && data.dueDate < accountLocalToday ? "OVERDUE" : data.status;
    res.json({ ...serializeTransaction(data, snapshot.id), displayStatus });
  }),
);

app.get(
  "/transactions/:id/audit",
  asyncRoute(async (req, res) => {
    const transactionRef = userRef(req.uid).collection("transactions").doc(req.params.id);
    const snapshot = await transactionRef.get();
    if (!snapshot.exists) {
      throw new HttpError(404, "not_found", "The requested resource was not found.");
    }
    const audit = await userRef(req.uid)
      .collection("adjustments")
      .where("transactionId", "==", req.params.id)
      .orderBy("createdAt", "asc")
      .get();
    res.json({
      entries: audit.docs.map((entry) => {
        const data = entry.data();
        return {
          id: entry.id,
          type: data.type,
          actorUid: data.actorUid,
          before: data.before,
          after: data.after,
          reason: data.reason,
          createdAt: data.createdAt?.toDate?.().toISOString() ?? null,
        };
      }),
    });
  }),
);

app.post(
  "/transactions/:id/confirm",
  asyncRoute(async (req, res) => {
    const body = parseBody(confirmSchema, req);
    ensureValidCivilDate(body.effectiveDate);
    const transactionRef = userRef(req.uid).collection("transactions").doc(req.params.id);
    const walletRef = userRef(req.uid).collection("wallets").doc("main");
    const keyRef = idempotencyRef(req.uid, body.idempotencyKey);
    const payloadHash = stableHash({
      transactionId: req.params.id,
      expectedVersion: body.expectedVersion,
      actualAmountMinor: body.actualAmountMinor,
      effectiveDate: body.effectiveDate,
      sameDaySnapshotAcknowledged: body.sameDaySnapshotAcknowledged,
    });

    const response = await db.runTransaction(async (transaction) => {
      const keySnapshot = await transaction.get(keyRef);
      const replay = checkIdempotency(keySnapshot, payloadHash);
      if (replay) return replay;
      const [itemSnapshot, walletSnapshot] = await Promise.all([
        transaction.get(transactionRef),
        transaction.get(walletRef),
      ]);
      if (!itemSnapshot.exists || !walletSnapshot.exists) {
        throw new HttpError(404, "not_found", "The requested resource was not found.");
      }
      const item = itemSnapshot.data();
      if (item.status !== "PENDING") {
        throw new HttpError(409, "not_pending", "Only pending transactions can be confirmed.");
      }
      if (item.version !== body.expectedVersion) {
        throw new HttpError(
          409,
          "version_conflict",
          "The transaction changed. Reload it before trying again.",
        );
      }
      ensureSnapshotBoundary(
        body.effectiveDate,
        walletSnapshot.data().snapshotLocalDate,
        body.sameDaySnapshotAcknowledged,
      );
      const next = {
        ...item,
        status: "CONFIRMED",
        actualAmountMinor: body.actualAmountMinor,
        effectiveDate: body.effectiveDate,
        version: item.version + 1,
        confirmedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      };
      const result = serializeTransaction(next, itemSnapshot.id);
      transaction.update(transactionRef, next);
      saveIdempotency(transaction, keyRef, payloadHash, result);
      return result;
    });
    res.json(response);
  }),
);

app.post(
  "/transactions/:id/reschedule",
  asyncRoute(async (req, res) => {
    const body = parseBody(rescheduleSchema, req);
    ensureValidCivilDate(body.dueDate);
    const transactionRef = userRef(req.uid).collection("transactions").doc(req.params.id);
    const keyRef = idempotencyRef(req.uid, body.idempotencyKey);
    const payloadHash = stableHash({
      transactionId: req.params.id,
      expectedVersion: body.expectedVersion,
      dueDate: body.dueDate,
    });
    const response = await db.runTransaction(async (transaction) => {
      const keySnapshot = await transaction.get(keyRef);
      const replay = checkIdempotency(keySnapshot, payloadHash);
      if (replay) return replay;
      const itemSnapshot = await transaction.get(transactionRef);
      if (!itemSnapshot.exists) {
        throw new HttpError(404, "not_found", "The requested resource was not found.");
      }
      const item = itemSnapshot.data();
      if (item.status !== "PENDING") {
        throw new HttpError(409, "not_pending", "Only pending transactions can be rescheduled.");
      }
      if (item.version !== body.expectedVersion) {
        throw new HttpError(
          409,
          "version_conflict",
          "The transaction changed. Reload it before trying again.",
        );
      }
      const next = {
        ...item,
        dueDate: body.dueDate,
        version: item.version + 1,
        updatedAt: FieldValue.serverTimestamp(),
      };
      const result = serializeTransaction(next, itemSnapshot.id);
      transaction.update(transactionRef, next);
      saveIdempotency(transaction, keyRef, payloadHash, result);
      return result;
    });
    res.json(response);
  }),
);

app.post(
  "/transactions/:id/cancel",
  asyncRoute(async (req, res) => {
    const body = parseBody(cancelSchema, req);
    const transactionRef = userRef(req.uid).collection("transactions").doc(req.params.id);
    const keyRef = idempotencyRef(req.uid, body.idempotencyKey);
    const payloadHash = stableHash({
      transactionId: req.params.id,
      expectedVersion: body.expectedVersion,
    });
    const response = await db.runTransaction(async (transaction) => {
      const keySnapshot = await transaction.get(keyRef);
      const replay = checkIdempotency(keySnapshot, payloadHash);
      if (replay) return replay;
      const itemSnapshot = await transaction.get(transactionRef);
      if (!itemSnapshot.exists) {
        throw new HttpError(404, "not_found", "The requested resource was not found.");
      }
      const item = itemSnapshot.data();
      if (item.status !== "PENDING") {
        throw new HttpError(409, "not_pending", "Only pending transactions can be canceled.");
      }
      if (item.version !== body.expectedVersion) {
        throw new HttpError(
          409,
          "version_conflict",
          "The transaction changed. Reload it before trying again.",
        );
      }
      const next = {
        ...item,
        status: "CANCELED",
        version: item.version + 1,
        updatedAt: FieldValue.serverTimestamp(),
      };
      const result = serializeTransaction(next, itemSnapshot.id);
      transaction.update(transactionRef, next);
      saveIdempotency(transaction, keyRef, payloadHash, result);
      return result;
    });
    res.json(response);
  }),
);

app.post(
  "/transactions/:id/correct",
  asyncRoute(async (req, res) => {
    const body = parseBody(correctSchema, req);
    ensureValidCivilDate(body.effectiveDate);
    const transactionRef = userRef(req.uid).collection("transactions").doc(req.params.id);
    const walletRef = userRef(req.uid).collection("wallets").doc("main");
    const keyRef = idempotencyRef(req.uid, body.idempotencyKey);
    const payloadHash = stableHash({
      transactionId: req.params.id,
      expectedVersion: body.expectedVersion,
      actualAmountMinor: body.actualAmountMinor,
      effectiveDate: body.effectiveDate,
      sameDaySnapshotAcknowledged: body.sameDaySnapshotAcknowledged,
      reason: body.reason ?? null,
    });

    const response = await db.runTransaction(async (transaction) => {
      const keySnapshot = await transaction.get(keyRef);
      const replay = checkIdempotency(keySnapshot, payloadHash);
      if (replay) return replay;
      const [itemSnapshot, walletSnapshot] = await Promise.all([
        transaction.get(transactionRef),
        transaction.get(walletRef),
      ]);
      if (!itemSnapshot.exists || !walletSnapshot.exists) {
        throw new HttpError(404, "not_found", "The requested resource was not found.");
      }
      const item = itemSnapshot.data();
      if (item.status !== "CONFIRMED" || item.voidedAt) {
        throw new HttpError(
          409,
          "not_correctable",
          "Only active confirmed transactions can be corrected.",
        );
      }
      if (item.version !== body.expectedVersion) {
        throw new HttpError(
          409,
          "version_conflict",
          "The transaction changed. Reload it before trying again.",
        );
      }
      ensureSnapshotBoundary(
        body.effectiveDate,
        walletSnapshot.data().snapshotLocalDate,
        body.sameDaySnapshotAcknowledged,
      );
      const next = {
        ...item,
        actualAmountMinor: body.actualAmountMinor,
        effectiveDate: body.effectiveDate,
        version: item.version + 1,
        updatedAt: FieldValue.serverTimestamp(),
      };
      const auditRef = userRef(req.uid).collection("adjustments").doc();
      const result = serializeTransaction(next, itemSnapshot.id);
      transaction.update(transactionRef, next);
      transaction.create(auditRef, {
        type: "CORRECTION",
        transactionId: itemSnapshot.id,
        actorUid: req.uid,
        before: {
          actualAmountMinor: item.actualAmountMinor,
          effectiveDate: item.effectiveDate,
          version: item.version,
        },
        after: {
          actualAmountMinor: body.actualAmountMinor,
          effectiveDate: body.effectiveDate,
          version: next.version,
        },
        reason: body.reason ?? null,
        createdAt: FieldValue.serverTimestamp(),
      });
      saveIdempotency(transaction, keyRef, payloadHash, result);
      return result;
    });
    res.json(response);
  }),
);

app.post(
  "/transactions/:id/void",
  asyncRoute(async (req, res) => {
    const body = parseBody(voidSchema, req);
    const transactionRef = userRef(req.uid).collection("transactions").doc(req.params.id);
    const keyRef = idempotencyRef(req.uid, body.idempotencyKey);
    const payloadHash = stableHash({
      transactionId: req.params.id,
      expectedVersion: body.expectedVersion,
      reason: body.reason ?? null,
    });

    const response = await db.runTransaction(async (transaction) => {
      const keySnapshot = await transaction.get(keyRef);
      const replay = checkIdempotency(keySnapshot, payloadHash);
      if (replay) return replay;
      const itemSnapshot = await transaction.get(transactionRef);
      if (!itemSnapshot.exists) {
        throw new HttpError(404, "not_found", "The requested resource was not found.");
      }
      const item = itemSnapshot.data();
      if (item.status !== "CONFIRMED" || item.voidedAt) {
        throw new HttpError(
          409,
          "not_voidable",
          "Only active confirmed transactions can be voided.",
        );
      }
      if (item.version !== body.expectedVersion) {
        throw new HttpError(
          409,
          "version_conflict",
          "The transaction changed. Reload it before trying again.",
        );
      }
      const nextVersion = item.version + 1;
      const adjustmentRef = userRef(req.uid).collection("adjustments").doc();
      const result = { id: itemSnapshot.id, status: "VOIDED", version: nextVersion };
      transaction.update(transactionRef, {
        voidedAt: FieldValue.serverTimestamp(),
        version: nextVersion,
        updatedAt: FieldValue.serverTimestamp(),
      });
      transaction.create(adjustmentRef, {
        type: "REVERSAL",
        transactionId: itemSnapshot.id,
        actorUid: req.uid,
        effectMinor: -directionEffect(item.direction, item.actualAmountMinor),
        before: { status: item.status, version: item.version },
        after: { status: "VOIDED", version: nextVersion },
        reason: body.reason ?? null,
        createdAt: FieldValue.serverTimestamp(),
      });
      saveIdempotency(transaction, keyRef, payloadHash, result);
      return result;
    });
    res.json(response);
  }),
);

app.get(
  "/balance",
  asyncRoute(async (req, res) => {
    const walletSnapshot = await userRef(req.uid).collection("wallets").doc("main").get();
    if (!walletSnapshot.exists) {
      throw new HttpError(
        404,
        "wallet_not_initialized",
        "Initialize an opening snapshot before reading the balance.",
      );
    }
    const [transactionsSnapshot, adjustmentsSnapshot] = await Promise.all([
      userRef(req.uid).collection("transactions").where("status", "==", "CONFIRMED").get(),
      userRef(req.uid).collection("adjustments").where("type", "==", "REVERSAL").get(),
    ]);
    let balanceMinor = walletSnapshot.data().openingBalanceMinor;
    for (const item of transactionsSnapshot.docs) {
      const data = item.data();
      balanceMinor += directionEffect(data.direction, data.actualAmountMinor);
    }
    for (const item of adjustmentsSnapshot.docs) {
      balanceMinor += item.data().effectMinor;
    }
    res.json({ balanceMinor });
  }),
);

app.use((error, _req, res, _next) => {
  if (error instanceof HttpError) {
    return res.status(error.status).json({ error: { code: error.code, message: error.message } });
  }
  if (error?.type === "entity.parse.failed") {
    return res
      .status(400)
      .json({ error: { code: "invalid_json", message: "The request body must be valid JSON." } });
  }
  logger.error("Unexpected emulator spike API error", {
    message: error?.message || "unknown error",
  });
  return res
    .status(500)
    .json({ error: { code: "internal", message: "The request could not be completed." } });
});

export const api = onRequest({ region: "us-central1" }, app);
