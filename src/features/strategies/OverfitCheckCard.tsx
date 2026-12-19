import React from "react";
import { AlertTriangle, CircleHelp, ShieldCheck, TrendingDown } from "lucide-react";
import {
  assessOverfit,
  type BacktestResult,
  type OverfitVerdict,
} from "@girnt/quant-engine";
import { formatSignedPct } from "@/lib/format";

const TONE: Record<
  OverfitVerdict,
  { color: string; bg: string; border: string; label: string; Icon: typeof ShieldCheck }
> = {
  holds_up: { color: "#16A34A", bg: "#F0FBF4", border: "#BBE7CB", label: "Pass", Icon: ShieldCheck },
  weakens: { color: "#B45309", bg: "#FFF8EB", border: "#F5D9A8", label: "Caution", Icon: AlertTriangle },
  fails: { color: "#DC2626", bg: "#FEF2F2", border: "#F7C6C6", label: "Overfit", Icon: TrendingDown },
  no_edge: { color: "#657187", bg: "#F5F7FC", border: "#E4E9F2", label: "No edge", Icon: CircleHelp },
  insufficient_data: { color: "#657187", bg: "#F5F7FC", border: "#E4E9F2", label: "Not enough data", Icon: CircleHelp },
};

function ReturnBar({ label, value, scale }: { label: string; value: number | null; scale: number }) {
  const width = value === null || scale <= 0 ? 0 : Math.min(100, (Math.abs(value) / scale) * 100);
  const positive = (value ?? 0) >= 0;
  return (
    <div className="flex items-center gap-2 text-[11px] font-mono">
      <span className="w-10 text-[#657187]">{label}</span>
      <div className="flex-1 h-2 bg-[#EEF1F7] rounded-[2px] overflow-hidden">
        <div
          className="h-full rounded-[2px]"
          style={{ width: `${width}%`, background: positive ? "#16A34A" : "#DC2626" }}
        />
      </div>
      <span className={`w-16 text-right ${positive ? "text-[#16A34A]" : "text-[#DC2626]"}`}>
        {value === null ? "n/a" : formatSignedPct(value)}
      </span>
    </div>
  );
}

export function OverfitCheckCard({ backtest }: { backtest: BacktestResult }) {
  const check = backtest.overfitCheck ?? assessOverfit(backtest.splits);
  const tone = TONE[check.verdict];
  const scale = Math.max(
    Math.abs(check.trainReturnPct ?? 0),
    Math.abs(check.testReturnPct ?? 0),
    Math.abs(check.testBenchmarkReturnPct ?? 0),
    1
  );

  return (
    <div
      className="rounded-[3px] border p-3 mb-3 flex flex-col md:flex-row md:items-center gap-3"
      style={{ background: tone.bg, borderColor: tone.border }}
    >
      <div className="flex items-start gap-2.5 md:flex-1 min-w-0">
        <tone.Icon className="w-4 h-4 mt-0.5 shrink-0" style={{ color: tone.color }} />
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-semibold" style={{ color: tone.color }}>
              {check.headline}
            </span>
            <span
              className="text-[10px] font-mono uppercase tracking-wide px-1.5 py-0.5 rounded-[2px] border"
              style={{ color: tone.color, borderColor: tone.border }}
            >
              Overfit check · {tone.label}
            </span>
          </div>
          <p className="text-xs text-[#4A5568] mt-1 leading-relaxed">{check.detail}</p>
        </div>
      </div>
      <div className="md:w-64 space-y-1.5 shrink-0">
        <ReturnBar label="Train" value={check.trainReturnPct} scale={scale} />
        <ReturnBar label="Test" value={check.testReturnPct} scale={scale} />
        {check.testBenchmarkReturnPct !== null && (
          <ReturnBar label="Hold" value={check.testBenchmarkReturnPct} scale={scale} />
        )}
      </div>
    </div>
  );
}
