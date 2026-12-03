import {
  recurrenceListSchema,
  recurrenceOccurrenceListSchema,
  recurrenceSchema,
  type CreateRecurrence,
  type UpdateRecurrence,
} from "@spendwise/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "../../lib/api/client";
import { privateQueryKeys } from "../../lib/query/private-query-keys";

export function useRecurrencesQuery(uid: string) {
  return useQuery({
    queryKey: privateQueryKeys.recurrences(uid),
    queryFn: ({ signal }) =>
      apiRequest("/api/v1/recurrences", { auth: "required", signal }, recurrenceListSchema.parse),
    enabled: uid.length > 0,
  });
}

export function useOccurrencesQuery(uid: string, recurrenceId: string, from: string, to: string) {
  const path: `/api/v1/${string}` = `/api/v1/recurrences/${encodeURIComponent(recurrenceId)}/occurrences?from=${from}&to=${to}`;
  return useQuery({
    queryKey: privateQueryKeys.occurrences(uid, recurrenceId, from, to),
    queryFn: ({ signal }) =>
      apiRequest(path, { auth: "required", signal }, recurrenceOccurrenceListSchema.parse),
    enabled: Boolean(uid && recurrenceId && from && to),
  });
}

export function useCreateRecurrenceMutation(uid: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateRecurrence) =>
      apiRequest(
        "/api/v1/recurrences",
        { method: "POST", auth: "required", body: JSON.stringify(input) },
        recurrenceSchema.parse,
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: privateQueryKeys.user(uid) });
    },
  });
}

export function useUpdateRecurrenceMutation(uid: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateRecurrence }) =>
      apiRequest(
        `/api/v1/recurrences/${encodeURIComponent(id)}`,
        { method: "PATCH", auth: "required", body: JSON.stringify(input) },
        recurrenceSchema.parse,
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: privateQueryKeys.user(uid) });
    },
  });
}
