import {
  computeHashHex,
  computeStrategyDefinitionHash,
  type ConditionGroup,
  type ConditionRule,
  type Operand,
  type StrategyDefinition,
  type Timeframe,
} from "@girnt/strategy-schema";
import { calculateATR, computeIndicatorSeries } from "./indicators";
import {
  DEFAULT_EXECUTION_STRESS_BPS,
  DEFAULT_PARAMETER_CLIFF_SHIFTS,
  QUANT_ENGINE_VERSION,
  type BacktestResult,
  type CrossMarketScanRow,
  type CrossMarketScanSummary,
  type DatasetSplitRatios,
  type EquityPoint,
  type ExecutionStressCheck,
  type ExecutionStressPoint,
  type MarketRegimePhase,
  type NormalizedCandle,
  type OutlierDependencyCheck,
  type OverfitCheck,
  type ParameterCliffCheck,
  type ParameterCliffStep,
  type PerformanceMetrics,
  type RegimeAttributionCheck,
  type RegimeBucketSummary,
  type SignalMarker,
  type SplitBacktestSummary,
  type TradeRecord,
} from "./types";

export function validateChronologicalCandles(candles: NormalizedCandle[]): void {
  if (candles.length < 5) {
    throw new Error("At least 5 historical candles are required to execute a backtest.");
  }
  for (let i = 1; i < candles.length; i++) {
    const prev = candles[i - 1]!;
    const curr = candles[i]!;
    if (curr.unixSeconds <= prev.unixSeconds) {
      throw new Error(
        `Historical candles must be strictly chronological. Violation at index ${i} (${curr.timestamp} <= ${prev.timestamp}).`
      );
    }
    if (
      !Number.isFinite(curr.open) ||
      !Number.isFinite(curr.high) ||
      !Number.isFinite(curr.low) ||
      !Number.isFinite(curr.close) ||
      curr.open <= 0 ||
      curr.close <= 0
    ) {
      throw new Error(`Invalid candle OHLC price values at index ${i} (${curr.timestamp}).`);
    }
  }
}

export function getBarsPerYear(
  timeframe: Timeframe,
  assetType: "crypto" | "equity" | "etf" | "stock_token"
): number {
  const tradingDays = assetType === "crypto" ? 365 : 252;
  const hoursPerDay = assetType === "crypto" ? 24 : 6.5;

  switch (timeframe) {
    case "1d":
      return tradingDays;
    case "4h":
      return tradingDays * (hoursPerDay / 4);
    case "1h":
      return tradingDays * hoursPerDay;
    case "15m":
      return tradingDays * hoursPerDay * 4;
    case "5m":
      return tradingDays * hoursPerDay * 12;
    case "1m":
      return tradingDays * hoursPerDay * 60;
  }
}

function resolveOperand(
  operand: Operand,
  barIndex: number,
  candles: NormalizedCandle[],
  indicators: Map<string, Array<number | null>>
): number | null {
  if (operand.kind === "constant") return operand.value;
  if (operand.kind === "price") {
    const bar = candles[barIndex];
    return bar ? bar[operand.field] : null;
  }
  const series = indicators.get(operand.indicatorId);
  if (!series) return null;
  return series[barIndex] ?? null;
}

function evaluateRule(
  rule: ConditionRule,
  barIndex: number,
  candles: NormalizedCandle[],
  indicators: Map<string, Array<number | null>>
): boolean {
  const leftNow = resolveOperand(rule.left, barIndex, candles, indicators);
  const rightNow = resolveOperand(rule.right, barIndex, candles, indicators);
  if (leftNow === null || rightNow === null) return false;

  switch (rule.operator) {
    case "gt":
      return leftNow > rightNow;
    case "lt":
      return leftNow < rightNow;
    case "eq":
      return Math.abs(leftNow - rightNow) <= 1e-6;
    case "crosses_above": {
      if (barIndex < 1) return false;
      const leftPrev = resolveOperand(rule.left, barIndex - 1, candles, indicators);
      const rightPrev = resolveOperand(rule.right, barIndex - 1, candles, indicators);
      if (leftPrev === null || rightPrev === null) return false;
      return leftPrev <= rightPrev && leftNow > rightNow;
    }
    case "crosses_below": {
      if (barIndex < 1) return false;
      const leftPrev = resolveOperand(rule.left, barIndex - 1, candles, indicators);
      const rightPrev = resolveOperand(rule.right, barIndex - 1, candles, indicators);
      if (leftPrev === null || rightPrev === null) return false;
      return leftPrev >= rightPrev && leftNow < rightNow;
    }
    case "pct_change": {
      const lookback = rule.lookbackBars ?? 1;
      if (barIndex < lookback) return false;
      const leftPrev = resolveOperand(rule.left, barIndex - lookback, candles, indicators);
      if (leftPrev === null || leftPrev === 0) return false;
      const pct = ((leftNow - leftPrev) / leftPrev) * 100;
      return pct > rightNow;
    }
  }
}

function evaluateGroup(
  group: ConditionGroup,
  barIndex: number,
  candles: NormalizedCandle[],
  indicators: Map<string, Array<number | null>>
): boolean {
  if (group.rules.length === 0) return false;
  if (group.logicalOperator === "AND") {
    return group.rules.every((r) => evaluateRule(r, barIndex, candles, indicators));
  }
  return group.rules.some((r) => evaluateRule(r, barIndex, candles, indicators));
}

export interface CoreExecutionOutput {
  metrics: PerformanceMetrics;
  equityCurve: EquityPoint[];
  trades: TradeRecord[];
  signals: SignalMarker[];
  indicatorOverlays: Record<string, Array<{ unixSeconds: number; value: number | null }>>;
}

