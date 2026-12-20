import React from "react";
import { AlertTriangle, CircleHelp, Flame, ShieldCheck } from "lucide-react";
import type { BacktestResult, ExecutionStressVerdict } from "@girnt/quant-engine";
import { formatSignedPct } from "@/lib/format";

const TONE: Record<
  ExecutionStressVerdict,
  { color: string; bg: string; border: string; label: string; Icon: typeof ShieldCheck }
> = {
  resilient: {
    color: "#16A34A",
    bg: "#F0FBF4",
    border: "#BBE7CB",
    label: "Resilient",
    Icon: ShieldCheck,
  },
  tight_books_only: {
    color: "#B45309",
    bg: "#FFF8EB",
    border: "#F5D9A8",
    label: "Tight books only",
    Icon: AlertTriangle,
  },
  fragile: {
    color: "#DC2626",
    bg: "#FEF2F2",
    border: "#F7C6C6",
    label: "Fee fragile",
    Icon: Flame,
  },
  unprofitable: {
    color: "#657187",
    bg: "#F5F7FC",
    border: "#E4E9F2",
    label: "Negative at 0 bps",
    Icon: CircleHelp,
  },
  no_trades: {
    color: "#657187",
    bg: "#F5F7FC",
    border: "#E4E9F2",
    label: "No trades",
    Icon: CircleHelp,
  },
};

export function ExecutionStressCard({ backtest }: { backtest: BacktestResult }) {
  const stress = backtest.executionStress;
  if (!stress) return null;

  const tone = TONE[stress.verdict];
  const breakevenLabel =
    stress.breakevenPerSideBps === null
      ? "n/a"
      : stress.breakevenCapped
        ? "250+ bps / fill"
        : `${stress.breakevenPerSideBps} bps / fill`;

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
                {stress.headline}
              </span>
              <span
                className="text-[10px] font-mono uppercase tracking-wide px-1.5 py-0.5 rounded-[2px] border"
                style={{ color: tone.color, borderColor: tone.border }}
              >
                Fee &amp; slippage stress · {tone.label}
              </span>
            </div>
            <p className="text-xs text-[#4A5568] mt-1 leading-relaxed">{stress.detail}</p>
          </div>
        </div>

        <div className="shrink-0 font-mono text-xs bg-white/80 border border-[#E4E9F2] rounded-[2px] px-2.5 py-1.5">
          <span className="text-[#657187]">Breakeven: </span>
          <span className="font-semibold text-[#10172B]">{breakevenLabel}</span>
        </div>
      </div>

      <div className="grid grid-cols-5 gap-1.5 pt-1">
        {stress.curve.map((pt) => {
          const positive = pt.totalReturnPct >= 0;
          return (
            <div
              key={pt.perSideBps}
              className="bg-white/90 border border-[#E4E9F2] rounded-[2px] px-2 py-1.5 text-center font-mono"
            >
              <div className="text-[10px] text-[#657187]">{pt.perSideBps} bps</div>
              <div
                className={`text-xs font-semibold mt-0.5 ${
                  positive ? "text-[#16A34A]" : "text-[#DC2626]"
                }`}
              >
                {formatSignedPct(pt.totalReturnPct)}
              </div>
              <div className="text-[9px] text-[#8A96AC]">{pt.roundTripPct.toFixed(1)}% RT</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
