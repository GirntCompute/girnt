import { beforeEach, describe, expect, it } from "vitest";
import { createStarterStrategy, type StrategyDefinition } from "@girnt/strategy-schema";
import { executeBacktestSlice } from "@girnt/quant-engine";
import { createWorkerApp } from "../worker/app";
import { resetMemoryRepositoryForTests } from "../worker/services/repository";
import type { CommunityMarketplaceListingRecord } from "../worker/services/repository";
import {
  rankCupEntries,
  resolveCupStatus,
  scoreForwardWindow,
  selectCupEntries,
} from "../worker/services/strategy-cup";
import { STRATEGY_CUP, resolveCupPhase, type StrategyCupEntry } from "../src/lib/cup";
import type { WorkerEnv } from "../worker/types";

const app = createWorkerApp();
const TEST_ENV: WorkerEnv = {
  SESSION_SIGNING_SECRET: "test_secret_strategy_cup_key",
  ROBINHOOD_CHAIN_ID: "4663",
  TOKEN_CA: "0x5da02dc452ec690b6f96e14acc84f754c25fd97f",
};

const START_SEC = Date.parse(STRATEGY_CUP.startAt) / 1000;

function hourlyCandles(fromSec: number, count: number) {
  const out = [];
  let p = 100;
  for (let i = 0; i < count; i++) {
    const ret = Math.sin(i / 5) * 0.012 + 0.0008;
    const open = p;
    const close = Math.max(5, open * (1 + ret));
    const unixSeconds = fromSec + i * 3_600;
    out.push({
      timestamp: new Date(unixSeconds * 1000).toISOString(),
      unixSeconds,
      open,
      high: Math.max(open, close) * 1.004,
      low: Math.min(open, close) * 0.996,
      close,
      volume: 100_000,
    });
    p = close;
  }
  return out;
}

function hourlyStrategy(): StrategyDefinition {
  return { ...createStarterStrategy("BTC/USD"), timeframe: "1h" };
}

function listing(
  overrides: Partial<CommunityMarketplaceListingRecord> & { publishedAt: string }
): CommunityMarketplaceListingRecord {
  const definition = overrides.definition ?? hourlyStrategy();
  return {
    slug: `s-${Math.random().toString(36).slice(2, 8)}`,
    userId: "u1",
    authorAddress: "0x00000000000000000000000000000000000000aa",
    authorName: "0x0000...00aa",
    authorTier: "Researcher",
    regime: "momentum",
    assetClass: "crypto",
    primarySymbol: "BTC/USD",
    compatibleSymbols: ["BTC/USD"],
    tags: [],
    definitionHash: "f".repeat(64),
    verifiedMetrics: {
      symbol: "BTC/USD",
      timeframe: definition.timeframe,
      barCount: 250,
      datasetHash: "0".repeat(64),
      totalReturnPct: 5,
      annualizedReturnPct: null,
      outOfSampleReturnPct: null,
      sharpeRatio: 1,
      sortinoRatio: null,
      maxDrawdownPct: 4,
      winRatePct: null,
      profitFactor: null,
      tradeCount: 6,
      sparkline: [10_000, 10_500],
      evaluatedAt: overrides.publishedAt,
    },
    ...overrides,
    definition,
  };
}

function entry(
  status: StrategyCupEntry["status"],
  returnPct: number,
  publishedAt = "2026-12-19T00:00:00Z"
): StrategyCupEntry {
  return {
    rank: null,
    slug: `${status}-${returnPct}`,
    name: "x",
    authorName: "x",
    authorAddress: "0xaa",
    authorTier: "Researcher",
    symbol: "BTC/USD",
    timeframe: "1h",
    definitionHash: "f".repeat(64),
    publishedAt,
    status,
    forward: {
      returnPct,
      maxDrawdownPct: 2,
      entries: 4,
      closedTrades: 3,
      winRatePct: 50,
      benchmarkReturnPct: 1,
      bars: 50,
      inPosition: false,
      lastBarAt: "2026-12-22T00:00:00Z",
      sparkline: [10_000],
    },
    reference: { totalReturnPct: 1, sharpeRatio: 1, maxDrawdownPct: 1, tradeCount: 3 },
    holder: { balanceGrnt: 300_000, eligible: true },
  };
}

