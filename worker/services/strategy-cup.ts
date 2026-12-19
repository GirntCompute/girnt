import type { StrategyDefinition, Timeframe } from "@girnt/strategy-schema";
import { executeBacktestSlice, type NormalizedCandle } from "@girnt/quant-engine";
import {
  STRATEGY_CUP,
  cupMinEntries,
  resolveCupPhase,
  type StrategyCupEntry,
  type StrategyCupEntryStatus,
  type StrategyCupForwardStats,
  type StrategyCupLeaderboard,
  type StrategyCupPhase,
} from "../../src/lib/cup";
import { UnifiedMarketDataProvider } from "../providers/market-data";
import { readOnchainGrntBalance } from "./holder-tiers";
import type { CommunityMarketplaceListingRecord, Repository } from "./repository";
import type { WorkerEnv } from "../types";

const SNAPSHOT_KEY = `strategy_cup:${STRATEGY_CUP.id}:snapshot`;
const WARMUP_BARS = 400;
const TIMEFRAME_SECONDS: Record<string, number> = { "1h": 3_600, "4h": 14_400 };

const SNAPSHOT_TTL_MS: Record<StrategyCupPhase, number> = {
  entries_open: 60_000,
  live: 10 * 60_000,
  final: 10 * 60_000,
};
/** Providers can publish the last bars late, so the final board freezes only after this grace period. */
const FINAL_FREEZE_GRACE_MS = 2 * 3_600_000;

/** First N listings per wallet, published before the deadline on an allowed timeframe. */
export function selectCupEntries(
  listings: CommunityMarketplaceListingRecord[]
): CommunityMarketplaceListingRecord[] {
  const closeMs = Date.parse(STRATEGY_CUP.entriesCloseAt);
  const allowed = new Set<string>(STRATEGY_CUP.timeframes);
  const eligible = listings
    .filter((l) => Date.parse(l.publishedAt) < closeMs)
    .filter((l) => allowed.has(l.definition.timeframe))
    .sort((a, b) => Date.parse(a.publishedAt) - Date.parse(b.publishedAt));

  const perWallet = new Map<string, number>();
  const picked: CommunityMarketplaceListingRecord[] = [];
  for (const l of eligible) {
    const addr = l.authorAddress.toLowerCase();
    const n = perWallet.get(addr) ?? 0;
    if (n >= STRATEGY_CUP.maxEntriesPerWallet) continue;
    perWallet.set(addr, n + 1);
    picked.push(l);
  }
  return picked;
}

