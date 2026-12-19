import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { FlaskConical, Trophy, Upload } from "lucide-react";
import { PublicShell } from "@/components/layout/PublicShell";
import { Button, MetricTile, Panel, StatusBadge } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";
import { formatSignedPct } from "@/lib/format";
import {
  STRATEGY_CUP,
  cupMinEntries,
  type StrategyCupEntry,
  type StrategyCupEntryStatus,
  type StrategyCupLeaderboard,
} from "@/lib/cup";

const STATUS_META: Record<
  StrategyCupEntryStatus,
  { label: string; tone: "neutral" | "positive" | "negative" | "cobalt" | "warning" }
> = {
  pending_start: { label: "Entered", tone: "cobalt" },
  qualified: { label: "Ranked", tone: "positive" },
  needs_entries: { label: "Needs more trades", tone: "warning" },
  disqualified: { label: `Over ${STRATEGY_CUP.maxDrawdownPct}% drawdown`, tone: "negative" },
  awaiting_bars: { label: "Awaiting first bar", tone: "neutral" },
  data_unavailable: { label: "Data delayed", tone: "neutral" },
};

const RULES = [
  `Hold ${STRATEGY_CUP.minHoldGrnt.toLocaleString("en-US")}+ $GRNT and publish your strategy to the Marketplace before the deadline.`,
  `Timeframe must be 1h or 4h. Up to ${STRATEGY_CUP.maxEntriesPerWallet} strategies per wallet; the first ${STRATEGY_CUP.maxEntriesPerWallet} you publish count.`,
  "Strategies are frozen by their SHA-256 hash. Any edit creates a new strategy that is not entered.",
  `Every entry paper trades the same $${STRATEGY_CUP.startingCapital.toLocaleString("en-US")} with 0.10% fee and 0.05% slippage per fill, on real closed market bars.`,
  "Signals fill at the next bar open. Indicators warm up on history, but no position can open before the start.",
  `Ranking is by return over the week. To rank, 1h entries need ${cupMinEntries("1h")}+ trades and 4h entries need ${cupMinEntries("4h")}+. Entries above ${STRATEGY_CUP.maxDrawdownPct}% drawdown are disqualified.`,
  "Equal returns are separated by the lower max drawdown, then by the earlier publish time.",
  "One person, one participant. Entries spread across several wallets by the same person may be merged or disqualified.",
  "Girnt team members and contributors can enter for fun but are not eligible for the prize.",
  `The winning wallet must still hold ${STRATEGY_CUP.minHoldGrnt.toLocaleString("en-US")}+ $GRNT at payout.`,
];

function formatUtc(iso: string): string {
  return new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "UTC",
  });
}

function useCountdown(targetIso: string): string {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const diff = Math.max(0, Date.parse(targetIso) - now);
  const d = Math.floor(diff / 86_400_000);
  const h = Math.floor((diff % 86_400_000) / 3_600_000);
  const m = Math.floor((diff % 3_600_000) / 60_000);
  const s = Math.floor((diff % 60_000) / 1000);
  return `${d}d ${String(h).padStart(2, "0")}h ${String(m).padStart(2, "0")}m ${String(s).padStart(2, "0")}s`;
}

function MiniCurve({ values }: { values: number[] }) {
  if (values.length < 2) return <span className="text-[11px] text-[#8A94A8] font-mono">no bars yet</span>;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = Math.max(1e-6, max - min);
  const w = 120;
  const h = 32;
  const pts = values
    .map((v, i) => `${((i / (values.length - 1)) * w).toFixed(1)},${(h - 3 - ((v - min) / range) * (h - 6)).toFixed(1)}`)
    .join(" ");
  const up = values[values.length - 1]! >= values[0]!;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-[120px] h-8" aria-label="Forward equity curve">
      <polyline fill="none" stroke={up ? "#16A34A" : "#DC2626"} strokeWidth="1.6" points={pts} />
    </svg>
  );
}

function shortAddr(a: string): string {
  return a.length > 12 ? `${a.slice(0, 6)}...${a.slice(-4)}` : a;
}