describe("Girnt Strategy Cup #1", () => {
  beforeEach(() => {
    resetMemoryRepositoryForTests();
  });

  it("resolves contest phases from the configured UTC window", () => {
    expect(resolveCupPhase(Date.parse("2026-12-27T23:59:59Z"))).toBe("entries_open");
    expect(resolveCupPhase(Date.parse("2026-12-28T00:00:00Z"))).toBe("live");
    expect(resolveCupPhase(Date.parse("2027-01-04T00:00:00Z"))).toBe("final");
  });

  it("selects only 1h/4h listings published before the deadline, max 3 per wallet", () => {
    const daily = { ...hourlyStrategy(), timeframe: "1d" as const };
    const picked = selectCupEntries([
      listing({ slug: "a1", publishedAt: "2026-12-18T10:00:00Z" }),
      listing({ slug: "a2", publishedAt: "2026-12-18T11:00:00Z" }),
      listing({ slug: "a3", publishedAt: "2026-12-18T12:00:00Z" }),
      listing({ slug: "a4", publishedAt: "2026-12-18T13:00:00Z" }),
      listing({ slug: "late", publishedAt: "2026-12-28T00:00:01Z", authorAddress: "0xbb" }),
      listing({ slug: "daily", publishedAt: "2026-12-18T09:00:00Z", authorAddress: "0xcc", definition: daily }),
      listing({ slug: "b1", publishedAt: "2026-12-19T09:00:00Z", authorAddress: "0xdd" }),
    ]);
    expect(picked.map((p) => p.slug)).toEqual(["a1", "a2", "a3", "b1"]);
  });

  it("never fills entries before the start, so warmup history cannot be traded", () => {
    const candles = hourlyCandles(START_SEC - 300 * 3_600, 400);
    const run = executeBacktestSlice({
      strategy: hourlyStrategy(),
      candles,
      assetType: "crypto",
      symbol: "BTC/USD",
      tradeFromUnixSeconds: START_SEC,
    });
    const buys = run.signals.filter((s) => s.side === "buy");
    expect(buys.length).toBeGreaterThan(0);
    for (const b of buys) expect(b.unixSeconds).toBeGreaterThanOrEqual(START_SEC);
    const preStart = run.equityCurve.filter((p) => p.unixSeconds < START_SEC);
    for (const p of preStart) expect(p.equity).toBe(10_000);
  });

  it("scores only closed bars inside the contest window on normalized capital and costs", () => {
    const candles = hourlyCandles(START_SEC - 300 * 3_600, 400);
    const base = hourlyStrategy();
    const generous = {
      ...base,
      riskAssumptions: { ...base.riskAssumptions, initialCapital: 5_000_000, feeBps: 0, slippageBps: 0 },
    };
    const stats = scoreForwardWindow({
      definition: generous,
      candles,
      assetType: "crypto",
      symbol: "BTC/USD",
      nowMs: (START_SEC + 50 * 3_600 + 30 * 60) * 1000,
    });
    expect(stats).not.toBeNull();
    expect(stats!.bars).toBe(50);
    expect(stats!.sparkline[0]).toBe(STRATEGY_CUP.startingCapital);
    expect(Math.abs(stats!.returnPct)).toBeLessThan(100);

    const beforeStart = scoreForwardWindow({
      definition: hourlyStrategy(),
      candles,
      assetType: "crypto",
      symbol: "BTC/USD",
      nowMs: (START_SEC - 60) * 1000,
    });
    expect(beforeStart).toBeNull();
  });

  it("disqualifies drawdowns above 20% and requires 3 entries on 1h, 2 on 4h", () => {
    const base = entry("qualified", 5).forward!;
    expect(resolveCupStatus("live", { ...base, maxDrawdownPct: 20.5 }, true)).toBe("disqualified");
    expect(resolveCupStatus("live", { ...base, entries: 2 }, true, "1h")).toBe("needs_entries");
    expect(resolveCupStatus("live", { ...base, entries: 2 }, true, "4h")).toBe("qualified");
    expect(resolveCupStatus("live", { ...base, entries: 1 }, true, "4h")).toBe("needs_entries");
    expect(resolveCupStatus("live", base, true)).toBe("qualified");
    expect(resolveCupStatus("live", null, false)).toBe("data_unavailable");
    expect(resolveCupStatus("entries_open", null, true)).toBe("pending_start");
  });

  it("ranks qualified entries by forward return and leaves others unranked", () => {
    const ranked = rankCupEntries([
      entry("needs_entries", 40),
      entry("qualified", 3),
      entry("disqualified", 90),
      entry("qualified", 12),
    ]);
    expect(ranked.map((e) => [e.status, e.rank])).toEqual([
      ["qualified", 1],
      ["qualified", 2],
      ["needs_entries", null],
      ["disqualified", null],
    ]);
    expect(ranked[0]!.forward!.returnPct).toBe(12);
  });

  it("breaks return ties by the lower drawdown", () => {
    const risky = entry("qualified", 8, "2026-12-19T00:00:00Z");
    const calm = entry("qualified", 8, "2026-12-20T00:00:00Z");
    risky.slug = "risky";
    risky.forward = { ...risky.forward!, maxDrawdownPct: 14 };
    calm.slug = "calm";
    calm.forward = { ...calm.forward!, maxDrawdownPct: 3 };
    expect(rankCupEntries([risky, calm]).map((e) => [e.slug, e.rank])).toEqual([
      ["calm", 1],
      ["risky", 2],
    ]);
  });

  it("serves the public leaderboard endpoint", async () => {
    const res = await app.request("http://localhost/api/v1/marketplace/cup", { method: "GET" }, TEST_ENV);
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      ok: boolean;
      data: { cup: { id: string; phase: string }; entries: unknown[] };
    };
    expect(json.ok).toBe(true);
    expect(json.data.cup.id).toBe("cup-1");
    expect(Array.isArray(json.data.entries)).toBe(true);
  });
});