export function executeBacktestSlice(params: {
  strategy: StrategyDefinition;
  candles: NormalizedCandle[];
  benchmarkCandles?: NormalizedCandle[];
  assetType: "crypto" | "equity" | "etf" | "stock_token";
  symbol: string;
  /** Entries may only fill on bars opening at or after this time; earlier bars only warm up indicators. */
  tradeFromUnixSeconds?: number;
  /** Bars before this time only warm up indicators: no trades, equity points, or metrics. */
  evaluateFromUnixSeconds?: number;
  /** Optional precomputed indicator map for fast fee/slippage stress sweeps. */
  precomputedIndicators?: Map<string, Array<number | null>>;
  precomputedAtr?: Array<number | null> | null;
  skipOverlays?: boolean;
}): CoreExecutionOutput {
  const { strategy, candles, benchmarkCandles, assetType, symbol, tradeFromUnixSeconds } = params;
  if (!params.precomputedIndicators) {
    validateChronologicalCandles(candles);
  }

  const evalFromSec = params.evaluateFromUnixSeconds;
  const evalStartRaw =
    evalFromSec === undefined ? 0 : candles.findIndex((c) => c.unixSeconds >= evalFromSec);
  const evalStart = evalStartRaw < 0 ? candles.length - 1 : evalStartRaw;
  const evalBars = candles.length - evalStart;

  const indicators = params.precomputedIndicators ?? new Map<string, Array<number | null>>();
  const indicatorOverlays: Record<string, Array<{ unixSeconds: number; value: number | null }>> = {};

  if (!params.precomputedIndicators) {
    for (const ind of strategy.indicators) {
      const values = computeIndicatorSeries(candles, ind);
      indicators.set(ind.id, values);
      if (!params.skipOverlays) {
        indicatorOverlays[ind.id] = candles.map((c, idx) => ({
          unixSeconds: c.unixSeconds,
          value: values[idx] ?? null,
        }));
      }
    }
  } else if (!params.skipOverlays) {
    for (const ind of strategy.indicators) {
      const values = indicators.get(ind.id) ?? [];
      indicatorOverlays[ind.id] = candles.map((c, idx) => ({
        unixSeconds: c.unixSeconds,
        value: values[idx] ?? null,
      }));
    }
  }

  const atrSeries =
    params.precomputedAtr !== undefined
      ? params.precomputedAtr
      : strategy.positionSizing.mode === "volatility_target"
        ? calculateATR(candles, 14)
        : null;

  const initialCapital = strategy.riskAssumptions.initialCapital;
  const feeRate = strategy.riskAssumptions.feeBps / 10_000;
  const slippageRate = strategy.riskAssumptions.slippageBps / 10_000;
  const barsPerYear = getBarsPerYear(strategy.timeframe, assetType);

  let cash = initialCapital;
  let positionQty = 0;
  let entryFillPrice = 0;
  let entryFee = 0;
  let entryBarIndex = -1;
  let entrySignalTime = "";
  let entryFillTime = "";
  let totalFeesPaid = 0;
  let barsWithPosition = 0;

  let pendingEntrySignalTime: string | null = null;
  let pendingExitSignalTime: string | null = null;

  const trades: TradeRecord[] = [];
  const signals: SignalMarker[] = [];
  const equityCurve: EquityPoint[] = [];

  const benchMap = new Map<number, number>();
  let firstBenchPrice: number | null = null;
  if (benchmarkCandles && benchmarkCandles.length > 0) {
    for (const b of benchmarkCandles) {
      benchMap.set(b.unixSeconds, b.close);
    }
  }

  let lastKnownBenchPrice: number | null = null;
  let peakEquity = initialCapital;
  let maxDrawdownPct = 0;

  for (let i = 0; i < candles.length; i++) {
    const bar = candles[i]!;

    if (i < evalStart) {
      if (i === evalStart - 1 && evaluateGroup(strategy.entryConditions, i, candles, indicators)) {
        pendingEntrySignalTime = bar.timestamp;
      }
      continue;
    }

    /* 1. Execute queued signals from bar (i - 1) close at bar i OPEN (no look-ahead bias) */
    if (pendingExitSignalTime !== null && positionQty > 0) {
      const exitExecPrice = bar.open * (1 - slippageRate);
      const grossProceeds = positionQty * exitExecPrice;
      const exitFee = grossProceeds * feeRate;
      const netProceeds = grossProceeds - exitFee;
      const costBasis = positionQty * entryFillPrice + entryFee;
      const netPnl = netProceeds - costBasis;

      cash += netProceeds;
      totalFeesPaid += exitFee;

      trades.push({
        id: trades.length + 1,
        symbol,
        entrySignalTime,
        entryTime: entryFillTime,
        entryPrice: round6(entryFillPrice),
        exitSignalTime: pendingExitSignalTime,
        exitTime: bar.timestamp,
        exitPrice: round6(exitExecPrice),
        quantity: round6(positionQty),
        grossReturnPct: round4(((exitExecPrice - entryFillPrice) / entryFillPrice) * 100),
        netReturnPct: round4((netPnl / costBasis) * 100),
        netPnl: round2(netPnl),
        feesPaid: round2(entryFee + exitFee),
        barsHeld: Math.max(1, i - entryBarIndex),
        durationHours: round2((bar.unixSeconds - candles[entryBarIndex]!.unixSeconds) / 3600),
        exitReason: "signal",
      });

      signals.push({
        timestamp: bar.timestamp,
        unixSeconds: bar.unixSeconds,
        side: "sell",
        price: round6(exitExecPrice),
        reason: "Exit rule triggered",
      });

      positionQty = 0;
      pendingExitSignalTime = null;
    } else if (pendingEntrySignalTime !== null && positionQty === 0) {
      const entryExecPrice = bar.open * (1 + slippageRate);
      let targetFraction =
        strategy.positionSizing.mode === "full_allocation"
          ? 1.0
          : strategy.positionSizing.fraction;

      if (
        strategy.positionSizing.mode === "volatility_target" &&
        atrSeries &&
        i > 0 &&
        atrSeries[i - 1] !== null
      ) {
        const prevAtr = atrSeries[i - 1]!;
        const estBarVol = prevAtr / candles[i - 1]!.close;
        const estAnnualVol = estBarVol * Math.sqrt(barsPerYear);
        const targetVol = strategy.positionSizing.targetAnnualVolPct ?? 0.2;
        if (estAnnualVol > 0) {
          targetFraction = Math.min(strategy.maxExposurePct, targetVol / estAnnualVol);
        }
      }

      const cappedFraction = Math.min(strategy.maxExposurePct, Math.max(0.01, targetFraction));
      const budget = cash * cappedFraction;
      const qty = budget / (entryExecPrice * (1 + feeRate));

      if (qty > 0 && Number.isFinite(qty)) {
        const grossCost = qty * entryExecPrice;
        const fee = grossCost * feeRate;
        if (grossCost + fee <= cash + 1e-6) {
          cash = Math.max(0, cash - grossCost - fee);
          positionQty = qty;
          entryFillPrice = entryExecPrice;
          entryFee = fee;
          entryBarIndex = i;
          entrySignalTime = pendingEntrySignalTime;
          entryFillTime = bar.timestamp;
          totalFeesPaid += fee;

          signals.push({
            timestamp: bar.timestamp,
            unixSeconds: bar.unixSeconds,
            side: "buy",
            price: round6(entryExecPrice),
            reason: "Entry rule triggered",
          });
        }
      }
      pendingEntrySignalTime = null;
    }

    /* 2. Conservative intrabar stop-loss & take-profit evaluation */
    if (positionQty > 0) {
      const stopPrice =
        strategy.stopLossPct !== null ? entryFillPrice * (1 - strategy.stopLossPct) : null;
      const takeProfitPrice =
        strategy.takeProfitPct !== null ? entryFillPrice * (1 + strategy.takeProfitPct) : null;

      const hitStop = stopPrice !== null && bar.low <= stopPrice;
      const hitTakeProfit = takeProfitPrice !== null && bar.high >= takeProfitPrice;

      /* Conservative conflict resolution: if both stop-loss and take-profit hit inside same candle, execute stop-loss */
      if (hitStop || hitTakeProfit) {
        const isStop = hitStop;
        const rawTriggerPrice = isStop ? stopPrice! : takeProfitPrice!;
        /* Handle gap openings worse/better than trigger */
        const baseFill = isStop
          ? i > entryBarIndex && bar.open < rawTriggerPrice
            ? bar.open
            : rawTriggerPrice
          : i > entryBarIndex && bar.open > rawTriggerPrice
            ? bar.open
            : rawTriggerPrice;

        const exitExecPrice = baseFill * (1 - slippageRate);
        const grossProceeds = positionQty * exitExecPrice;
        const exitFee = grossProceeds * feeRate;
        const netProceeds = grossProceeds - exitFee;
        const costBasis = positionQty * entryFillPrice + entryFee;
        const netPnl = netProceeds - costBasis;

        cash += netProceeds;
        totalFeesPaid += exitFee;

        trades.push({
          id: trades.length + 1,
          symbol,
          entrySignalTime,
          entryTime: entryFillTime,
          entryPrice: round6(entryFillPrice),
          exitSignalTime: bar.timestamp,
          exitTime: bar.timestamp,
          exitPrice: round6(exitExecPrice),
          quantity: round6(positionQty),
          grossReturnPct: round4(((exitExecPrice - entryFillPrice) / entryFillPrice) * 100),
          netReturnPct: round4((netPnl / costBasis) * 100),
          netPnl: round2(netPnl),
          feesPaid: round2(entryFee + exitFee),
          barsHeld: Math.max(1, i - entryBarIndex + 1),
          durationHours: round2(
            Math.max(1, (bar.unixSeconds - candles[entryBarIndex]!.unixSeconds) / 3600)
          ),
          exitReason: isStop ? "stop_loss" : "take_profit",
        });

        signals.push({
          timestamp: bar.timestamp,
          unixSeconds: bar.unixSeconds,
          side: "sell",
          price: round6(exitExecPrice),
          reason: isStop ? "Stop loss triggered" : "Take profit triggered",
        });

        positionQty = 0;
        pendingExitSignalTime = null;
      }
    }

    if (positionQty > 0) {
      barsWithPosition++;
    }

    /* 3. Close-of-bar mark-to-market equity & drawdown */
    const positionValue = positionQty * bar.close;
    const currentEquity = cash + positionValue;
    if (currentEquity > peakEquity) peakEquity = currentEquity;
    const currentDrawdownPct =
      peakEquity > 0 ? ((peakEquity - currentEquity) / peakEquity) * 100 : 0;
    if (currentDrawdownPct > maxDrawdownPct) maxDrawdownPct = currentDrawdownPct;

    const matchedBench = benchMap.get(bar.unixSeconds) ?? null;
    if (matchedBench !== null) {
      if (firstBenchPrice === null) firstBenchPrice = matchedBench;
      lastKnownBenchPrice = matchedBench;
    } else if (benchmarkCandles === undefined) {
      /* Self buy-and-hold fallback when external benchmark candles are not passed */
      if (firstBenchPrice === null) firstBenchPrice = candles[evalStart]!.open;
      lastKnownBenchPrice = bar.close;
    }

    const benchmarkEquity =
      firstBenchPrice !== null && lastKnownBenchPrice !== null
        ? initialCapital * (lastKnownBenchPrice / firstBenchPrice)
        : null;

    equityCurve.push({
      timestamp: bar.timestamp,
      unixSeconds: bar.unixSeconds,
      equity: round2(currentEquity),
      cash: round2(cash),
      positionValue: round2(positionValue),
      drawdownPct: round4(currentDrawdownPct),
      benchmarkEquity: benchmarkEquity !== null ? round2(benchmarkEquity) : null,
    });

    /* 4. Evaluate close-of-bar entry/exit conditions to queue for bar (i + 1) open */
    if (i < candles.length - 1) {
      if (positionQty > 0) {
        if (evaluateGroup(strategy.exitConditions, i, candles, indicators)) {
          pendingExitSignalTime = bar.timestamp;
        }
      } else if (
        tradeFromUnixSeconds === undefined ||
        candles[i + 1]!.unixSeconds >= tradeFromUnixSeconds
      ) {
        if (evaluateGroup(strategy.entryConditions, i, candles, indicators)) {
          pendingEntrySignalTime = bar.timestamp;
        }
      }
    }
  }

  /* 5. Mark open position at end of period without fabricating an unexecuted future bar */
  const lastBar = candles[candles.length - 1]!;
  const finalEquity = cash + positionQty * lastBar.close;

  const barReturns: number[] = [];
  for (let i = 1; i < equityCurve.length; i++) {
    const prevEq = equityCurve[i - 1]!.equity;
    const currEq = equityCurve[i]!.equity;
    if (prevEq > 0) {
      barReturns.push((currEq - prevEq) / prevEq);
    }
  }

  const totalReturnPct = ((finalEquity - initialCapital) / initialCapital) * 100;
  const yearsElapsed = evalBars / barsPerYear;
  const annualizedReturnPct =
    yearsElapsed >= 0.05 && finalEquity > 0
      ? (Math.pow(finalEquity / initialCapital, 1 / yearsElapsed) - 1) * 100
      : null;

  let sharpeRatio: number | null = null;
  let sortinoRatio: number | null = null;

  if (barReturns.length >= 10) {
    const meanRet = barReturns.reduce((a, b) => a + b, 0) / barReturns.length;
    const variance =
      barReturns.reduce((acc, r) => acc + (r - meanRet) * (r - meanRet), 0) /
      (barReturns.length - 1);
    const stdDev = Math.sqrt(variance);
    if (stdDev > 1e-10) {
      sharpeRatio = round4((meanRet / stdDev) * Math.sqrt(barsPerYear));
    }

    const downsideSq = barReturns.reduce((acc, r) => (r < 0 ? acc + r * r : acc), 0);
    const downsideDev = Math.sqrt(downsideSq / barReturns.length);
    if (downsideDev > 1e-10) {
      sortinoRatio = round4((meanRet / downsideDev) * Math.sqrt(barsPerYear));
    }
  }

  const winningTrades = trades.filter((t) => t.netPnl > 0);
  const losingTrades = trades.filter((t) => t.netPnl <= 0);
  const grossProfit = winningTrades.reduce((s, t) => s + t.netPnl, 0);
  const grossLossAbs = Math.abs(losingTrades.reduce((s, t) => s + t.netPnl, 0));

  const winRatePct =
    trades.length > 0 ? round2((winningTrades.length / trades.length) * 100) : null;
  const profitFactor =
    trades.length > 0 && grossLossAbs > 0
      ? round4(grossProfit / grossLossAbs)
      : grossProfit > 0 && grossLossAbs === 0
        ? null
        : null;

  const averageTradeDurationHours =
    trades.length > 0
      ? round2(trades.reduce((s, t) => s + t.durationHours, 0) / trades.length)
      : null;

  const firstBenchEq = equityCurve[0]?.benchmarkEquity ?? null;
  const lastBenchEq = equityCurve[equityCurve.length - 1]?.benchmarkEquity ?? null;
  const benchmarkReturnPct =
    firstBenchEq !== null && lastBenchEq !== null && firstBenchEq > 0
      ? round2(((lastBenchEq - firstBenchEq) / firstBenchEq) * 100)
      : null;

  const reliabilityNotes: string[] = [];
  if (trades.length < 15) {
    reliabilityNotes.push(
      `Sample contains ${trades.length} completed trades; statistical significance typically requires at least 15 to 30 independent trades.`
    );
  }
  if (evalBars < 60) {
    reliabilityNotes.push(
      `Dataset spans ${evalBars} bars, which may capture only a single market regime.`
    );
  }

  const metrics: PerformanceMetrics = {
    initialCapital: round2(initialCapital),
    finalEquity: round2(finalEquity),
    totalReturnPct: round2(totalReturnPct),
    annualizedReturnPct: annualizedReturnPct !== null ? round2(annualizedReturnPct) : null,
    maxDrawdownPct: round2(maxDrawdownPct),
    sharpeRatio,
    sortinoRatio,
    winRatePct,
    profitFactor,
    tradeCount: trades.length,
    averageTradeDurationHours,
    totalFeesPaid: round2(totalFeesPaid),
    exposureTimePct: round2((barsWithPosition / evalBars) * 100),
    benchmarkReturnPct,
    excessReturnPct:
      benchmarkReturnPct !== null ? round2(totalReturnPct - benchmarkReturnPct) : null,
    statisticallyReliable: trades.length >= 15 && evalBars >= 60,
    reliabilityNotes,
  };

  return {
    metrics,
    equityCurve,
    trades,
    signals,
    indicatorOverlays,
  };
}

