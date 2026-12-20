import React from "react";
import { AlertTriangle, CircleHelp, Compass, Flame, ShieldCheck, Waves } from "lucide-react";
import type { BacktestResult, RegimeVerdict } from "@girnt/quant-engine";
import { formatSignedPct } from "@/lib/format";

const TONE: Record<
  RegimeVerdict,
  { color: string; bg: string; border: string; label: string; Icon: typeof ShieldCheck }
> = {
  all_weather: {
    color: "#16A34A",
    bg: "#F0FBF4",
    border: "#BBE7CB",
    label: "All-weather",
    Icon: ShieldCheck,
  },
  chop_specialist: {
    color: "#16A34A",
    bg: "#F0FBF4",
    border: "#BBE7CB",
    label: "Range alpha",
    Icon: Waves,
  },
  bull_dependent: {
    color: "#B45309",
    bg: "#FFF8EB",
    border: "#F5D9A8",
    label: "Bull dependent",
    Icon: Compass,
  },
  chop_bleeder: {
    color: "#DC2626",
    bg: "#FEF2F2",
    border: "#F7C6C6",
    label: "Chop bleeder",
    Icon: Flame,
  },
  unprofitable: {
    color: "#657187",
    bg: "#F5F7FC",
    border: "#E4E9F2",
    label: "Net negative",
    Icon: AlertTriangle,
  },
  no_trades: {
    color: "#657187",
    bg: "#F5F7FC",
    border: "#E4E9F2",
    label: "No trades",
    Icon: CircleHelp,
  },
};

export function RegimeBreakdownCard({ backtest }: { backtest: BacktestResult }) {
  const attribution = backtest.regimeAttribution;
  if (!attribution) return null;

  const tone = TONE[attribution.verdict];

  return (
    <div
      className="rounded-[3px] border p-3 mb-3 space-y-2.5"
      style={{ background: tone.bg, borderColor: tone.border }}
    >
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2">
        <div className="flex items-start gap-2.5 min-w-0">
          <tone.Icon className="w-4 h-4 mt-0.5 shrink-0" style={{ color: tone.color }} />
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-semibold" style={{ color: tone.color }}>
                {attribution.headline}
              </span>
              <span
                className="text-[10px] font-mono uppercase tracking-wide px-1.5 py-0.5 rounded-[2px] border"
                style={{ color: tone.color, borderColor: tone.border }}
              >
                Market regime · {tone.label}
              </span>
            </div>
            <p className="text-xs text-[#4A5568] mt-1 leading-relaxed">{attribution.detail}</p>
          </div>
        </div>

        <div className="shrink-0 font-mono text-xs bg-white/80 border border-[#E4E9F2] rounded-[2px] px-2.5 py-1.5">
          <span className="text-[#657187]">Window: </span>
          <span className="font-semibold text-[#10172B]">
            {attribution.lookbackBars}b · +/-{attribution.thresholdPct}%
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 pt-1">
        {attribution.buckets.map((bucket) => {
          const positive = bucket.strategyReturnPct >= 0;
          const benchPositive = bucket.benchmarkReturnPct >= 0;
          return (
            <div
              key={bucket.regime}
              className="bg-white/90 border border-[#E4E9F2] rounded-[2px] px-2.5 py-2 font-mono"
            >
              <div className="flex items-center justify-between text-[10px] text-[#657187]">
                <span className="uppercase tracking-wide font-semibold text-[#10172B]">
                  {bucket.label}
                </span>
                <span>{bucket.barSharePct.toFixed(0)}% bars</span>
              </div>
              <div
                className={`text-sm font-semibold mt-1 ${
                  positive ? "text-[#16A34A]" : "text-[#DC2626]"
                }`}
              >
                {formatSignedPct(bucket.strategyReturnPct)}
              </div>
              <div className="flex items-center justify-between text-[10px] text-[#8A96AC] mt-1">
                <span className={benchPositive ? "text-[#4A5568]" : "text-[#8A96AC]"}>
                  Asset {formatSignedPct(bucket.benchmarkReturnPct)}
                </span>
                <span>
                  {bucket.closedTrades} {bucket.closedTrades === 1 ? "trade" : "trades"}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
