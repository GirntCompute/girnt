import React, { useEffect, useState } from "react";
import { ArrowUpRight, Check, Copy, Trophy, Wallet } from "lucide-react";
import { PublicShell } from "@/components/layout/PublicShell";
import { Button, MetricTile, Panel } from "@/components/ui/Primitives";
import { getActiveTokenCa, getBuyOnPonsUrl } from "@/lib/token";
import {
  PRIZE_WALLET_EXPLORER_URL,
  TRADING_IDEA_CONTEST as CONTEST,
  resolveContestPhase,
} from "@/lib/contest";

const PLACES = ["1st", "2nd", "3rd", "4th", "5th"];

const HOW_TO_ENTER = [
  `Hold ${CONTEST.minHoldGrnt.toLocaleString("en-US")}+ $GRNT.`,
  "Write a post or thread about Girnt: what it does, what you would use it for, what you think of it.",
  "Put your strategy inside it in plain words: which asset, 15m or 1h candles, when you buy, when you sell.",
  "Add your wallet address and tag @GirntAI and $GRNT.",
  "Drop the link under the pinned contest post on @GirntAI.",
];

const RULES = [
  `Every strategy trades the same $${CONTEST.startingCapital.toLocaleString("en-US")} on paper in Girnt with the same fees, only on the 24 hour test window.`,
  "One metric: % return over those 24 hours. No trades means 0%.",
  "Ties go to the earlier post. Unclear rules are tested the way Girnt reads them.",
  "One entry per wallet. Edited posts are out.",
  `Prizes are paid in USDG on Robinhood Chain from the prize wallet to the entry wallet, which must still hold ${CONTEST.minHoldGrnt.toLocaleString("en-US")}+ $GRNT at payout.`,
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

export function ContestPage() {
  const phase = resolveContestPhase();
  const countdown = useCountdown(phase === "entries_open" ? CONTEST.entriesCloseAt : CONTEST.testEndAt);
  const [copied, setCopied] = useState(false);
  const buyUrl = getBuyOnPonsUrl();
  const ca = getActiveTokenCa();

  async function handleCopyWallet() {
    try {
      await navigator.clipboard.writeText(CONTEST.prizeWallet);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <PublicShell>
      <div className="max-w-[1380px] mx-auto px-5 sm:px-8 py-10 space-y-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 text-[11px] font-mono text-[#2449F5] bg-[#2449F5]/[0.07] border border-[#2449F5]/20 px-2.5 py-1 rounded-[3px]">
              <Trophy className="w-3.5 h-3.5" />
              <span>${CONTEST.prizePoolUsd} USDG · Trading idea contest</span>
            </div>
            <h1 className="mt-4 text-[clamp(34px,4.2vw,56px)] font-light leading-[1.03] tracking-[-0.04em] text-[#10172B]">
              $250 for the best trading idea
            </h1>
            <p className="mt-3 text-sm sm:text-[15px] text-[#657187] leading-relaxed">
              Write a post about Girnt and put your own trading strategy in it. After entries close, Girnt tests every
              strategy on the next 24 hours of real market data. Highest return wins.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {buyUrl && (
              <a href={buyUrl} target="_blank" rel="noopener">
                <Button variant="secondary">Buy $GRNT on Pons</Button>
              </a>
            )}
            <a href={CONTEST.entryAccount} target="_blank" rel="noopener">
              <Button>
                Enter on X
                <ArrowUpRight className="w-3.5 h-3.5 ml-1.5" />
              </Button>
            </a>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <MetricTile
            label={phase === "entries_open" ? "Entries close in" : phase === "testing" ? "Test window ends in" : "Status"}
            value={phase === "results" ? "Results" : countdown}
            subValue={phase === "results" ? `Test ended ${formatUtc(CONTEST.testEndAt)} UTC` : "UTC clock"}
            tone="cobalt"
          />
          <MetricTile label="Prize pool" value={`$${CONTEST.prizePoolUsd} USDG`} subValue="Held in the public prize wallet" />
          <MetricTile label="Entry" value={`${(CONTEST.minHoldGrnt / 1000).toFixed(0)}K+ $GRNT`} subValue="One entry per wallet" />
          <MetricTile label="Metric" value="24h return" subValue="$10,000 paper · same fees" />
        </div>

        <Panel
          title="Prize wallet"
          subtitle="All prizes are paid from this public address on Robinhood Chain. Anyone can check the balance and every payout."
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <Wallet className="w-4 h-4 text-[#2449F5] shrink-0" />
              <code id="contest-prize-wallet" className="font-mono text-[13px] sm:text-[15px] text-[#10172B] break-all">
                {CONTEST.prizeWallet}
              </code>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <Button variant="secondary" size="sm" onClick={handleCopyWallet}>
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span className="ml-1.5">{copied ? "Copied" : "Copy address"}</span>
              </Button>
              <a href={PRIZE_WALLET_EXPLORER_URL} target="_blank" rel="noopener">
                <Button variant="secondary" size="sm">
                  View on Blockscout
                  <ArrowUpRight className="w-3.5 h-3.5 ml-1" />
                </Button>
              </a>
            </div>
          </div>
        </Panel>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <Panel title="Timeline" subtitle="All times UTC">
            <ol className="space-y-3 text-[13px]">
              {[
                { k: "Entries open", v: "Now", on: phase === "entries_open" },
                { k: "Entries close", v: formatUtc(CONTEST.entriesCloseAt), on: false },
                { k: "Test window", v: `${formatUtc(CONTEST.testStartAt)} to ${formatUtc(CONTEST.testEndAt)}`, on: phase === "testing" },
                { k: "Results", v: "Dec 23", on: phase === "results" },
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
          </Panel>

          <Panel title="Prizes" subtitle="Paid in USDG on Robinhood Chain">
            <ul className="space-y-2.5 text-[13px]">
              {CONTEST.prizes.map((p, i) => (
                <li key={i} className="flex items-center justify-between">
                  <span className="text-[#10172B]">{PLACES[i]} place</span>
                  <span className="font-mono text-[#2449F5]">${p}</span>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel title="How to enter" subtitle="On X, no sign up needed">
            <ol className="space-y-2 text-[13px] text-[#10172B] list-decimal pl-5">
              {HOW_TO_ENTER.map((r) => (
                <li key={r} className="leading-relaxed">
                  {r}
                </li>
              ))}
            </ol>
          </Panel>
        </div>

        <Panel title="How winners are picked" subtitle="Scored in Girnt, one metric, no judging">
          <ol className="space-y-2 text-[13px] text-[#10172B] list-decimal pl-5">
            {RULES.map((r) => (
              <li key={r} className="leading-relaxed">
                {r}
              </li>
            ))}
          </ol>
          {ca && (
            <p className="mt-4 font-mono text-[11px] text-[#8A94A8] break-all">$GRNT CA: {ca}</p>
          )}
        </Panel>

        <p className="text-[11px] text-[#8A94A8] leading-relaxed max-w-3xl">
          Contest results are simulated paper trades on public market data and are not investment advice. Girnt team
          members and contributors are not eligible for prizes. Girnt may disqualify entries that exploit data errors.
        </p>
      </div>
    </PublicShell>
  );
}