export async function runBacktest(params: {
  strategy: StrategyDefinition;
  candles: NormalizedCandle[];
  benchmarkCandles?: NormalizedCandle[];
  assetType: "crypto" | "equity" | "etf" | "stock_token";
  symbol?: string;
  splitRatios?: DatasetSplitRatios;
}): Promise<BacktestResult> {
  const symbol = params.symbol ?? params.strategy.assets[0] ?? "ASSET";
  const ratios = params.splitRatios ?? { train: 0.6, validation: 0.2, test: 0.2 };

  const fullRun = executeBacktestSlice({
    strategy: params.strategy,
    candles: params.candles,
    benchmarkCandles: params.benchmarkCandles,
    assetType: params.assetType,
    symbol,
  });

  const splits: SplitBacktestSummary[] = [
    {
      split: "full",
      startTime: params.candles[0]!.timestamp,
      endTime: params.candles[params.candles.length - 1]!.timestamp,
      barCount: params.candles.length,
      metrics: fullRun.metrics,
    },
  ];

  if (params.candles.length >= 45) {
    const n = params.candles.length;
    const trainEnd = Math.max(10, Math.floor(n * ratios.train));
    const valEnd = Math.max(trainEnd + 8, Math.floor(n * (ratios.train + ratios.validation)));

    const sliceConfigs: Array<{
      name: "train" | "validation" | "test";
      start: number;
      end: number;
    }> = [
      { name: "train", start: 0, end: trainEnd },
      { name: "validation", start: trainEnd, end: valEnd },
      { name: "test", start: valEnd, end: n },
    ];

    /* Later splits warm indicators up on the bars before them, so slow rules can trade from the first test bar */
    for (const sc of sliceConfigs) {
      if (sc.end - sc.start >= 8) {
        const first = params.candles[sc.start]!;
        const sub = executeBacktestSlice({
          strategy: params.strategy,
          candles: params.candles.slice(0, sc.end),
          assetType: params.assetType,
          symbol,
          evaluateFromUnixSeconds: first.unixSeconds,
        });
        splits.push({
          split: sc.name,
          startTime: first.timestamp,
          endTime: params.candles[sc.end - 1]!.timestamp,
          barCount: sc.end - sc.start,
          warmupBars: sc.start,
          metrics: sub.metrics,
        });
      }
    }
  }

  const overfitCheck = assessOverfit(splits);
  const executionStress = assessExecutionStress({
    strategy: params.strategy,
    candles: params.candles,
    benchmarkCandles: params.benchmarkCandles,
    assetType: params.assetType,
    symbol,
  });
  const regimeAttribution = assessRegimeAttribution({
    candles: params.candles,
    timeframe: params.strategy.timeframe,
    equityCurve: fullRun.equityCurve,
    trades: fullRun.trades,
    totalReturnPct: fullRun.metrics.totalReturnPct,
  });
  const parameterCliff = assessParameterStability({
    strategy: params.strategy,
    candles: params.candles,
    benchmarkCandles: params.benchmarkCandles,
    assetType: params.assetType,
    symbol,
    baseMetrics: fullRun.metrics,
  });
  const outlierDependency = assessOutlierDependency(
    fullRun.trades,
    fullRun.metrics.initialCapital,
    fullRun.metrics.totalReturnPct
  );

  const strategyHash = await computeStrategyDefinitionHash(params.strategy);
  const candleDigestPayload = params.candles
    .map((c) => `${c.unixSeconds}:${c.open}:${c.high}:${c.low}:${c.close}:${c.volume}`)
    .join("|");
  const datasetHash = await computeHashHex(candleDigestPayload);

  const warnings: string[] = [
    "Signals evaluated at bar close execute at the next available candle open with configured fee and slippage assumptions.",
    "Intrabar stop-loss and take-profit conflicts resolve conservatively in favor of stop-loss execution first.",
    "Historical backtest performance does not guarantee future live trading returns and remains subject to regime shifts, survivorship bias, and liquidity constraints.",
    ...fullRun.metrics.reliabilityNotes,
  ];

  return {
    engineVersion: QUANT_ENGINE_VERSION,
    strategyHash,
    datasetHash,
    symbol,
    timeframe: params.strategy.timeframe,
    executionModel: "next_open_conservative_intrabar",
    metrics: fullRun.metrics,
    splits,
    overfitCheck,
    executionStress,
    regimeAttribution,
    parameterCliff,
    outlierDependency,
    equityCurve: fullRun.equityCurve,
    trades: fullRun.trades,
    signals: fullRun.signals,
    indicatorOverlays: fullRun.indicatorOverlays,
    warnings,
  };
}

