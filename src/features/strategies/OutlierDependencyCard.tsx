import React from "react";
import { AlertTriangle, CircleHelp, Flame, Layers, ShieldCheck } from "lucide-react";
import type { BacktestResult, OutlierVerdict } from "@girnt/quant-engine";
import { formatSignedPct } from "@/lib/format";

const TONE: Record<
  OutlierVerdict,
  { color: string; bg: string; border: string; label: string; Icon: typeof ShieldCheck }
> = {
  repeatable_edge: {
    color: "#16A34A",
    bg: "#F0FBF4",
    border: "#BBE7CB",
    label: "Repeatable edge",
    Icon: ShieldCheck,
  },
  top_heavy: {
    color: "#B45309",
    bg: "#FFF8EB",
    border: "#F5D9A8",
    label: "Top heavy",
    Icon: Layers,
  },
  one_trade_wonder: {
    color: "#DC2626",
    bg: "#FEF2F2",
    border: "#F7C6C6",
    label: "One-trade wonder",
    Icon: Flame,
  },
  unprofitable: {
    color: "#657187",
    bg: "#F5F7FC",
    border: "#E4E9F2",
    label: "Net negative",
    Icon: AlertTriangle,
  },
  low_sample: {
    color: "#657187",
    bg: "#F5F7FC",
    border: "#E4E9F2",
    label: "Low sample",
    Icon: CircleHelp,
  },
};

export function OutlierDependencyCard({ backtest }: { backtest: BacktestResult }) {
  const outlier = backtest.outlierDependency;
  if (!outlier) return null;

  const tone = TONE[outlier.verdict];
  const bestBadge =
    outlier.bestTradeReturnPct === null
      ? "n/a"
      : outlier.topTradeShareOfProfitPct !== null
        ? `${formatSignedPct(outlier.bestTradeReturnPct)} (${Math.round(outlier.topTradeShareOfProfitPct)}% of net)`
        : formatSignedPct(outlier.bestTradeReturnPct);

  const columns = [
    {
      key: "all",
      title: "All trades",
      returnPct: outlier.baseReturnPct,
      sub: `${outlier.tradeCount} ${outlier.tradeCount === 1 ? "trade" : "trades"}`,
      highlight: true,
    },
    {
      key: "ex1",
      title: "Ex-top 1 trade",
      returnPct: outlier.exTop1ReturnPct,
      sub: `${Math.max(0, outlier.tradeCount - 1)} kept`,
      highlight: false,
    },
    {
      key: "ex3",
      title: "Ex-top 3 trades",
      returnPct: outlier.exTop3ReturnPct,
      sub: `${Math.max(0, outlier.tradeCount - 3)} kept`,
      highlight: false,
    },
  ];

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
                {outlier.headline}
              </span>
              <span
                className="text-[10px] font-mono uppercase tracking-wide px-1.5 py-0.5 rounded-[2px] border"
                style={{ color: tone.color, borderColor: tone.border }}
              >
                Outlier check · {tone.label}
              </span>
            </div>
            <p className="text-xs text-[#4A5568] mt-1 leading-relaxed">{outlier.detail}</p>
          </div>
        </div>

        <div className="shrink-0 font-mono text-xs bg-white/80 border border-[#E4E9F2] rounded-[2px] px-2.5 py-1.5">
          <span className="text-[#657187]">Best trade: </span>
          <span className="font-semibold text-[#10172B]">{bestBadge}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 pt-1">
        {columns.map((col) => {
          const positive = col.returnPct >= 0;
          return (
            <div
              key={col.key}
              className={`rounded-[2px] px-2.5 py-2 font-mono border ${
                col.highlight
                  ? "bg-white border-[#B9C4D6] shadow-[0_1px_2px_rgba(16,23,43,0.04)]"
                  : "bg-white/90 border-[#E4E9F2]"
              }`}
            >
              <div className="flex items-center justify-between text-[10px] text-[#657187]">
                <span className="uppercase tracking-wide font-semibold text-[#10172B]">
                  {col.title}
                </span>
                <span>{col.sub}</span>
              </div>
              <div
                className={`text-sm font-semibold mt-1 ${
                  positive ? "text-[#16A34A]" : "text-[#DC2626]"
                }`}
              >
                {formatSignedPct(col.returnPct)}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
