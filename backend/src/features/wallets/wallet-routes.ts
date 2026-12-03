import { randomUUID } from "node:crypto";
import { Router } from "express";
import {
  createWalletSchema,
  civilDateSchema,
  financialOverviewSchema,
  reserveSchema,
  updateReserveSchema,
  updateWalletSchema,
  recurrenceSchema,
  transactionSchema,
  walletSchema,
} from "@spendwise/contracts";
import {
  calculateCurrentBalance,
  calculateDailyBudget,
  addCivilDays,
  civilDateAt,
  civilDateTimeAt,
  recurrenceOccurrencesBetween,
  type FinancialTransaction,
} from "@spendwise/domain";
import { authenticate } from "../../middleware/authenticate.js";
import { getUid } from "../../lib/auth-context.js";
import { firestore } from "../../lib/firebase-admin.js";
import { idempotentResult, runIdempotent } from "../../lib/idempotency.js";
import { HttpError } from "../../lib/http-error.js";
import { parseBody } from "../../lib/request-validation.js";

const router = Router();
const accountTransactionLimit = 400;

function getRefs(uid: string) {
  const userRef = firestore.collection("users").doc(uid);
  return {
    walletRef: userRef.collection("wallets").doc("current"),
    reserveRef: userRef.collection("reserves").doc("current"),
    transactionsRef: userRef.collection("transactions"),
  };
}

function missingWallet(): never {
  throw new HttpError(404, "wallet_not_found", "No wallet is available for this account.");
}

router.post("/wallet", authenticate, async (request, response) => {
  const input = parseBody(createWalletSchema, request.body);
  const uid = getUid(response.locals);
  const { walletRef, reserveRef } = getRefs(uid);
  const now = new Date();
  const wallet = walletSchema.parse({
    id: randomUUID(),
    name: input.name,
    currency: input.currency,
    openingBalanceMinor: input.openingBalanceMinor,
    snapshotAtUtc: input.snapshotAtUtc,
    snapshotLocalDate: civilDateAt(new Date(input.snapshotAtUtc), input.timeZone),
    snapshotLocalDateTime: civilDateTimeAt(new Date(input.snapshotAtUtc), input.timeZone),
    snapshotTimeZone: input.timeZone,
    timeZone: input.timeZone,
    version: 1,
  });
  const result = await runIdempotent({
    uid,
    operation: "wallet.create",
    key: input.idempotencyKey,
    payload: input,
    execute: async (transaction) => {
      const currentWallet = await transaction.get(walletRef);
      if (currentWallet.exists) {
        throw new HttpError(409, "wallet_already_exists", "This account already has a wallet.");
      }
      const reserve = reserveSchema.parse({ amountMinor: 0, version: 1 });
      transaction.create(walletRef, { ...wallet, createdAt: now.toISOString() });
      transaction.create(reserveRef, { ...reserve, updatedAt: now.toISOString() });
      return idempotentResult(201, { wallet });
    },
  });
  response.status(result.status).json(result.body);
});

router.get("/wallet", authenticate, async (_request, response) => {
  const uid = getUid(response.locals);
  const { walletRef } = getRefs(uid);
  const snapshot = await walletRef.get();
  if (!snapshot.exists) missingWallet();
  response.status(200).json(walletSchema.parse(snapshot.data()));
});

router.patch("/wallet", authenticate, async (request, response) => {
  const input = parseBody(updateWalletSchema, request.body);
  const uid = getUid(response.locals);
  const { walletRef } = getRefs(uid);
  const result = await runIdempotent({
    uid,
    operation: "wallet.update",
    key: input.idempotencyKey,
    payload: input,
    execute: async (transaction) => {
      const walletSnapshot = await transaction.get(walletRef);
      if (!walletSnapshot.exists) missingWallet();
      const current = walletSchema.parse(walletSnapshot.data());
      if (current.version !== input.expectedVersion) {
        throw new HttpError(409, "version_conflict", "The wallet changed; reload before updating.");
      }
      if (current.version >= Number.MAX_SAFE_INTEGER) {
        throw new HttpError(409, "version_exhausted", "The wallet version limit was reached.");
      }
      const updated = walletSchema.parse({
        ...current,
        ...(input.name === undefined ? {} : { name: input.name }),
        ...(input.timeZone === undefined ? {} : { timeZone: input.timeZone }),
        version: current.version + 1,
      });
      transaction.update(walletRef, {
        ...updated,
        updatedAt: new Date().toISOString(),
      });
      return idempotentResult(200, updated);
    },
  });
  response.status(result.status).json(result.body);
});

router.get("/reserve", authenticate, async (_request, response) => {
  const uid = getUid(response.locals);
  const { walletRef, reserveRef } = getRefs(uid);
  const [walletSnapshot, reserveSnapshot] = await Promise.all([walletRef.get(), reserveRef.get()]);
  if (!walletSnapshot.exists) missingWallet();
  const reserve = reserveSnapshot.exists
    ? reserveSchema.parse(reserveSnapshot.data())
    : reserveSchema.parse({ amountMinor: 0, version: 1 });
  response.status(200).json(reserve);
});

