import { beforeEach, describe, expect, it, vi } from "vitest";
import { privateKeyToAccount } from "viem/accounts";
import {
  StrategyDefinitionSchema,
  VERIFIED_MARKETPLACE_TEMPLATES,
  computeStrategyDefinitionHash,
  createStarterStrategy,
} from "@girnt/strategy-schema";
import { createWorkerApp } from "../worker/app";
import { resetMemoryRepositoryForTests } from "../worker/services/repository";
import { clearHolderBalanceCacheForTests } from "../worker/services/holder-tiers";
import type { WorkerEnv } from "../worker/types";

const app = createWorkerApp();

const TEST_ENV: WorkerEnv = {
  SESSION_SIGNING_SECRET: "test_secret_marketplace_v1_1_key",
  ROBINHOOD_CHAIN_ID: "4663",
  ROBINHOOD_MAINNET_RPC_URL: "http://mock-rpc.local",
  TOKEN_CA: "0x5da02dc452ec690b6f96e14acc84f754c25fd97f",
};

function makeCandles(count = 120) {
  const out = [];
  let p = 120;
  const start = 1735689600;
  for (let i = 0; i < count; i++) {
    const ret = Math.sin(i / 7) * 0.018 + 0.002;
    const open = p;
    const close = Math.max(5, open * (1 + ret));
    out.push({
      timestamp: new Date((start + i * 86_400) * 1000).toISOString(),
      unixSeconds: start + i * 86_400,
      open,
      high: Math.max(open, close) * 1.01,
      low: Math.min(open, close) * 0.99,
      close,
      volume: 250_000,
    });
    p = close;
  }
  return out;
}

async function signInTestWallet(privateKey: `0x${string}`): Promise<string> {
  const account = privateKeyToAccount(privateKey);
  const nonceRes = await app.request(
    "http://localhost/api/v1/auth/nonce",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ address: account.address, chainId: 4663 }),
    },
    TEST_ENV
  );
  const nonceJson = (await nonceRes.json()) as { data: { message: string; nonce: string } };
  const signature = await account.signMessage({ message: nonceJson.data.message });
  const verifyRes = await app.request(
    "http://localhost/api/v1/auth/verify",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        address: account.address,
        nonce: nonceJson.data.nonce,
        message: nonceJson.data.message,
        signature,
        chainId: 4663,
      }),
    },
    TEST_ENV
  );
  const verifyJson = (await verifyRes.json()) as { data: { token: string } };
  return verifyJson.data.token;
}

