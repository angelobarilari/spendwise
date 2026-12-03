export const privateQueryKeys = {
  all: ["private"] as const,
  user: (uid: string) => ["private", uid] as const,
  wallet: (uid: string) => ["private", uid, "wallet"] as const,
  reserve: (uid: string) => ["private", uid, "reserve"] as const,
  overview: (uid: string, targetDate?: string) =>
    ["private", uid, "overview", targetDate ?? "automatic"] as const,
  transactions: (uid: string, status?: string) =>
    ["private", uid, "transactions", status ?? "all"] as const,
  recurrences: (uid: string) => ["private", uid, "recurrences"] as const,
  occurrences: (uid: string, recurrenceId: string, from: string, to: string) =>
    ["private", uid, "occurrences", recurrenceId, from, to] as const,
};
