import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { clearPrivateAccountCache, privateQueryKey } from "./account-cache";

describe("private account cache", () => {
  it("clears only the previous account's private cache", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(privateQueryKey("alice", "wallet"), { balance: 100 });
    client.setQueryData(privateQueryKey("bob", "wallet"), { balance: 200 });

    await clearPrivateAccountCache(client, "alice");

    expect(client.getQueryData(privateQueryKey("alice", "wallet"))).toBeUndefined();
    expect(client.getQueryData(privateQueryKey("bob", "wallet"))).toEqual({ balance: 200 });
  });

  it("prevents a late request from repopulating the prior account cache", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    let resolveResponse: ((value: string) => void) | undefined;
    const key = privateQueryKey("alice", "transactions");
    const query = client.fetchQuery({
      queryKey: key,
      queryFn: () =>
        new Promise<string>((resolve) => {
          resolveResponse = resolve;
        }),
    });
    await Promise.resolve();

    await clearPrivateAccountCache(client, "alice");
    resolveResponse?.("alice-only-data");
    await query.catch(() => undefined);

    expect(client.getQueryData(key)).toBeUndefined();
  });
});