function LeaderboardRow({ e, live }: { e: StrategyCupEntry; live: boolean }) {
  const meta = STATUS_META[e.status];
  const fwd = e.forward;
  return (
    <tr className="border-t border-[#EEF1F6] align-middle">
      <td className="py-3 pr-3 font-mono text-[13px] text-[#10172B] tabular-nums">
        {e.rank !== null ? `#${e.rank}` : "·"}
      </td>
      <td className="py-3 pr-3 min-w-[220px]">
        <div className="text-[13px] font-medium text-[#10172B]">{e.name}</div>
        <div className="mt-0.5 text-[11px] font-mono text-[#8A94A8]">
          {e.symbol} · {e.timeframe} · {e.definitionHash.slice(0, 10)}
        </div>
      </td>
      <td className="py-3 pr-3">
        <div className="text-[12px] text-[#10172B]">{e.authorName || shortAddr(e.authorAddress)}</div>
        <div className="mt-0.5 flex items-center gap-1.5">
          <span className="text-[11px] font-mono text-[#8A94A8]">{e.authorTier}</span>
          {e.holder.eligible === false && <StatusBadge label="Below 250K" tone="warning" />}
        </div>
      </td>
      <td className="py-3 pr-3 font-mono text-[13px] tabular-nums">
        {live && fwd ? (
          <span className={fwd.returnPct >= 0 ? "text-[#16A34A]" : "text-[#DC2626]"}>
            {formatSignedPct(fwd.returnPct)}
          </span>
        ) : (
          <span className="text-[#8A94A8]">·</span>
        )}
      </td>
      <td className="py-3 pr-3 font-mono text-[12px] text-[#657187] tabular-nums">
        {live && fwd ? `${fwd.maxDrawdownPct.toFixed(2)}%` : "·"}
      </td>
      <td className="py-3 pr-3 font-mono text-[12px] text-[#657187] tabular-nums">
        {live && fwd ? `${fwd.entries}${fwd.inPosition ? " · open" : ""}` : "·"}
      </td>
      <td className="py-3 pr-3 font-mono text-[12px] text-[#657187] tabular-nums">
        {live && fwd && fwd.benchmarkReturnPct !== null ? formatSignedPct(fwd.benchmarkReturnPct) : "·"}
      </td>
      <td className="py-3 pr-3">
        {live && fwd ? (
          <MiniCurve values={fwd.sparkline} />
        ) : (
          <span className="text-[11px] font-mono text-[#8A94A8]">
            backtest {formatSignedPct(e.reference.totalReturnPct)}
          </span>
        )}
      </td>
      <td className="py-3">
        <StatusBadge label={meta.label} tone={meta.tone} />
      </td>
    </tr>
  );
}

