export const TRADING_IDEA_CONTEST = {
  name: "Girnt Trading Idea Contest",
  prizePoolUsd: 250,
  prizes: [100, 60, 40, 25, 25],
  prizeWallet: "0xd63e8874B8D37e7059c8a30d0cE8b1C1b851f5d0",
  minHoldGrnt: 250_000,
  startingCapital: 10_000,
  timeframes: ["15m", "1h"] as const,
  entriesCloseAt: "2026-12-22T12:00:00Z",
  testStartAt: "2026-12-22T12:00:00Z",
  testEndAt: "2026-12-23T12:00:00Z",
  entryAccount: "https://x.com/GirntAI",
} as const;

export const PRIZE_WALLET_EXPLORER_URL = `https://robinhoodchain.blockscout.com/address/${TRADING_IDEA_CONTEST.prizeWallet}`;

export type ContestPhase = "entries_open" | "testing" | "results";

export function resolveContestPhase(nowMs: number = Date.now()): ContestPhase {
  if (nowMs < Date.parse(TRADING_IDEA_CONTEST.entriesCloseAt)) return "entries_open";
  if (nowMs < Date.parse(TRADING_IDEA_CONTEST.testEndAt)) return "testing";
  return "results";
}
