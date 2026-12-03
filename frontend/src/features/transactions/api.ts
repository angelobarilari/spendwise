import {
  transactionListSchema,
  type TransactionStatusFilter,
  transactionViewSchema,
  type CancelTransaction,
  type ConfirmTransaction,
  type CorrectTransaction,
  type CreateTransaction,
  type ReverseTransaction,
  type RescheduleTransaction,
  type UpdateTransaction,
} from "@spendwise/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "../../lib/api/client";
import { privateQueryKeys } from "../../lib/query/private-query-keys";

export type StatusFilter = TransactionStatusFilter;

export function useTransactionsQuery(uid: string, status?: StatusFilter) {
  const query: `/api/v1/${string}` = status
    ? `/api/v1/transactions?status=${status}`
    : "/api/v1/transactions";
  return useQuery({
    queryKey: privateQueryKeys.transactions(uid, status),
    queryFn: ({ signal }) =>
      apiRequest(query, { auth: "required", signal }, transactionListSchema.parse),
    enabled: uid.length > 0,
  });
}

function useTransactionMutation<TInput>(
  uid: string,
  endpoint: (id: string) => `/api/v1/${string}`,
  method: "POST" | "PATCH",
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: TInput }) =>
      apiRequest(
        endpoint(encodeURIComponent(id)),
        { method, auth: "required", body: JSON.stringify(input) },
        transactionViewSchema.parse,
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: privateQueryKeys.user(uid) });
    },
  });
}

export function useCreateTransactionMutation(uid: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateTransaction) =>
      apiRequest(
        "/api/v1/transactions",
        { method: "POST", auth: "required", body: JSON.stringify(input) },
        transactionViewSchema.parse,
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: privateQueryKeys.user(uid) });
    },
  });
}

export function useUpdateTransactionMutation(uid: string) {
  return useTransactionMutation<UpdateTransaction>(
    uid,
    (id) => `/api/v1/transactions/${id}`,
    "PATCH",
  );
}

export function useConfirmTransactionMutation(uid: string) {
  return useTransactionMutation<ConfirmTransaction>(
    uid,
    (id) => `/api/v1/transactions/${id}/confirm`,
    "POST",
  );
}

export function useRescheduleTransactionMutation(uid: string) {
  return useTransactionMutation<RescheduleTransaction>(
    uid,
    (id) => `/api/v1/transactions/${id}/reschedule`,
    "POST",
  );
}

export function useCancelTransactionMutation(uid: string) {
  return useTransactionMutation<CancelTransaction>(
    uid,
    (id) => `/api/v1/transactions/${id}/cancel`,
    "POST",
  );
}

export function useCorrectTransactionMutation(uid: string) {
  return useTransactionMutation<CorrectTransaction>(
    uid,
    (id) => `/api/v1/transactions/${id}/corrections`,
    "POST",
  );
}

export function useReverseTransactionMutation(uid: string) {
  return useTransactionMutation<ReverseTransaction>(
    uid,
    (id) => `/api/v1/transactions/${id}/reversals`,
    "POST",
  );
}
