import React from "react";
import { AlertTriangle, CircleHelp, Layers, ShieldCheck, TrendingDown } from "lucide-react";
import type {
  CrossMarketScanResult,
  CrossMarketVerdict,
  OverfitVerdict,
} from "@girnt/quant-engine";
import { formatSignedPct } from "@/lib/format";

const VERDICT_TONE: Record<
  CrossMarketVerdict,
  { color: string; bg: string; border: string; badge: string; Icon: typeof ShieldCheck }
> = {
  broad_edge: {
    color: "#16A34A",
    bg: "#F0FBF4",
    border: "#BBE7CB",
    badge: "Broad edge",
    Icon: ShieldCheck,
  },
  selective: {
    color: "#B45309",
    bg: "#FFF8EB",
    border: "#F5D9A8",
    badge: "Selective",
    Icon: AlertTriangle,
  },
  single_chart: {
    color: "#DC2626",
    bg: "#FEF2F2",
    border: "#F7C6C6",
    badge: "Single-chart fit",
    Icon: TrendingDown,
  },
  insufficient_data: {
    color: "#657187",
    bg: "#F5F7FC",
    border: "#E4E9F2",
    badge: "Low sample",
    Icon: CircleHelp,
  },
};

const OOS_BADGE: Record<OverfitVerdict, { label: string; color: string }> = {
  holds_up: { label: "Pass", color: "#16A34A" },
  weakens: { label: "Caution", color: "#B45309" },
  fails: { label: "Overfit", color: "#DC2626" },
  no_edge: { label: "No edge", color: "#657187" },
  insufficient_data: { label: "Low trades", color: "#657187" },
};

export function CrossMarketScanCard({
  scan,
  activeSymbol,
  onSelectSymbol,
}: {
  scan: CrossMarketScanResult;
  activeSymbol?: string;
  onSelectSymbol?: (symbol: string) => void;
}) {
  const { summary, rows } = scan;
  const tone = VERDICT_TONE[summary.verdict];

  return (
    <div className="space-y-3">
      <div
        className="rounded-[3px] border p-3 flex flex-col md:flex-row md:items-center justify-between gap-3"
        style={{ background: tone.bg, borderColor: tone.border }}
      >
        <div className="flex items-start gap-2.5 min-w-0">
          <tone.Icon className="w-4 h-4 mt-0.5 shrink-0" style={{ color: tone.color }} />
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-semibold" style={{ color: tone.color }}>
                {summary.headline}
              </span>
              <span
                className="text-[10px] font-mono uppercase tracking-wide px-1.5 py-0.5 rounded-[2px] border"
                style={{ color: tone.color, borderColor: tone.border }}
              >
                Cross-market · {tone.badge}
              </span>
            </div>
            <p className="text-xs text-[#4A5568] mt-1 leading-relaxed">{summary.detail}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0 text-[11px] font-mono">
          <span className="px-2 py-1 rounded-[2px] bg-white border border-[#E4E9F2] text-[#10172B]">
            Positive {summary.positiveCount}/{summary.testedCount}
          </span>
          <span className="px-2 py-1 rounded-[2px] bg-white border border-[#E4E9F2] text-[#10172B]">
            Beats hold {summary.beatBenchmarkCount}/{summary.testedCount}
          </span>
          <span className="px-2 py-1 rounded-[2px] bg-white border border-[#E4E9F2] text-[#10172B]">
            OOS pass {summary.holdsUpCount}/{summary.testedCount}
          </span>
        </div>
      </div>

      <div className="overflow-x-auto border border-[#E4E9F2] rounded-[3px] bg-white">
        <table className="w-full text-left text-xs font-mono">
          <thead className="bg-[#F5F7FC] text-[#657187] border-b border-[#E4E9F2]">
            <tr>
              <th className="py-2 px-3">MARKET</th>
              <th className="py-2 px-3 text-right">RETURN</th>
              <th className="py-2 px-3 text-right">BUY &amp; HOLD</th>
              <th className="py-2 px-3 text-right">EXCESS</th>
              <th className="py-2 px-3 text-right">MAX DD</th>
              <th className="py-2 px-3 text-right">TRADES</th>
              <th className="py-2 px-3 text-right">OOS</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EEF1F7]">
            {rows.map((r) => {
              const isCurrent =
                activeSymbol && activeSymbol.toUpperCase() === r.symbol.toUpperCase();
              const oos = OOS_BADGE[r.overfitVerdict];
              return (
                <tr
                  key={r.symbol}
                  onClick={onSelectSymbol ? () => onSelectSymbol(r.symbol) : undefined}
                  className={`${
                    onSelectSymbol ? "cursor-pointer hover:bg-[#F8FAFE]" : ""
                  } ${isCurrent ? "bg-[#2449F5]/[0.05]" : ""}`}
                >
                  <td className="py-2 px-3 font-semibold text-[#10172B] flex items-center gap-1.5">
                    <Layers className="w-3 h-3 text-[#657187]" />
                    <span>{r.symbol}</span>
                  </td>
                  <td
                    className={`py-2 px-3 text-right font-semibold ${
                      r.totalReturnPct >= 0 ? "text-[#16A34A]" : "text-[#DC2626]"
                    }`}
                  >
                    {formatSignedPct(r.totalReturnPct)}
                  </td>
                  <td className="py-2 px-3 text-right text-[#657187]">
                    {r.benchmarkReturnPct !== null ? formatSignedPct(r.benchmarkReturnPct) : "n/a"}
                  </td>
                  <td
                    className={`py-2 px-3 text-right ${
                      (r.excessReturnPct ?? 0) >= 0 ? "text-[#16A34A]" : "text-[#DC2626]"
                    }`}
                  >
                    {r.excessReturnPct !== null ? formatSignedPct(r.excessReturnPct) : "n/a"}
                  </td>
                  <td className="py-2 px-3 text-right text-[#DC2626]">
                    -{Math.abs(r.maxDrawdownPct).toFixed(1)}%
                  </td>
                  <td className="py-2 px-3 text-right text-[#10172B]">{r.tradeCount}</td>
                  <td className="py-2 px-3 text-right" style={{ color: oos.color }}>
                    {oos.label}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