describe("Strategy Marketplace (v1.1.0)", () => {
  beforeEach(() => {
    resetMemoryRepositoryForTests();
    clearHolderBalanceCacheForTests();
    vi.restoreAllMocks();
  });

  it("validates all 10 curated marketplace templates with unique SHA-256 hashes", async () => {
    expect(VERIFIED_MARKETPLACE_TEMPLATES.length).toBe(10);
    const hashes = new Set<string>();
    for (const tpl of VERIFIED_MARKETPLACE_TEMPLATES) {
      const parsed = StrategyDefinitionSchema.parse(tpl.definition);
      const hash = await computeStrategyDefinitionHash(parsed);
      expect(hash).toMatch(/^[a-f0-9]{64}$/);
      hashes.add(hash);
    }
    expect(hashes.size).toBe(10);
  });

  it("lists verified marketplace strategies and filters by stock_token assetClass and NVDA symbol", async () => {
    const res = await app.request(
      "http://localhost/api/v1/marketplace/strategies?assetClass=stock_token&symbol=NVDA",
      { method: "GET" },
      TEST_ENV
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      ok: boolean;
      data: {
        strategies: Array<{
          slug: string;
          assetClass: string;
          compatibleSymbols: string[];
          verifiedMetrics: { totalReturnPct: number; sparkline: number[] };
        }>;
      };
    };
    expect(json.ok).toBe(true);
    expect(json.data.strategies.length).toBeGreaterThanOrEqual(3);
    for (const item of json.data.strategies) {
      expect(item.assetClass).toBe("stock_token");
      expect(item.compatibleSymbols).toContain("NVDA");
      expect(item.verifiedMetrics.sparkline.length).toBeGreaterThan(5);
    }
  });

  it("executes instant causal backtests on custom Robinhood Stock Token symbols", async () => {
    const res = await app.request(
      "http://localhost/api/v1/marketplace/strategies/nvda-stock-token-volatility-breakout/backtest",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          symbol: "HOOD",
          timeframe: "1d",
          candles: makeCandles(140),
        }),
      },
      TEST_ENV
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      ok: boolean;
      data: {
        symbol: string;
        backtest: {
          executionModel: string;
          splits: Array<{ split: string }>;
          equityCurve: unknown[];
        };
      };
    };
    expect(json.ok).toBe(true);
    expect(json.data.symbol).toBe("HOOD");
    expect(json.data.backtest.executionModel).toBe("next_open_conservative_intrabar");
    expect(json.data.backtest.splits.some((s) => s.split === "test")).toBe(true);
    expect(json.data.backtest.equityCurve.length).toBe(140);
  });

  it("enforces 250,000 $GRNT Researcher tier when publishing community marketplace strategies", async () => {
    const origFetch = globalThis.fetch;
    /* First simulate 0 $GRNT Observer wallet */
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (url.includes("mock-rpc.local") || url.includes("publicnode") || url.includes("drpc")) {
        return new Response(
          JSON.stringify({ jsonrpc: "2.0", id: 1, result: "0x0" }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return origFetch(input as never, init);
    });

    const tokenObserver = await signInTestWallet(
      "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d"
    );
    const blockedRes = await app.request(
      "http://localhost/api/v1/marketplace/publish",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tokenObserver}`,
        },
        body: JSON.stringify({
          definition: createStarterStrategy("NVDA"),
          regime: "stock_token_alpha",
          assetClass: "stock_token",
          candles: makeCandles(120),
        }),
      },
      TEST_ENV
    );
    expect(blockedRes.status).toBe(403);
    const blockedJson = (await blockedRes.json()) as { error: { code: string } };
    expect(blockedJson.error.code).toBe("INSUFFICIENT_HOLDER_TIER");

    /* Now simulate 500,000 $GRNT Researcher wallet */
    clearHolderBalanceCacheForTests();
    const researcherHex = "0x" + (500_000n * 10n ** 18n).toString(16);
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (url.includes("mock-rpc.local") || url.includes("publicnode") || url.includes("drpc")) {
        return new Response(
          JSON.stringify({ jsonrpc: "2.0", id: 1, result: researcherHex }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return origFetch(input as never, init);
    });

    const okRes = await app.request(
      "http://localhost/api/v1/marketplace/publish",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tokenObserver}`,
        },
        body: JSON.stringify({
          definition: createStarterStrategy("NVDA"),
          regime: "stock_token_alpha",
          assetClass: "stock_token",
          compatibleSymbols: ["NVDA", "AMD"],
          candles: makeCandles(120),
        }),
      },
      TEST_ENV
    );
    expect(okRes.status).toBe(201);
    const okJson = (await okRes.json()) as {
      data: { listing: { slug: string; authorTier: string } };
    };
    expect(okJson.data.listing.authorTier).toBe("Researcher");
  });

  it("exposes 15 MCP tools including list_marketplace_strategies and run_marketplace_backtest", async () => {
    const listRes = await app.request(
      "http://localhost/api/v1/mcp",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
      },
      TEST_ENV
    );
    const listJson = (await listRes.json()) as {
      result: { tools: Array<{ name: string }> };
    };
    expect(listJson.result.tools.length).toBe(15);
    expect(listJson.result.tools.some((t) => t.name === "list_marketplace_strategies")).toBe(true);
    expect(listJson.result.tools.some((t) => t.name === "run_marketplace_backtest")).toBe(true);
    expect(listJson.result.tools.some((t) => t.name === "get_holder_tier")).toBe(true);
  });

  it("scans a verified Marketplace strategy untouched across multiple markets", async () => {
    const res = await app.request(
      "http://localhost/api/v1/marketplace/strategies/nvda-stock-token-volatility-breakout/scan",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          symbols: ["BTC/USD", "ETH/USD", "NVDA", "TSLA"],
          limit: 120,
        }),
      },
      TEST_ENV
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      ok: boolean;
      data: {
        slug: string;
        rows: Array<{ symbol: string; totalReturnPct: number }>;
        summary: { testedCount: number; verdict: string };
      };
    };
    expect(json.ok).toBe(true);
    expect(json.data.rows.length).toBe(4);
    expect(json.data.summary.testedCount).toBe(4);
    expect(["broad_edge", "selective", "single_chart", "insufficient_data"]).toContain(
      json.data.summary.verdict
    );
  });
});