export function StrategyCupPage() {
  const navigate = useNavigate();
  const boardQuery = useQuery({
    queryKey: ["strategy-cup"],
    queryFn: () => apiFetch<StrategyCupLeaderboard>("/api/v1/marketplace/cup"),
    refetchInterval: 60_000,
  });

  const phase = boardQuery.data?.cup.phase ?? (Date.now() < Date.parse(STRATEGY_CUP.startAt) ? "entries_open" : "live");
  const countdownTarget = phase === "entries_open" ? STRATEGY_CUP.entriesCloseAt : STRATEGY_CUP.endAt;
  const countdown = useCountdown(countdownTarget);
  const live = phase !== "entries_open";
  const entries = boardQuery.data?.entries ?? [];
  const prize = boardQuery.data?.cup.prizePool ?? STRATEGY_CUP.prizePool;

  return (
    <PublicShell>
      <div className="max-w-[1380px] mx-auto px-5 sm:px-8 py-10 space-y-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 text-[11px] font-mono text-[#2449F5] bg-[#2449F5]/[0.07] border border-[#2449F5]/20 px-2.5 py-1 rounded-[3px]">
              <Trophy className="w-3.5 h-3.5" />
              <span>Strategy Cup #1 · Live paper trading week</span>
            </div>
            <h1 className="mt-4 text-[clamp(34px,4.2vw,56px)] font-light leading-[1.03] tracking-[-0.04em] text-[#10172B]">
              Girnt Strategy Cup #1
            </h1>
            <p className="mt-3 text-sm sm:text-[15px] text-[#657187] leading-relaxed">
              Publish your strategy, then let it trade for one week on market data that does not exist yet. No curve fitting, no edits, same capital and costs for everyone. The best return wins the prize pool.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Button variant="secondary" onClick={() => navigate("/app/lab")}>
              <FlaskConical className="w-3.5 h-3.5 mr-1.5" />
              Build in Strategy Lab
            </Button>
            {phase === "entries_open" && (
              <Button onClick={() => navigate("/marketplace?publish=1")}>
                <Upload className="w-3.5 h-3.5 mr-1.5" />
                Publish & Enter
              </Button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <MetricTile
            label={phase === "entries_open" ? "Entries close in" : phase === "live" ? "Trading ends in" : "Status"}
            value={phase === "final" ? "Final" : countdown}
            subValue={phase === "final" ? `Closed ${formatUtc(STRATEGY_CUP.endAt)} UTC` : "UTC clock"}
            tone="cobalt"
          />
          <MetricTile
            label="Entries"
            value={String(boardQuery.data?.stats.entries ?? 0)}
            subValue={`${boardQuery.data?.stats.wallets ?? 0} wallets`}
          />
          <MetricTile
            label="Ranked"
            value={String(boardQuery.data?.stats.qualified ?? 0)}
            subValue={`Min trades met · under ${STRATEGY_CUP.maxDrawdownPct}% drawdown`}
          />
          <MetricTile
            label="Prize Pool"
            value={prize ?? "Revealed within 24h"}
            subValue="Paid to the #1 wallet"
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <Panel title="Timeline" subtitle="All times UTC">
            <ol className="space-y-3 text-[13px]">
              {[
                { k: "Entries open", v: "Now", on: phase === "entries_open" },
                { k: "Entries close", v: "Sun Dec 27, 23:59", on: false },
                { k: "Live trading week", v: `${formatUtc(STRATEGY_CUP.startAt)} to Jan 3, 23:59`, on: phase === "live" },
                { k: "Final results", v: formatUtc(STRATEGY_CUP.endAt), on: phase === "final" },
              ].map((s) => (
                <li key={s.k} className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2 text-[#10172B]">
                    <span className={`w-2 h-2 rounded-full ${s.on ? "bg-[#2449F5]" : "bg-[#D8DEEB]"}`} />
                    {s.k}
                  </span>
                  <span className="font-mono text-[12px] text-[#657187]">{s.v}</span>
                </li>
              ))}
            </ol>
            <p className="mt-4 text-[11px] text-[#8A94A8] leading-relaxed">
              US markets are closed Jan 1, so Stock Token strategies see about 4 trading days. That is why 4h entries need fewer trades. Crypto trades 24/7.
            </p>
          </Panel>

          <Panel title="Rules" subtitle="Scored automatically, no manual judging" className="lg:col-span-2">
            <ol className="space-y-2 text-[13px] text-[#10172B] list-decimal pl-5">
              {RULES.map((r) => (
                <li key={r} className="leading-relaxed">
                  {r}
                </li>
              ))}
            </ol>
          </Panel>
        </div>

        <Panel
          title="Leaderboard"
          subtitle={
            live
              ? `Forward paper results on closed bars · updated ${boardQuery.data ? formatUtc(boardQuery.data.computedAt) : "..."} UTC`
              : "Entered strategies · forward scoring starts Dec 28, 00:00 UTC"
          }
        >
          {boardQuery.isLoading ? (
            <div className="text-[13px] text-[#8A94A8]">Loading leaderboard...</div>
          ) : entries.length === 0 ? (
            <div className="py-8 text-center">
              <div className="text-[14px] text-[#10172B]">No entries yet. Be the first.</div>
              <div className="mt-1 text-[12px] text-[#8A94A8]">
                Build a 1h or 4h strategy in Strategy Lab, then publish it from the Marketplace.
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="text-[11px] font-mono text-[#8A94A8]">
                    <th className="pb-2 pr-3 font-normal">Rank</th>
                    <th className="pb-2 pr-3 font-normal">Strategy</th>
                    <th className="pb-2 pr-3 font-normal">Author</th>
                    <th className="pb-2 pr-3 font-normal">Week return</th>
                    <th className="pb-2 pr-3 font-normal">Max DD</th>
                    <th className="pb-2 pr-3 font-normal">Trades</th>
                    <th className="pb-2 pr-3 font-normal">Buy & hold</th>
                    <th className="pb-2 pr-3 font-normal">{live ? "Equity" : "Reference"}</th>
                    <th className="pb-2 font-normal">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((e) => (
                    <LeaderboardRow key={e.slug} e={e} live={live} />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <p className="text-[11px] text-[#8A94A8] leading-relaxed max-w-3xl">
          Strategy Cup results are simulated paper trades on public market data and are not investment advice. Past or simulated performance does not guarantee future results. Girnt may disqualify entries that exploit data errors.
        </p>
      </div>
    </PublicShell>
  );
}