router.patch("/reserve", authenticate, async (request, response) => {
  const input = parseBody(updateReserveSchema, request.body);
  const uid = getUid(response.locals);
  const { walletRef, reserveRef } = getRefs(uid);
  const result = await runIdempotent({
    uid,
    operation: "reserve.update",
    key: input.idempotencyKey,
    payload: input,
    execute: async (transaction) => {
      const [walletSnapshot, reserveSnapshot] = await Promise.all([
        transaction.get(walletRef),
        transaction.get(reserveRef),
      ]);
      if (!walletSnapshot.exists) missingWallet();
      const current = reserveSnapshot.exists
        ? reserveSchema.parse(reserveSnapshot.data())
        : reserveSchema.parse({ amountMinor: 0, version: 1 });
      if (current.version !== input.expectedVersion) {
        throw new HttpError(
          409,
          "version_conflict",
          "The reserve changed; reload before updating.",
        );
      }
      if (current.version >= Number.MAX_SAFE_INTEGER) {
        throw new HttpError(409, "version_exhausted", "The reserve version limit was reached.");
      }
      const updated = reserveSchema.parse({
        amountMinor: input.amountMinor,
        ...(input.label === undefined ? {} : { label: input.label }),
        version: current.version + 1,
      });
      transaction.set(reserveRef, {
        ...updated,
        updatedAt: new Date().toISOString(),
      });
      return idempotentResult(200, updated);
    },
  });
  response.status(result.status).json(result.body);
});

