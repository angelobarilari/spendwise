import assert from "node:assert/strict";

Deno.env.set("SUPABASE_URL", "http://127.0.0.1:54321");
Deno.env.set("SUPABASE_ANON_KEY", "synthetic-public-key");
Deno.env.set("CORS_ALLOWED_ORIGINS", "");
const { handleApiRequest } = await import("./request-handler.ts");

type Provider = (url: URL, init?: RequestInit) => Response | Promise<Response>;
const accountId = "00000000-0000-4000-8000-000000000001";
const privateDetail = "Synthetic private dependency diagnostic";
const json = (value: unknown, status = 200) => Response.json(value, { status });

async function withProvider(provider: Provider, run: () => Promise<void>) {
  const original = globalThis.fetch;
  globalThis.fetch = (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    assert.equal(url.origin, "http://127.0.0.1:54321", "No external provider is permitted.");
    return Promise.resolve(provider(url, init));
  };
  try {
    await run();
  } finally {
    globalThis.fetch = original;
  }
}

function authenticatedProvider(url: URL): Response {
  if (url.pathname === "/auth/v1/user") {
    return json({ id: accountId, aud: "authenticated", role: "authenticated" });
  }
  if (url.pathname === "/rest/v1/rpc/consume_api_rate_limit") {
    return json([{ allowed: true, retry_after_seconds: 60 }]);
  }
  if (url.pathname === "/rest/v1/rpc/account_access_is_active") return json(true);
  throw new Error(`Unexpected synthetic provider request: ${url.pathname}`);
}

function request(path = "/wallet", init: RequestInit = {}): Request {
  return new Request(`http://localhost/functions/v1/api/api/v1${path}`, {
    ...init,
    headers: { authorization: "Bearer synthetic-access-token", ...init.headers },
  });
}

async function expectFault(response: Response, status: number, code: string) {
  assert.equal(response.status, status);
  const body = await response.json();
  assert.equal(body.code, code);
  assert.match(body.requestId, /^[0-9a-f-]{36}$/);
  assert.equal(response.headers.get("x-request-id"), body.requestId);
  assert.equal(JSON.stringify(body).includes(privateDetail), false);
  assert.equal("stack" in body, false);
  return body;
}

Deno.test("API distinguishes invalid credentials from an Auth outage", async () => {
  for (const status of [401, 503]) {
    await withProvider(
      () =>
        json(
          { msg: privateDetail, code: status === 401 ? "bad_jwt" : "unexpected_failure" },
          status,
        ),
      async () => {
        const response = await handleApiRequest(request());
        await expectFault(
          response,
          status,
          status === 401 ? "unauthenticated" : "service_unavailable",
        );
        assert.equal(response.headers.get("retry-after"), status === 503 ? "30" : null);
      },
    );
  }
});

Deno.test("API maps an unavailable Auth transport to a retryable 503", async () => {
  await withProvider(
    () => {
      throw new TypeError("Failed to fetch");
    },
    async () => {
      const response = await handleApiRequest(request());
      await expectFault(response, 503, "service_unavailable");
      assert.equal(response.headers.get("retry-after"), "30");
    },
  );
});

Deno.test("API maps wallet-read outages consistently for list and detail routes", async () => {
  for (const path of ["/wallet", "/transactions", "/transactions/synthetic-transaction"]) {
    for (const networkFailure of [false, true]) {
      await withProvider(
        (url) => {
          if (url.pathname === "/rest/v1/wallets") {
            if (networkFailure) throw new TypeError("Failed to fetch");
            return json({ code: "PGRST003", message: privateDetail }, 503);
          }
          return authenticatedProvider(url);
        },
        async () => {
          const response = await handleApiRequest(request(path));
          await expectFault(response, 503, "service_unavailable");
          assert.equal(response.headers.get("retry-after"), "30");
        },
      );
    }
  }
});