/** Everyone trades the same capital and costs, whatever the author declared. */
export function normalizeCupDefinition(def: StrategyDefinition): StrategyDefinition {
  return {
    ...def,
    riskAssumptions: {
      ...def.riskAssumptions,
      initialCapital: STRATEGY_CUP.startingCapital,
      feeBps: STRATEGY_CUP.feeBps,
      slippageBps: STRATEGY_CUP.slippageBps,
    },
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function downsample(values: number[], points = 48): number[] {
  if (values.length <= points) return values.map(round2);
  const out: number[] = [];
  for (let i = 0; i < points; i++) {
    const idx = Math.floor((i * (values.length - 1)) / (points - 1));
    out.push(round2(values[idx]!));
  }
  return out;
}

/**
 * Forward paper run: indicators warm up on history before the start, entries
 * only fill on bars opening inside [startAt, endAt), and only closed bars count.
 */
export function scoreForwardWindow(params: {
  definition: StrategyDefinition;
  candles: NormalizedCandle[];
  assetType: "crypto" | "equity" | "etf" | "stock_token";
  symbol: string;
  nowMs: number;
}): StrategyCupForwardStats | null {
  const startSec = Date.parse(STRATEGY_CUP.startAt) / 1000;
  const endSec = Date.parse(STRATEGY_CUP.endAt) / 1000;
  const step = TIMEFRAME_SECONDS[params.definition.timeframe] ?? 3_600;
  const nowSec = Math.floor(params.nowMs / 1000);

  const closed = params.candles.filter(
    (c) => c.unixSeconds + step <= nowSec && c.unixSeconds < endSec
  );
  const firstIdx = closed.findIndex((c) => c.unixSeconds >= startSec);
  if (firstIdx < 0) return null;

  const window = closed.slice(Math.max(0, firstIdx - WARMUP_BARS));
  const startIdx = window.findIndex((c) => c.unixSeconds >= startSec);
  const run = executeBacktestSlice({
    strategy: normalizeCupDefinition(params.definition),
    candles: window,
    assetType: params.assetType,
    symbol: params.symbol,
    tradeFromUnixSeconds: startSec,
  });

  const capital: number = STRATEGY_CUP.startingCapital;
  const forwardEquity = run.equityCurve.slice(startIdx).map((p) => p.equity);
  let peak = capital;
  let maxDd = 0;
  for (const eq of forwardEquity) {
    if (eq > peak) peak = eq;
    const dd = peak > 0 ? ((peak - eq) / peak) * 100 : 0;
    if (dd > maxDd) maxDd = dd;
  }

  const finalEquity = forwardEquity[forwardEquity.length - 1] ?? capital;
  const entries = run.signals.filter(
    (s) => s.side === "buy" && s.unixSeconds >= startSec
  ).length;
  const wins = run.trades.filter((t) => t.netPnl > 0).length;
  const firstBar = window[startIdx]!;
  const lastBar = window[window.length - 1]!;
  const lastEquityPoint = run.equityCurve[run.equityCurve.length - 1];

  return {
    returnPct: round2(((finalEquity - capital) / capital) * 100),
    maxDrawdownPct: round2(maxDd),
    entries,
    closedTrades: run.trades.length,
    winRatePct: run.trades.length > 0 ? round2((wins / run.trades.length) * 100) : null,
    benchmarkReturnPct:
      firstBar.open > 0 ? round2(((lastBar.close - firstBar.open) / firstBar.open) * 100) : null,
    bars: window.length - startIdx,
    inPosition: (lastEquityPoint?.positionValue ?? 0) > 0,
    lastBarAt: lastBar.timestamp,
    sparkline: downsample([capital, ...forwardEquity]),
  };
}

export function resolveCupStatus(
  phase: StrategyCupPhase,
  forward: StrategyCupForwardStats | null,
  dataOk: boolean,
  timeframe: string = "1h"
): StrategyCupEntryStatus {
  if (phase === "entries_open") return "pending_start";
  if (!dataOk) return "data_unavailable";
  if (!forward) return "awaiting_bars";
  if (forward.maxDrawdownPct > STRATEGY_CUP.maxDrawdownPct) return "disqualified";
  if (forward.entries < cupMinEntries(timeframe)) return "needs_entries";
  return "qualified";
}

const STATUS_ORDER: Record<StrategyCupEntryStatus, number> = {
  qualified: 0,
  needs_entries: 1,
  pending_start: 2,
  awaiting_bars: 3,
  disqualified: 4,
  data_unavailable: 5,
};

export function rankCupEntries(entries: StrategyCupEntry[]): StrategyCupEntry[] {
  const sorted = [...entries].sort((a, b) => {
    const s = STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
    if (s !== 0) return s;
    const ra = a.forward?.returnPct ?? a.reference.totalReturnPct;
    const rb = b.forward?.returnPct ?? b.reference.totalReturnPct;
    if (rb !== ra) return rb - ra;
    const da = a.forward?.maxDrawdownPct ?? a.reference.maxDrawdownPct;
    const db = b.forward?.maxDrawdownPct ?? b.reference.maxDrawdownPct;
    if (da !== db) return da - db;
    return Date.parse(a.publishedAt) - Date.parse(b.publishedAt);
  });
  let rank = 0;
  return sorted.map((e) => (e.status === "qualified" ? { ...e, rank: ++rank } : { ...e, rank: null }));
}

async function loadRealCandles(
  market: UnifiedMarketDataProvider,
  symbol: string,
  timeframe: Timeframe
): Promise<{ candles: NormalizedCandle[]; assetType: "crypto" | "equity" | "etf" | "stock_token" } | null> {
  const isCrypto = symbol.includes("/");
  try {
    const res = await market.getHistoricalCandles({
      symbol: isCrypto ? symbol : `rhj:${symbol}`,
      timeframe,
      limit: timeframe === "1h" ? 720 : 400,
    });
    if (res.candles.length < 20) return null;
    return { candles: res.candles, assetType: res.meta.assetType };
  } catch {
    return null;
  }
}

export async function computeCupLeaderboard(params: {
  env: WorkerEnv;
  repo: Repository;
  nowMs?: number;
}): Promise<StrategyCupLeaderboard> {
  const nowMs = params.nowMs ?? Date.now();
  const phase = resolveCupPhase(nowMs);
  const listings = selectCupEntries(await params.repo.listCommunityMarketplaceListings());
  const market = new UnifiedMarketDataProvider(params.env);

  const datasets = new Map<string, Awaited<ReturnType<typeof loadRealCandles>>>();
  if (phase !== "entries_open") {
    const keys = Array.from(
      new Set(listings.map((l) => `${l.primarySymbol}|${l.definition.timeframe}`))
    );
    await Promise.all(
      keys.map(async (k) => {
        const [sym, tf] = k.split("|") as [string, Timeframe];
        datasets.set(k, await loadRealCandles(market, sym, tf));
      })
    );
  }

  const wallets = Array.from(new Set(listings.map((l) => l.authorAddress.toLowerCase())));
  const balances = new Map<string, number | null>();
  await Promise.all(
    wallets.map(async (w) => {
      try {
        const { balanceGrnt } = await readOnchainGrntBalance({ walletAddress: w, env: params.env });
        balances.set(w, balanceGrnt);
      } catch {
        balances.set(w, null);
      }
    })
  );

  const entries: StrategyCupEntry[] = listings.map((l) => {
    const ds = datasets.get(`${l.primarySymbol}|${l.definition.timeframe}`) ?? null;
    const forward =
      phase !== "entries_open" && ds
        ? scoreForwardWindow({
            definition: l.definition,
            candles: ds.candles,
            assetType: ds.assetType,
            symbol: l.primarySymbol,
            nowMs,
          })
        : null;
    const balance = balances.get(l.authorAddress.toLowerCase()) ?? null;
    return {
      rank: null,
      slug: l.slug,
      name: l.definition.name,
      authorName: l.authorName,
      authorAddress: l.authorAddress,
      authorTier: l.authorTier,
      symbol: l.primarySymbol,
      timeframe: l.definition.timeframe,
      definitionHash: l.definitionHash,
      publishedAt: l.publishedAt,
      status: resolveCupStatus(
        phase,
        forward,
        phase === "entries_open" || ds !== null,
        l.definition.timeframe
      ),
      forward,
      reference: {
        totalReturnPct: l.verifiedMetrics.totalReturnPct,
        sharpeRatio: l.verifiedMetrics.sharpeRatio,
        maxDrawdownPct: l.verifiedMetrics.maxDrawdownPct,
        tradeCount: l.verifiedMetrics.tradeCount,
      },
      holder: {
        balanceGrnt: balance,
        eligible: balance === null ? null : balance >= STRATEGY_CUP.minHoldGrnt,
      },
    };
  });

  const ranked = rankCupEntries(entries);
  return {
    cup: { ...STRATEGY_CUP, phase },
    computedAt: new Date(nowMs).toISOString(),
    stats: {
      entries: ranked.length,
      wallets: wallets.length,
      qualified: ranked.filter((e) => e.status === "qualified").length,
    },
    entries: ranked,
  };
}

export async function getCupLeaderboard(params: {
  env: WorkerEnv;
  repo: Repository;
  forceRefresh?: boolean;
}): Promise<StrategyCupLeaderboard> {
  const nowMs = Date.now();
  const phase = resolveCupPhase(nowMs);
  if (!params.forceRefresh) {
    const cached = await params.repo.getStateEntry<StrategyCupLeaderboard>(SNAPSHOT_KEY);
    if (cached && cached.cup.phase === phase) {
      const computedMs = Date.parse(cached.computedAt);
      const frozen =
        phase === "final" &&
        computedMs >= Date.parse(STRATEGY_CUP.endAt) + FINAL_FREEZE_GRACE_MS;
      if (frozen || nowMs - computedMs < SNAPSHOT_TTL_MS[phase]) {
        return { ...cached, cup: { ...STRATEGY_CUP, phase } };
      }
    }
  }
  const fresh = await computeCupLeaderboard({ env: params.env, repo: params.repo, nowMs });
  await params.repo.putStateEntry(SNAPSHOT_KEY, fresh).catch(() => undefined);
  return fresh;
}