router.get("/financial-overview", authenticate, async (request, response) => {
  const uid = getUid(response.locals);
  const { walletRef, reserveRef, transactionsRef } = getRefs(uid);
  const recurrenceRef = firestore.collection("users").doc(uid).collection("recurrences");
  const [walletSnapshot, reserveSnapshot, transactionSnapshot, recurrenceSnapshot] =
    await firestore.runTransaction(async (transaction) =>
      Promise.all([
        transaction.get(walletRef),
        transaction.get(reserveRef),
        transaction.get(transactionsRef.limit(accountTransactionLimit + 1)),
        transaction.get(recurrenceRef.limit(accountTransactionLimit + 1)),
      ]),
    );
  if (!walletSnapshot.exists) missingWallet();
  if (transactionSnapshot.size > accountTransactionLimit) {
    throw new HttpError(
      413,
      "account_history_limit_exceeded",
      "The account exceeds the current overview history limit.",
    );
  }
  if (recurrenceSnapshot.size > accountTransactionLimit) {
    throw new HttpError(
      413,
      "recurrence_limit_exceeded",
      "The account exceeds the current recurrence history limit.",
    );
  }
  const wallet = walletSchema.parse(walletSnapshot.data());
  const transactions = transactionSnapshot.docs.map((document) =>
    transactionSchema.parse(document.data()),
  );
  const recurrences = recurrenceSnapshot.docs.map((document) =>
    recurrenceSchema.parse(document.data()),
  );
  const financialTransactions: FinancialTransaction[] = transactions.map((value) => ({
    id: String(value.id),
    currency: wallet.currency,
    direction: value.type === "income" ? "INCOME" : "EXPENSE",
    expectedAmountMinor: Number(value.expectedAmountMinor),
    dueDate: String(value.dueDate),
    status: value.status,
    ...(value.confirmedAmountMinor === undefined
      ? {}
      : { confirmedAmountMinor: Number(value.confirmedAmountMinor) }),
    ...(value.effectiveDate === undefined ? {} : { effectiveDate: String(value.effectiveDate) }),
    ...(value.sameDaySnapshotAcknowledgedAt === undefined
      ? {}
      : { sameDaySnapshotAcknowledged: true }),
    ...(value.reversedByAdjustmentId === undefined
      ? {}
      : { reversedByAdjustmentId: String(value.reversedByAdjustmentId) }),
    version: Number(value.version),
  }));
  const currentBalanceMinor = calculateCurrentBalance({
    wallet,
    transactions: financialTransactions,
  });
  const today = civilDateAt(new Date(), wallet.timeZone);
  const pendingIncomeDates = transactions
    .filter(
      (value) => value.type === "income" && value.status === "PENDING" && value.dueDate > today,
    )
    .map((value) => value.dueDate);
  const materializedOccurrences = new Set(
    transactions.flatMap((value) => (value.occurrenceId === undefined ? [] : [value.occurrenceId])),
  );
  const recurringIncomeDates: string[] = [];
  const incomeHorizon = addCivilDays(today, 62);
  for (const recurrence of recurrences) {
    if (recurrence.status !== "ACTIVE" || recurrence.type !== "income") continue;
    const occurrences = recurrenceOccurrencesBetween({
      seriesId: recurrence.id,
      frequency: recurrence.frequency,
      anchorDate: recurrence.anchorDate,
      ...(recurrence.twiceMonthlyDays === undefined
        ? {}
        : { twiceMonthlyDays: recurrence.twiceMonthlyDays }),
      fromDate: addCivilDays(today, 1),
      toDate: incomeHorizon,
      ...(recurrence.endDate === undefined ? {} : { endDate: recurrence.endDate }),
    });
    for (const occurrence of occurrences) {
      if (!materializedOccurrences.has(occurrence.occurrenceId)) {
        recurringIncomeDates.push(occurrence.date);
      }
    }
  }
  const requestedTargetDate = request.query.targetDate;
  if (requestedTargetDate !== undefined && typeof requestedTargetDate !== "string") {
    throw new HttpError(
      400,
      "invalid_target_date",
      "targetDate must be a single YYYY-MM-DD value.",
    );
  }
  if (
    requestedTargetDate !== undefined &&
    !civilDateSchema.safeParse(requestedTargetDate).success
  ) {
    throw new HttpError(
      400,
      "invalid_target_date",
      "targetDate must be a valid YYYY-MM-DD civil date.",
    );
  }
  const automaticTargetDate = [...pendingIncomeDates, ...recurringIncomeDates].sort()[0];
  const targetDate =
    requestedTargetDate ??
    (typeof automaticTargetDate === "string" ? automaticTargetDate : undefined);
  if (targetDate !== undefined && targetDate < today) {
    throw new HttpError(
      400,
      "invalid_target_date",
      "targetDate may not be before account-local today.",
    );
  }
  if (targetDate !== undefined && targetDate > addCivilDays(today, 3660)) {
    throw new HttpError(
      400,
      "invalid_target_date",
      "targetDate may not be more than 3,660 days ahead.",
    );
  }
  const reserve = reserveSnapshot.exists
    ? reserveSchema.parse(reserveSnapshot.data())
    : reserveSchema.parse({ amountMinor: 0, version: 1 });
  const budgetTargetDate = targetDate ?? today;
  const expenses = transactions
    .filter((value) => value.type === "expense")
    .map((value) => {
      if (value.status === "CONFIRMED") {
        const amountMinor = value.confirmedAmountMinor;
        if (amountMinor === undefined) {
          throw new HttpError(
            500,
            "invalid_transaction_record",
            "A confirmed transaction is missing its actual amount.",
          );
        }
        return { amountMinor, dueDate: value.dueDate, status: value.status };
      }
      return {
        amountMinor: value.expectedAmountMinor,
        dueDate: value.dueDate,
        status: value.status,
      };
    });
  let generatedExpenseCount = 0;
  for (const recurrence of recurrences) {
    if (recurrence.type !== "expense") continue;
    const recurrenceTargetDate =
      recurrence.status === "CANCELED" && budgetTargetDate > today ? today : budgetTargetDate;
    if (recurrence.startDate > recurrenceTargetDate) continue;
    const occurrences = recurrenceOccurrencesBetween({
      seriesId: recurrence.id,
      frequency: recurrence.frequency,
      anchorDate: recurrence.anchorDate,
      ...(recurrence.twiceMonthlyDays === undefined
        ? {}
        : { twiceMonthlyDays: recurrence.twiceMonthlyDays }),
      fromDate: recurrence.startDate,
      toDate: recurrenceTargetDate,
      ...(recurrence.endDate === undefined ? {} : { endDate: recurrence.endDate }),
    });
    for (const occurrence of occurrences) {
      if (materializedOccurrences.has(occurrence.occurrenceId)) continue;
      generatedExpenseCount += 1;
      if (generatedExpenseCount > accountTransactionLimit) {
        throw new HttpError(
          413,
          "recurrence_occurrence_limit_exceeded",
          "The selected target contains too many unmaterialized recurring expenses.",
        );
      }
      expenses.push({
        amountMinor: recurrence.expectedAmountMinor,
        dueDate: occurrence.date,
        status: "PENDING",
      });
    }
  }
  const budget = calculateDailyBudget({
    currency: wallet.currency,
    currentBalanceMinor,
    reserveMinor: reserve.amountMinor,
    today,
    targetDate: budgetTargetDate,
    expenses,
  });
  const overview = financialOverviewSchema.parse({
    status: targetDate === undefined ? "NEEDS_TARGET" : "READY",
    currency: wallet.currency,
    accountLocalToday: today,
    currentBalanceMinor,
    reserveMinor: reserve.amountMinor,
    targetDate: targetDate ?? null,
    commitmentsMinor: budget.commitmentsMinor,
    freeBalanceMinor: budget.freeBalanceMinor,
    deficitMinor: budget.deficitMinor,
    eligibleSpendingDays: budget.eligibleSpendingDays,
    dailyBudgetMinor: targetDate === undefined ? null : budget.dailyBudgetMinor,
    remainderMinor: targetDate === undefined ? null : budget.remainderMinor,
  });
  response.status(200).json(overview);
});

export { router as walletRouter };
