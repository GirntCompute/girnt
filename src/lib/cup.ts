export const STRATEGY_CUP = {
  id: "cup-1",
  name: "Girnt Strategy Cup #1",
  entriesCloseAt: "2026-12-28T00:00:00Z",
  startAt: "2026-12-28T00:00:00Z",
  endAt: "2027-01-04T00:00:00Z",
  timeframes: ["1h", "4h"] as const,
  maxEntriesPerWallet: 3,
  startingCapital: 10_000,
  feeBps: 10,
  slippageBps: 5,
  maxDrawdownPct: 20,
  minEntries: 3,
  minEntriesByTimeframe: { "1h": 3, "4h": 2 } as Record<string, number>,
  minHoldGrnt: 250_000,
  prizePool: null as string | null,
} as const;

/** 4h has roughly 8 equity bars in a week with a market holiday, so it gets a lower bar. */
export function cupMinEntries(timeframe: string): number {
  return STRATEGY_CUP.minEntriesByTimeframe[timeframe] ?? STRATEGY_CUP.minEntries;
}

export type StrategyCupPhase = "entries_open" | "live" | "final";

export function resolveCupPhase(nowMs: number = Date.now()): StrategyCupPhase {
  if (nowMs < Date.parse(STRATEGY_CUP.startAt)) return "entries_open";
  if (nowMs < Date.parse(STRATEGY_CUP.endAt)) return "live";
  return "final";
}

export type StrategyCupEntryStatus =
  | "pending_start"
  | "qualified"
  | "needs_entries"
  | "disqualified"
  | "awaiting_bars"
  | "data_unavailable";

export interface StrategyCupForwardStats {
  returnPct: number;
  maxDrawdownPct: number;
  entries: number;
  closedTrades: number;
  winRatePct: number | null;
  benchmarkReturnPct: number | null;
  bars: number;
  inPosition: boolean;
  lastBarAt: string;
  sparkline: number[];
}

export interface StrategyCupEntry {
  rank: number | null;
  slug: string;
  name: string;
  authorName: string;
  authorAddress: string;
  authorTier: string;
  symbol: string;
  timeframe: string;
  definitionHash: string;
  publishedAt: string;
  status: StrategyCupEntryStatus;
  forward: StrategyCupForwardStats | null;
  reference: {
    totalReturnPct: number;
    sharpeRatio: number | null;
    maxDrawdownPct: number;
    tradeCount: number;
  };
  holder: { balanceGrnt: number | null; eligible: boolean | null };
}

export interface StrategyCupLeaderboard {
  cup: typeof STRATEGY_CUP & { phase: StrategyCupPhase };
  computedAt: string;
  stats: { entries: number; wallets: number; qualified: number };
  entries: StrategyCupEntry[];
}
