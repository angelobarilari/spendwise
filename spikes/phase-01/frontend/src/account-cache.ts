import type { QueryClient } from "@tanstack/react-query";

export function privateQueryKey(uid: string, ...segments: readonly string[]) {
  if (!uid.trim()) {
    throw new RangeError("A user ID is required for private query keys.");
  }
  return ["private", uid, ...segments] as const;
}

export async function clearPrivateAccountCache(
  queryClient: QueryClient,
  uid: string,
): Promise<void> {
  if (!uid.trim()) {
    throw new RangeError("A user ID is required to clear private queries.");
  }
  const queryKey = ["private", uid] as const;
  await queryClient.cancelQueries({ queryKey });
  queryClient.removeQueries({ queryKey });
}
