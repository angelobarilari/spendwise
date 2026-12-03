import {
  financialOverviewSchema,
  reserveSchema,
  walletSchema,
  type CreateWallet,
  type UpdateReserve,
  type UpdateWallet,
} from "@spendwise/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { apiRequest } from "../../lib/api/client";
import { privateQueryKeys } from "../../lib/query/private-query-keys";

const createdWalletResponseSchema = z.object({ wallet: walletSchema }).strict();

export function useWalletQuery(uid: string) {
  return useQuery({
    queryKey: privateQueryKeys.wallet(uid),
    queryFn: ({ signal }) =>
      apiRequest("/api/v1/wallet", { auth: "required", signal }, walletSchema.parse),
    enabled: uid.length > 0,
    retry: false,
  });
}

export function useReserveQuery(uid: string) {
  return useQuery({
    queryKey: privateQueryKeys.reserve(uid),
    queryFn: ({ signal }) =>
      apiRequest("/api/v1/reserve", { auth: "required", signal }, reserveSchema.parse),
    enabled: uid.length > 0,
  });
}

export function useOverviewQuery(uid: string, targetDate?: string) {
  const query: `/api/v1/${string}` = targetDate
    ? `/api/v1/financial-overview?targetDate=${encodeURIComponent(targetDate)}`
    : "/api/v1/financial-overview";
  return useQuery({
    queryKey: privateQueryKeys.overview(uid, targetDate),
    queryFn: ({ signal }) =>
      apiRequest(query, { auth: "required", signal }, financialOverviewSchema.parse),
    enabled: uid.length > 0,
  });
}

export function useCreateWalletMutation(uid: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateWallet) =>
      apiRequest(
        "/api/v1/wallet",
        { method: "POST", auth: "required", body: JSON.stringify(input) },
        (value) => createdWalletResponseSchema.parse(value).wallet,
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: privateQueryKeys.user(uid) });
    },
  });
}

export function useUpdateWalletMutation(uid: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateWallet) =>
      apiRequest(
        "/api/v1/wallet",
        { method: "PATCH", auth: "required", body: JSON.stringify(input) },
        walletSchema.parse,
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: privateQueryKeys.user(uid) });
    },
  });
}

export function useUpdateReserveMutation(uid: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateReserve) =>
      apiRequest(
        "/api/v1/reserve",
        { method: "PATCH", auth: "required", body: JSON.stringify(input) },
        reserveSchema.parse,
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: privateQueryKeys.user(uid) });
    },
  });
}