/** Compares the training split with the held-out test split, which no rule was tuned on. */
export function assessOverfit(splits: SplitBacktestSummary[]): OverfitCheck {
  const train = splits.find((s) => s.split === "train") ?? null;
  const test = splits.find((s) => s.split === "test") ?? null;
  const trainRet = train?.metrics.totalReturnPct ?? null;
  const testRet = test?.metrics.totalReturnPct ?? null;
  const base = {
    trainReturnPct: trainRet,
    testReturnPct: testRet,
    testBenchmarkReturnPct: test?.metrics.benchmarkReturnPct ?? null,
    testTradeCount: test?.metrics.tradeCount ?? 0,
    retentionRatio: null as number | null,
  };
  const signed = (v: number) => `${v >= 0 ? "+" : ""}${v.toFixed(1)}%`;

  if (!train || !test || trainRet === null || testRet === null) {
    return {
      ...base,
      verdict: "insufficient_data",
      headline: "Not enough history to split",
      detail: "Run at least 45 bars to get a train window and a held-out test window.",
    };
  }
  if (test.metrics.tradeCount < 2) {
    return {
      ...base,
      verdict: "insufficient_data",
      headline: "Too few trades in the test window",
      detail: `The held-out test (last ${test.barCount} bars) has ${test.metrics.tradeCount} trades. Add more bars to judge it.`,
    };
  }
  if (trainRet <= 0) {
    return {
      ...base,
      verdict: "no_edge",
      headline: "No edge in training",
      detail: `The rules made ${signed(trainRet)} on the training window, so there is nothing to carry forward yet.`,
    };
  }
  if (testRet <= 0) {
    const bench = base.testBenchmarkReturnPct;
    if (bench !== null && testRet > bench) {
      return {
        ...base,
        verdict: "weakens",
        headline: "Loses money out of sample",
        detail: `Training made ${signed(trainRet)}, the unseen test made ${signed(testRet)}. Buy and hold made ${signed(bench)} in the same window, so the rules cut the loss but did not keep the edge.`,
      };
    }
    return {
      ...base,
      verdict: "fails",
      headline: "Likely overfit",
      detail: `Training made ${signed(trainRet)}, the unseen test made ${signed(testRet)}${
        bench !== null ? ` (buy and hold: ${signed(bench)})` : ""
      }. The edge did not survive new data.`,
    };
  }

  const ratio = testRet / test.barCount / (trainRet / train.barCount);
  const retentionRatio = Math.round(ratio * 100) / 100;
  const kept =
    ratio >= 1 ? "matches or beats" : `keeps ${Math.round(ratio * 100)}% of`;
  if (ratio >= 0.5) {
    return {
      ...base,
      retentionRatio,
      verdict: "holds_up",
      headline: "Holds up out of sample",
      detail: `The unseen test ${kept} the training return per bar (${signed(trainRet)} train, ${signed(testRet)} test).`,
    };
  }
  return {
    ...base,
    retentionRatio,
    verdict: "weakens",
    headline: "Weakens out of sample",
    detail: `The unseen test only ${kept} the training return per bar (${signed(trainRet)} train, ${signed(testRet)} test). Treat the full result with caution.`,
  };
}

