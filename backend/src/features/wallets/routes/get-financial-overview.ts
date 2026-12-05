import { Router } from "express";
import {
  civilDateSchema,
  financialOverviewSchema,
  reserveSchema,
  recurrenceSchema,
  transactionSchema,
  walletSchema,
} from "@spendwise/contracts";
import {
  calculateCurrentBalance,
  calculateDailyBudget,
  addCivilDays,
  civilDateAt,
  recurrenceOccurrencesBetween,
  toSafeMinorUnits,
  type FinancialTransaction,
} from "@spendwise/domain";
import { authenticate } from "../../../middleware/authenticate.js";
import { getUid } from "../../../lib/auth-context.js";
import { firestore } from "../../../lib/firebase-admin.js";
import { HttpError } from "../../../lib/http-error.js";
import { maxAccountTransactions } from "../../../config/limits.js";
import { getRefs, missingWallet } from "../wallet-common.js";

const router = Router();

router.get("/financial-overview", authenticate, async (request, response) => {
  const uid = getUid(response.locals);
  const { walletRef, reserveRef, transactionsRef } = getRefs(uid);
  const recurrenceRef = firestore.collection("users").doc(uid).collection("recurrences");
  const [walletSnapshot, reserveSnapshot, transactionSnapshot, recurrenceSnapshot] =
    await firestore.runTransaction(async (transaction) =>
      Promise.all([
        transaction.get(walletRef),
        transaction.get(reserveRef),
        transaction.get(transactionsRef.limit(maxAccountTransactions + 1)),
        transaction.get(recurrenceRef.limit(maxAccountTransactions + 1)),
      ]),
    );
  if (!walletSnapshot.exists) missingWallet();
  if (transactionSnapshot.size > maxAccountTransactions) {
    throw new HttpError(
      413,
      "account_history_limit_exceeded",
      "The account exceeds the current overview history limit.",
    );
  }
  if (recurrenceSnapshot.size > maxAccountTransactions) {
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
  let expectedIncomeTotal = 0n;
  for (const transaction of transactions) {
    if (
      transaction.type === "income" &&
      transaction.status === "PENDING" &&
      transaction.dueDate > today &&
      transaction.dueDate <= budgetTargetDate
    ) {
      expectedIncomeTotal += BigInt(transaction.expectedAmountMinor);
    }
  }
  let generatedIncomeCount = 0;
  if (budgetTargetDate > today) {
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
        toDate: budgetTargetDate,
        ...(recurrence.endDate === undefined ? {} : { endDate: recurrence.endDate }),
      });
      for (const occurrence of occurrences) {
        if (materializedOccurrences.has(occurrence.occurrenceId)) continue;
        generatedIncomeCount += 1;
        if (generatedIncomeCount > maxAccountTransactions) {
          throw new HttpError(
            413,
            "recurrence_occurrence_limit_exceeded",
            "The selected target contains too many unmaterialized recurring incomes.",
          );
        }
        expectedIncomeTotal += BigInt(recurrence.expectedAmountMinor);
      }
    }
  }
  const expectedIncomeMinor = toSafeMinorUnits(expectedIncomeTotal, "expectedIncomeMinor");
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
      if (generatedExpenseCount > maxAccountTransactions) {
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
    expectedIncomeMinor,
    commitmentsMinor: budget.commitmentsMinor,
    freeBalanceMinor: budget.freeBalanceMinor,
    deficitMinor: budget.deficitMinor,
    eligibleSpendingDays: budget.eligibleSpendingDays,
    dailyBudgetMinor: targetDate === undefined ? null : budget.dailyBudgetMinor,
    remainderMinor: targetDate === undefined ? null : budget.remainderMinor,
  });
  response.status(200).json(overview);
});

export { router as getFinancialOverviewRouter };