Deno.test(
  "API fails closed when the limiter or account-access dependency is unavailable",
  async () => {
    for (const failedRpc of ["consume_api_rate_limit", "account_access_is_active"]) {
      await withProvider(
        (url) =>
          url.pathname.endsWith(`/${failedRpc}`)
            ? json({ code: "08006", message: privateDetail }, 503)
            : authenticatedProvider(url),
        async () => {
          const response = await handleApiRequest(request());
          await expectFault(response, 503, "service_unavailable");
        },
      );
    }
  },
);

Deno.test(
  "gateway outages without PostgREST error codes remain retryable for reads and writes",
  async () => {
    for (const method of ["GET", "POST"]) {
      await withProvider(
        (url) => {
          if (url.pathname === "/rest/v1/wallets" || url.pathname.endsWith("/wallet_create")) {
            return new Response(privateDetail, { status: 503 });
          }
          return authenticatedProvider(url);
        },
        async () => {
          const body =
            method === "POST"
              ? JSON.stringify({
                  idempotencyKey: crypto.randomUUID(),
                  name: "Synthetic",
                  currency: "BRL",
                  openingBalanceMinor: 1000,
                  snapshotAtUtc: "2026-12-01T12:00:00.000Z",
                  timeZone: "UTC",
                })
              : undefined;
          const response = await handleApiRequest(request("/wallet", { method, body }));
          await expectFault(response, 503, "service_unavailable");
          assert.equal(response.headers.get("retry-after"), "30");
        },
      );
    }
  },
);

Deno.test("API rejects malformed limiter decisions instead of granting access", async () => {
  for (const decision of [null, [], [{ allowed: true, retry_after_seconds: 0 }]]) {
    await withProvider(
      (url) =>
        url.pathname.endsWith("/consume_api_rate_limit")
          ? json(decision)
          : authenticatedProvider(url),
      async () => {
        await expectFault(await handleApiRequest(request()), 503, "service_unavailable");
      },
    );
  }
});

Deno.test("API enforces separate read/write quotas with a visible retry delay", async () => {
  for (const [method, bucket] of [
    ["GET", "read"],
    ["POST", "write"],
  ] as const) {
    await withProvider(
      (url, init) => {
        if (url.pathname.endsWith("/consume_api_rate_limit")) {
          assert.deepEqual(JSON.parse(String(init?.body)), { p_bucket: bucket });
          return json([{ allowed: false, retry_after_seconds: 17 }]);
        }
        return authenticatedProvider(url);
      },
      async () => {
        const response = await handleApiRequest(request("/wallet", { method }));
        await expectFault(response, 429, "rate_limited");
        assert.equal(response.headers.get("retry-after"), "17");
      },
    );
  }
});

Deno.test("API rejects invalid UTF-8, empty bodies, and malformed JSON", async () => {
  await withProvider(authenticatedProvider, async () => {
    for (const body of [undefined, "{", new Uint8Array([0xff])]) {
      await expectFault(
        await handleApiRequest(request("/wallet", { method: "POST", body })),
        400,
        "invalid_json",
      );
    }
  });
});

Deno.test("API limits streamed bodies by bytes even without Content-Length", async () => {
  await withProvider(authenticatedProvider, async () => {
    const body = new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode("é".repeat(256 * 1024)));
        controller.enqueue(new Uint8Array([32]));
        controller.close();
      },
    });
    const response = await handleApiRequest(request("/wallet", { method: "POST", body }));
    await expectFault(response, 413, "request_too_large");
  });
});

Deno.test("API accepts the exact byte boundary for JSON parsing", async () => {
  await withProvider(authenticatedProvider, async () => {
    const body = `${" ".repeat(512 * 1024 - 2)}{}`;
    const response = await handleApiRequest(request("/wallet", { method: "POST", body }));
    const parsed = await expectFault(response, 400, "invalid_request");
    assert.ok(parsed.fieldErrors);
  });
});