function computeMedian(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const raw =
    sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
  return round2(raw);
}

/** Evaluates whether untouched strategy rules generalize across an independent basket of markets. */
export function summarizeCrossMarketScan(
  rows: CrossMarketScanRow[]
): CrossMarketScanSummary {
  const testedCount = rows.length;
  const activeCount = rows.filter((r) => r.tradeCount > 0).length;
  const positiveCount = rows.filter((r) => r.tradeCount > 0 && r.totalReturnPct > 0).length;
  const beatBenchmarkCount = rows.filter(
    (r) => r.tradeCount > 0 && r.excessReturnPct !== null && r.excessReturnPct > 0
  ).length;
  const holdsUpCount = rows.filter((r) => r.overfitVerdict === "holds_up").length;
  const medianReturnPct = computeMedian(rows.map((r) => r.totalReturnPct));
  const excessValues = rows
    .map((r) => r.excessReturnPct)
    .filter((v): v is number => v !== null);
  const medianExcessReturnPct = computeMedian(excessValues);
  const signed = (v: number) => `${v >= 0 ? "+" : ""}${v.toFixed(1)}%`;

  if (testedCount < 3 || activeCount < 2) {
    return {
      verdict: "insufficient_data",
      headline: "Too few active markets",
      detail: `Only ${activeCount} of ${testedCount} scanned markets triggered trades. Widen bar history or loosen entry thresholds.`,
      testedCount,
      activeCount,
      positiveCount,
      beatBenchmarkCount,
      holdsUpCount,
      medianReturnPct,
      medianExcessReturnPct,
    };
  }

  const broadThreshold = Math.ceil(testedCount * 0.6);
  const halfThreshold = Math.ceil(testedCount * 0.5);
  const selectiveThreshold = Math.ceil(testedCount * 0.4);

  if (beatBenchmarkCount >= broadThreshold && positiveCount >= halfThreshold) {
    return {
      verdict: "broad_edge",
      headline: "Holds across markets",
      detail: `Untouched rules made money on ${positiveCount} of ${testedCount} markets and beat buy and hold on ${beatBenchmarkCount} of ${testedCount}${
        medianExcessReturnPct !== null ? ` (median excess ${signed(medianExcessReturnPct)})` : ""
      }.`,
      testedCount,
      activeCount,
      positiveCount,
      beatBenchmarkCount,
      holdsUpCount,
      medianReturnPct,
      medianExcessReturnPct,
    };
  }

  if (beatBenchmarkCount >= selectiveThreshold || positiveCount >= halfThreshold) {
    return {
      verdict: "selective",
      headline: "Regime selective",
      detail: `Profitable on ${positiveCount} of ${testedCount} markets and beat buy and hold on ${beatBenchmarkCount} of ${testedCount}. Edge depends on market volatility and trend structure.`,
      testedCount,
      activeCount,
      positiveCount,
      beatBenchmarkCount,
      holdsUpCount,
      medianReturnPct,
      medianExcessReturnPct,
    };
  }

  return {
    verdict: "single_chart",
    headline: "Likely fit to one chart",
    detail: `Only beat buy and hold on ${beatBenchmarkCount} of ${testedCount} markets (profitable on ${positiveCount} of ${testedCount}). Rules that win on one ticker do not carry across the basket.`,
    testedCount,
    activeCount,
    positiveCount,
    beatBenchmarkCount,
    holdsUpCount,
    medianReturnPct,
    medianExcessReturnPct,
  };
}

/** Sweeps per-fill fee and slippage from 0 to 100 bps and locates the exact breakeven cost ceiling. */
export function assessExecutionStress(params: {
  strategy: StrategyDefinition;
  candles: NormalizedCandle[];
  benchmarkCandles?: NormalizedCandle[];
  assetType: "crypto" | "equity" | "etf" | "stock_token";
  symbol?: string;
}): ExecutionStressCheck {
  const symbol = params.symbol ?? params.strategy.assets[0] ?? "ASSET";
  validateChronologicalCandles(params.candles);

  const precomputedIndicators = new Map<string, Array<number | null>>();
  for (const ind of params.strategy.indicators) {
    precomputedIndicators.set(ind.id, computeIndicatorSeries(params.candles, ind));
  }
  const precomputedAtr =
    params.strategy.positionSizing.mode === "volatility_target"
      ? calculateATR(params.candles, 14)
      : null;

  const evalAtBps = (perSideBps: number) => {
    const cloned: StrategyDefinition = {
      ...params.strategy,
      riskAssumptions: {
        ...params.strategy.riskAssumptions,
        feeBps: perSideBps / 2,
        slippageBps: perSideBps / 2,
      },
    };
    return executeBacktestSlice({
      strategy: cloned,
      candles: params.candles,
      benchmarkCandles: params.benchmarkCandles,
      assetType: params.assetType,
      symbol,
      precomputedIndicators,
      precomputedAtr,
      skipOverlays: true,
    });
  };

  const configuredPerSideBps = round2(
    params.strategy.riskAssumptions.feeBps + params.strategy.riskAssumptions.slippageBps
  );

  const rawPoints = DEFAULT_EXECUTION_STRESS_BPS.map((bps) => ({
    bps,
    out: evalAtBps(bps),
  }));
  const zeroOut = rawPoints[0]!.out;
  const zeroCostReturnPct = zeroOut.metrics.totalReturnPct;
  const tradeCount = zeroOut.metrics.tradeCount;

  const curve: ExecutionStressPoint[] = rawPoints.map(({ bps, out }) => ({
    perSideBps: bps,
    roundTripPct: round2((bps * 2) / 100),
    totalReturnPct: out.metrics.totalReturnPct,
    finalEquity: out.metrics.finalEquity,
    maxDrawdownPct: out.metrics.maxDrawdownPct,
    sharpeRatio: out.metrics.sharpeRatio,
    frictionDragPct: round2(zeroCostReturnPct - out.metrics.totalReturnPct),
  }));

  const signed = (v: number) => `${v >= 0 ? "+" : ""}${v.toFixed(1)}%`;

  if (tradeCount === 0) {
    return {
      verdict: "no_trades",
      headline: "Zero trades triggered",
      detail: "No entries fired on this window, so fee and slippage drag is zero.",
      configuredPerSideBps,
      tradeCount: 0,
      breakevenPerSideBps: null,
      breakevenCapped: false,
      zeroCostReturnPct,
      curve,
    };
  }

  if (zeroCostReturnPct <= 0) {
    return {
      verdict: "unprofitable",
      headline: "Negative before fees",
      detail: `Already loses ${signed(zeroCostReturnPct)} at 0 bps across ${tradeCount} trades before any fee or slippage.`,
      configuredPerSideBps,
      tradeCount,
      breakevenPerSideBps: 0,
      breakevenCapped: false,
      zeroCostReturnPct,
      curve,
    };
  }

  const maxSearchBps = 250;
  const atCap = evalAtBps(maxSearchBps).metrics.totalReturnPct;
  let breakevenPerSideBps = maxSearchBps;
  let breakevenCapped = true;

  if (atCap <= 0) {
    breakevenCapped = false;
    let lo = 0;
    let hi = maxSearchBps;
    while (hi - lo > 1) {
      const mid = Math.floor((lo + hi) / 2);
      if (evalAtBps(mid).metrics.totalReturnPct > 0) {
        lo = mid;
      } else {
        hi = mid;
      }
    }
    breakevenPerSideBps = lo;
  }

  const at50 = curve.find((p) => p.perSideBps === 50)?.totalReturnPct ?? 0;

  if (breakevenPerSideBps < 20) {
    return {
      verdict: "fragile",
      headline: "Eaten by fees",
      detail: `Makes ${signed(zeroCostReturnPct)} at 0 bps across ${tradeCount} trades, then turns negative past ${breakevenPerSideBps} bps per fill (${((breakevenPerSideBps * 2) / 100).toFixed(2)}% round trip).`,
      configuredPerSideBps,
      tradeCount,
      breakevenPerSideBps,
      breakevenCapped,
      zeroCostReturnPct,
      curve,
    };
  }

  if (breakevenPerSideBps < 50) {
    return {
      verdict: "tight_books_only",
      headline: "Tight spreads only",
      detail: `Holds up on tight order books up to ${breakevenPerSideBps} bps per fill, then flips to ${signed(at50)} at 50 bps swap friction.`,
      configuredPerSideBps,
      tradeCount,
      breakevenPerSideBps,
      breakevenCapped,
      zeroCostReturnPct,
      curve,
    };
  }

  return {
    verdict: "resilient",
    headline: "Survives real friction",
    detail: `Stays profitable at 50 bps per fill (${signed(at50)}) with a ${breakevenCapped ? "250+" : breakevenPerSideBps} bps breakeven ceiling across ${tradeCount} trades.`,
    configuredPerSideBps,
    tradeCount,
    breakevenPerSideBps,
    breakevenCapped,
    zeroCostReturnPct,
    curve,
  };
}

