import React from "react";
import { AlertTriangle, CircleHelp, Flame, ShieldCheck, SlidersHorizontal } from "lucide-react";
import type { BacktestResult, ParameterCliffVerdict } from "@girnt/quant-engine";
import { formatSignedPct } from "@/lib/format";

const TONE: Record<
  ParameterCliffVerdict,
  { color: string; bg: string; border: string; label: string; Icon: typeof ShieldCheck }
> = {
  stable_plateau: {
    color: "#16A34A",
    bg: "#F0FBF4",
    border: "#BBE7CB",
    label: "Stable plateau",
    Icon: ShieldCheck,
  },
  moderate_drift: {
    color: "#B45309",
    bg: "#FFF8EB",
    border: "#F5D9A8",
    label: "Moderate drift",
    Icon: SlidersHorizontal,
  },
  fragile_spike: {
    color: "#DC2626",
    bg: "#FEF2F2",
    border: "#F7C6C6",
    label: "Fragile spike",
    Icon: Flame,
  },
  unprofitable: {
    color: "#657187",
    bg: "#F5F7FC",
    border: "#E4E9F2",
    label: "Base negative",
    Icon: AlertTriangle,
  },
  no_params: {
    color: "#657187",
    bg: "#F5F7FC",
    border: "#E4E9F2",
    label: "No periods",
    Icon: CircleHelp,
  },
};

export function ParameterCliffCard({ backtest }: { backtest: BacktestResult }) {
  const cliff = backtest.parameterCliff;
  if (!cliff) return null;

  const tone = TONE[cliff.verdict];
  const floorLabel =
    cliff.verdict === "no_params" ? "n/a" : formatSignedPct(cliff.minReturnPct);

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
                {cliff.headline}
              </span>
              <span
                className="text-[10px] font-mono uppercase tracking-wide px-1.5 py-0.5 rounded-[2px] border"
                style={{ color: tone.color, borderColor: tone.border }}
              >
                Parameter cliff · {tone.label}
              </span>
            </div>
            <p className="text-xs text-[#4A5568] mt-1 leading-relaxed">{cliff.detail}</p>
          </div>
        </div>

        <div className="shrink-0 font-mono text-xs bg-white/80 border border-[#E4E9F2] rounded-[2px] px-2.5 py-1.5">
          <span className="text-[#657187]">Neighbor floor: </span>
          <span className="font-semibold text-[#10172B]">{floorLabel}</span>
        </div>
      </div>

      <div className="grid grid-cols-5 gap-1.5 pt-1">
        {cliff.steps.map((st) => {
          const positive = st.totalReturnPct >= 0;
          const isBase = st.shiftPct === 0;
          return (
            <div
              key={st.shiftPct}
              className={`rounded-[2px] px-2 py-1.5 text-center font-mono border ${
                isBase
                  ? "bg-white border-[#B9C4D6] shadow-[0_1px_2px_rgba(16,23,43,0.04)]"
                  : "bg-white/90 border-[#E4E9F2]"
              }`}
            >
              <div
                className={`text-[10px] ${
                  isBase ? "font-semibold text-[#10172B]" : "text-[#657187]"
                }`}
              >
                {st.label}
              </div>
              <div
                className={`text-xs font-semibold mt-0.5 ${
                  positive ? "text-[#16A34A]" : "text-[#DC2626]"
                }`}
              >
                {formatSignedPct(st.totalReturnPct)}
              </div>
              <div className="text-[9px] text-[#8A96AC]">
                {st.tradeCount} {st.tradeCount === 1 ? "trade" : "trades"}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