/**
 * Attributes geometric strategy and asset returns across Bull, Sideways, and Bear phases
 * classified by trailing 20-bar underlying price changes.
 */
export function assessRegimeAttribution(params: {
  candles: NormalizedCandle[];
  timeframe: Timeframe;
  equityCurve: EquityPoint[];
  trades: TradeRecord[];
  totalReturnPct: number;
}): RegimeAttributionCheck {
  const lookbackBars = 20;
  const thresh =
    params.timeframe === "1d" ? 0.05 : params.timeframe === "4h" ? 0.03 : 0.02;
  const thresholdPct = round2(thresh * 100);

  const barCount: Record<MarketRegimePhase, number> = { bull: 0, sideways: 0, bear: 0 };
  const stratLogSum: Record<MarketRegimePhase, number> = { bull: 0, sideways: 0, bear: 0 };
  const benchLogSum: Record<MarketRegimePhase, number> = { bull: 0, sideways: 0, bear: 0 };
  const closedTrades: Record<MarketRegimePhase, number> = { bull: 0, sideways: 0, bear: 0 };
  const regimeByTimestamp = new Map<string, MarketRegimePhase>();

  for (let i = 1; i < params.candles.length; i++) {
    const lbIdx = Math.max(0, i - lookbackBars);
    const baseClose = params.candles[lbIdx]!.close;
    const currClose = params.candles[i]!.close;
    const assetRet = baseClose > 0 ? (currClose - baseClose) / baseClose : 0;

    let phase: MarketRegimePhase = "sideways";
    if (assetRet > thresh) phase = "bull";
    else if (assetRet < -thresh) phase = "bear";

    barCount[phase] += 1;
    regimeByTimestamp.set(params.candles[i]!.timestamp, phase);

    const prevEq = params.equityCurve[i - 1]?.equity ?? 0;
    const currEq = params.equityCurve[i]?.equity ?? 0;
    if (prevEq > 0 && currEq > 0) {
      stratLogSum[phase] += Math.log(currEq / prevEq);
    }

    const prevBench = params.equityCurve[i - 1]?.benchmarkEquity ?? null;
    const currBench = params.equityCurve[i]?.benchmarkEquity ?? null;
    if (prevBench !== null && currBench !== null && prevBench > 0 && currBench > 0) {
      benchLogSum[phase] += Math.log(currBench / prevBench);
    } else if (params.candles[i - 1]!.close > 0 && currClose > 0) {
      benchLogSum[phase] += Math.log(currClose / params.candles[i - 1]!.close);
    }
  }

  for (const trade of params.trades) {
    const exitPhase = regimeByTimestamp.get(trade.exitTime) ?? "sideways";
    closedTrades[exitPhase] += 1;
  }

  const totalClassified = Math.max(1, params.candles.length - 1);
  const toPct = (logSum: number): number => {
    const raw = round2((Math.exp(logSum) - 1) * 100);
    return Object.is(raw, -0) ? 0 : raw;
  };

  const phases: Array<{ regime: MarketRegimePhase; label: string }> = [
    { regime: "bull", label: "Bull" },
    { regime: "sideways", label: "Sideways" },
    { regime: "bear", label: "Bear" },
  ];

  const buckets: RegimeBucketSummary[] = phases.map(({ regime, label }) => {
    const stratPct = toPct(stratLogSum[regime]);
    const benchPct = toPct(benchLogSum[regime]);
    const excessRaw = round2(stratPct - benchPct);
    return {
      regime,
      label,
      barCount: barCount[regime],
      barSharePct: round2((barCount[regime] / totalClassified) * 100),
      strategyReturnPct: stratPct,
      benchmarkReturnPct: benchPct,
      excessReturnPct: Object.is(excessRaw, -0) ? 0 : excessRaw,
      closedTrades: closedTrades[regime],
    };
  });

  const bull = buckets[0]!;
  const sideways = buckets[1]!;
  const bear = buckets[2]!;
  const signed = (v: number) => `${v >= 0 ? "+" : ""}${v.toFixed(1)}%`;

  if (params.trades.length === 0) {
    return {
      verdict: "no_trades",
      headline: "No trades executed",
      detail: "Strategy stayed flat in cash across bull, sideways, and bear market phases.",
      lookbackBars,
      thresholdPct,
      buckets,
    };
  }

  if (params.totalReturnPct <= 0) {
    return {
      verdict: "unprofitable",
      headline: "Net unprofitable across regimes",
      detail: `Finishes at ${signed(params.totalReturnPct)} overall (${signed(bull.strategyReturnPct)} bull, ${signed(sideways.strategyReturnPct)} sideways, ${signed(bear.strategyReturnPct)} bear).`,
      lookbackBars,
      thresholdPct,
      buckets,
    };
  }

  if (
    sideways.barCount > 0 &&
    sideways.strategyReturnPct > 0 &&
    sideways.strategyReturnPct > bull.strategyReturnPct &&
    (bull.strategyReturnPct <= 0 || sideways.strategyReturnPct >= bull.strategyReturnPct * 1.25)
  ) {
    return {
      verdict: "chop_specialist",
      headline: "Thrives in sideways chop",
      detail: `Earns ${signed(sideways.strategyReturnPct)} during range-bound phases (${sideways.barSharePct.toFixed(0)}% of bars), vs ${signed(bull.strategyReturnPct)} bull and ${signed(bear.strategyReturnPct)} bear.`,
      lookbackBars,
      thresholdPct,
      buckets,
    };
  }

  if (buckets.every((b) => b.barCount === 0 || b.strategyReturnPct >= 0)) {
    return {
      verdict: "all_weather",
      headline: "All-weather edge",
      detail: `Compounds or preserves capital across every active market phase (${signed(bull.strategyReturnPct)} bull, ${signed(sideways.strategyReturnPct)} sideways, ${signed(bear.strategyReturnPct)} bear).`,
      lookbackBars,
      thresholdPct,
      buckets,
    };
  }

  if (
    sideways.barCount > 0 &&
    sideways.strategyReturnPct < -1 &&
    sideways.strategyReturnPct <= bear.strategyReturnPct
  ) {
    return {
      verdict: "chop_bleeder",
      headline: "Chop bleeder: whipsawed in ranges",
      detail: `Captures ${signed(bull.strategyReturnPct)} in bull trends and ${signed(bear.strategyReturnPct)} in bear phases, but gives back ${signed(sideways.strategyReturnPct)} in sideways chop.`,
      lookbackBars,
      thresholdPct,
      buckets,
    };
  }

  return {
    verdict: "bull_dependent",
    headline:
      sideways.strategyReturnPct < -0.5
        ? "Bull-dependent: bleeds in chop"
        : "Bull-dependent: relies on uptrends",
    detail: `Generates ${signed(bull.strategyReturnPct)} in bull phases (${bull.barSharePct.toFixed(0)}% of bars), vs ${signed(sideways.strategyReturnPct)} in sideways chop and ${signed(bear.strategyReturnPct)} in bear phases.`,
    lookbackBars,
    thresholdPct,
    buckets,
  };
}

/**
 * Evaluates parameter cliff sensitivity across -20%, -10%, Base, +10%, and +20%
 * shifts in indicator lookback periods to distinguish broad plateaus from fragile spikes.
 */
export function assessParameterStability(params: {
  strategy: StrategyDefinition;
  candles: NormalizedCandle[];
  benchmarkCandles?: NormalizedCandle[];
  assetType: "crypto" | "equity" | "etf" | "stock_token";
  symbol?: string;
  baseMetrics?: PerformanceMetrics;
}): ParameterCliffCheck {
  const symbol = params.symbol ?? params.strategy.assets[0] ?? "ASSET";
  const referencedIds = new Set<string>();
  for (const rule of [
    ...params.strategy.entryConditions.rules,
    ...params.strategy.exitConditions.rules,
  ]) {
    if (rule.left.kind === "indicator") referencedIds.add(rule.left.indicatorId);
    if (rule.right.kind === "indicator") referencedIds.add(rule.right.indicatorId);
  }

  const tunableIndicators = params.strategy.indicators.filter(
    (ind) =>
      referencedIds.has(ind.id) &&
      (ind.type === "MACD" ||
        ind.fastPeriod !== undefined ||
        ind.slowPeriod !== undefined ||
        !(ind.type === "Volume" && ind.period <= 1))
  );

  const precomputedAtr =
    params.strategy.positionSizing.mode === "volatility_target"
      ? calculateATR(params.candles, 14)
      : undefined;

  const baseMetrics =
    params.baseMetrics ??
    executeBacktestSlice({
      strategy: params.strategy,
      candles: params.candles,
      benchmarkCandles: params.benchmarkCandles,
      assetType: params.assetType,
      symbol,
      precomputedAtr,
      skipOverlays: true,
    }).metrics;

  const stepLabel = (s: number): string => {
    const pct = Math.round(s * 100);
    if (pct === 0) return "Base";
    return `${pct > 0 ? "+" : ""}${pct}%`;
  };

  if (tunableIndicators.length === 0) {
    const flatSteps: ParameterCliffStep[] = DEFAULT_PARAMETER_CLIFF_SHIFTS.map((s) => ({
      shiftRatio: s,
      shiftPct: Math.round(s * 100),
      label: stepLabel(s),
      totalReturnPct: baseMetrics.totalReturnPct,
      maxDrawdownPct: baseMetrics.maxDrawdownPct,
      sharpeRatio: baseMetrics.sharpeRatio,
      tradeCount: baseMetrics.tradeCount,
      periodSummary: "n/a",
    }));
    return {
      verdict: "no_params",
      headline: "No indicator periods to shift",
      detail: "Entry and exit rules do not depend on tunable indicator lookback periods.",
      baseReturnPct: baseMetrics.totalReturnPct,
      minReturnPct: baseMetrics.totalReturnPct,
      maxReturnPct: baseMetrics.totalReturnPct,
      retentionPct: null,
      steps: flatSteps,
    };
  }

  const steps: ParameterCliffStep[] = DEFAULT_PARAMETER_CLIFF_SHIFTS.map((s) => {
    const shiftPct = Math.round(s * 100);
    const summaryTokens: string[] = [];

    const scaledIndicators = params.strategy.indicators.map((ind) => {
      const next = { ...ind };
      if (ind.type === "MACD" || ind.fastPeriod !== undefined || ind.slowPeriod !== undefined) {
        const baseFast = ind.fastPeriod ?? 12;
        const baseSlow = ind.slowPeriod ?? 26;
        const scaledFast = Math.min(250, Math.max(2, Math.round(baseFast * (1 + s))));
        const scaledSlow = Math.min(500, Math.max(scaledFast + 1, Math.round(baseSlow * (1 + s))));
        next.fastPeriod = scaledFast;
        next.slowPeriod = scaledSlow;
        if (ind.signalPeriod !== undefined) {
          next.signalPeriod = Math.min(100, Math.max(2, Math.round(ind.signalPeriod * (1 + s))));
        }
        if (ind.period >= 2) {
          next.period = Math.min(500, Math.max(2, Math.round(ind.period * (1 + s))));
        }
        if (referencedIds.has(ind.id) && summaryTokens.length < 3) {
          summaryTokens.push(`${scaledFast}/${scaledSlow}`);
        }
      } else if (!(ind.type === "Volume" && ind.period <= 1)) {
        const scaledPeriod = Math.min(500, Math.max(2, Math.round(ind.period * (1 + s))));
        next.period = scaledPeriod;
        if (referencedIds.has(ind.id) && summaryTokens.length < 3) {
          summaryTokens.push(`${scaledPeriod}`);
        }
      }
      return next;
    });

    const m =
      shiftPct === 0
        ? baseMetrics
        : executeBacktestSlice({
            strategy: {
              ...params.strategy,
              indicators: scaledIndicators,
            },
            candles: params.candles,
            benchmarkCandles: params.benchmarkCandles,
            assetType: params.assetType,
            symbol,
            precomputedAtr,
            skipOverlays: true,
          }).metrics;

    return {
      shiftRatio: s,
      shiftPct,
      label: stepLabel(s),
      totalReturnPct: m.totalReturnPct,
      maxDrawdownPct: m.maxDrawdownPct,
      sharpeRatio: m.sharpeRatio,
      tradeCount: m.tradeCount,
      periodSummary: summaryTokens.join(" · "),
    };
  });

  const baseReturnPct = baseMetrics.totalReturnPct;
  const minReturnPct = round2(Math.min(...steps.map((st) => st.totalReturnPct)));
  const maxReturnPct = round2(Math.max(...steps.map((st) => st.totalReturnPct)));
  const signed = (v: number) => `${v >= 0 ? "+" : ""}${v.toFixed(1)}%`;

  if (baseReturnPct <= 0) {
    return {
      verdict: "unprofitable",
      headline: "Base setup is unprofitable",
      detail: `Base periods return ${signed(baseReturnPct)} (neighbor span ${signed(minReturnPct)} to ${signed(maxReturnPct)} across -20% to +20% shifts).`,
      baseReturnPct,
      minReturnPct,
      maxReturnPct,
      retentionPct: null,
      steps,
    };
  }

  const retentionRatio = minReturnPct / baseReturnPct;
  const retentionPct = round2(retentionRatio * 100);

  if (steps.every((st) => st.totalReturnPct >= 0) && minReturnPct >= baseReturnPct * 0.5) {
    return {
      verdict: "stable_plateau",
      headline: "Broad parameter plateau",
      detail: `All 5 period settings (-20% to +20%) stay profitable and keep at least ${Math.round(retentionPct)}% of the ${signed(baseReturnPct)} base gain (floor ${signed(minReturnPct)}).`,
      baseReturnPct,
      minReturnPct,
      maxReturnPct,
      retentionPct,
      steps,
    };
  }

  if (minReturnPct < 0 || minReturnPct < baseReturnPct * 0.25) {
    return {
      verdict: "fragile_spike",
      headline: "Fragile parameter spike",
      detail:
        minReturnPct < 0
          ? `Base periods return ${signed(baseReturnPct)}, but shifting indicator windows by 10% to 20% flips performance to ${signed(minReturnPct)}, signaling narrow curve-fitting.`
          : `Base periods return ${signed(baseReturnPct)}, but neighbor shifts lose over 75% of the edge (down to ${signed(minReturnPct)}).`,
      baseReturnPct,
      minReturnPct,
      maxReturnPct,
      retentionPct,
      steps,
    };
  }

  return {
    verdict: "moderate_drift",
    headline: "Moderate neighbor drift",
    detail: `Stays positive across all -20% to +20% period shifts, though the weakest neighbor eases to ${signed(minReturnPct)} vs ${signed(baseReturnPct)} at base.`,
    baseReturnPct,
    minReturnPct,
    maxReturnPct,
    retentionPct,
    steps,
  };
}

/**
 * Strips the single largest and top 3 winning closed trades from net profit to detect
 * strategies whose entire historical edge came from one or two lucky outlier trades.
 */
export function assessOutlierDependency(
  trades: TradeRecord[],
  initialCapital: number,
  totalReturnPct: number
): OutlierDependencyCheck {
  const safeInitial = initialCapital > 0 ? initialCapital : 10_000;
  const cleanZero = (n: number): number => (Object.is(n, -0) ? 0 : n);
  const baseReturnPct = cleanZero(round2(totalReturnPct));
  const finalEquity = safeInitial * (1 + totalReturnPct / 100);

  const sorted = [...trades].sort((a, b) => b.netPnl - a.netPnl);
  const best1 = sorted[0] ?? null;
  const best1PosPnl = best1 ? Math.max(0, best1.netPnl) : 0;
  const sumTop3PosPnl = sorted.slice(0, 3).reduce((sum, t) => sum + Math.max(0, t.netPnl), 0);

  const exTop1ReturnPct = cleanZero(
    round2(((finalEquity - best1PosPnl - safeInitial) / safeInitial) * 100)
  );
  const exTop3ReturnPct = cleanZero(
    round2(((finalEquity - sumTop3PosPnl - safeInitial) / safeInitial) * 100)
  );

  const bestTradeSymbol = best1 ? best1.symbol : null;
  const bestTradeReturnPct = best1 ? cleanZero(round2(best1.netReturnPct)) : null;
  const bestTradeNetPnl = best1 ? cleanZero(round2(best1.netPnl)) : null;

  const netProfitDollars = finalEquity - safeInitial;
  const topTradeShareOfProfitPct =
    totalReturnPct > 0 && netProfitDollars > 0 && best1 && best1.netPnl > 0
      ? cleanZero(round2((best1.netPnl / netProfitDollars) * 100))
      : null;

  const signed = (v: number) => `${v >= 0 ? "+" : ""}${v.toFixed(1)}%`;

  if (trades.length < 4) {
    return {
      verdict: "low_sample",
      headline: trades.length === 0 ? "No trades executed" : "Too few trades for outlier check",
      detail:
        trades.length === 0
          ? "Strategy stayed in cash, so there are no closed trades to strip."
          : `Only ${trades.length} closed ${trades.length === 1 ? "trade" : "trades"} recorded; at least 4 closed trades are required to judge outlier dependence.`,
      tradeCount: trades.length,
      baseReturnPct,
      exTop1ReturnPct,
      exTop3ReturnPct,
      bestTradeSymbol,
      bestTradeReturnPct,
      bestTradeNetPnl,
      topTradeShareOfProfitPct,
    };
  }

  if (totalReturnPct <= 0) {
    return {
      verdict: "unprofitable",
      headline: "Net unprofitable before stripping winners",
      detail: `Finishes at ${signed(baseReturnPct)} across ${trades.length} trades (${signed(exTop1ReturnPct)} without the top trade).`,
      tradeCount: trades.length,
      baseReturnPct,
      exTop1ReturnPct,
      exTop3ReturnPct,
      bestTradeSymbol,
      bestTradeReturnPct,
      bestTradeNetPnl,
      topTradeShareOfProfitPct: null,
    };
  }

  if (exTop1ReturnPct < 0) {
    return {
      verdict: "one_trade_wonder",
      headline: "One-trade wonder: negative without best trade",
      detail: `Returns ${signed(baseReturnPct)} across ${trades.length} trades, but removing the single best trade (${signed(bestTradeReturnPct ?? 0)}) flips total return to ${signed(exTop1ReturnPct)}.`,
      tradeCount: trades.length,
      baseReturnPct,
      exTop1ReturnPct,
      exTop3ReturnPct,
      bestTradeSymbol,
      bestTradeReturnPct,
      bestTradeNetPnl,
      topTradeShareOfProfitPct,
    };
  }

  if (exTop3ReturnPct >= 0 && exTop3ReturnPct >= baseReturnPct * 0.25) {
    return {
      verdict: "repeatable_edge",
      headline: "Repeatable edge: holds without top 3 trades",
      detail: `Keeps ${signed(exTop1ReturnPct)} without the best trade and ${signed(exTop3ReturnPct)} without the top 3 winners across ${trades.length} closed trades.`,
      tradeCount: trades.length,
      baseReturnPct,
      exTop1ReturnPct,
      exTop3ReturnPct,
      bestTradeSymbol,
      bestTradeReturnPct,
      bestTradeNetPnl,
      topTradeShareOfProfitPct,
    };
  }

  return {
    verdict: "top_heavy",
    headline: "Top-heavy: relies on top 3 winners",
    detail: `Survives removing the single best trade (${signed(exTop1ReturnPct)}), but stripping the top 3 winners pulls return to ${signed(exTop3ReturnPct)} vs ${signed(baseReturnPct)} base.`,
    tradeCount: trades.length,
    baseReturnPct,
    exTop1ReturnPct,
    exTop3ReturnPct,
    bestTradeSymbol,
    bestTradeReturnPct,
    bestTradeNetPnl,
    topTradeShareOfProfitPct,
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round4(n: number): number {
  return Math.round(n * 10_000) / 10_000;
}

function round6(n: number): number {
  return Math.round(n * 1_000_000) / 1_000_000;
}
