import { describe, expect, it } from "vitest";
import { createStarterStrategy, type StrategyDefinition } from "@girnt/strategy-schema";
import {
  analyzeHypotheticalPortfolio,
  assessOutlierDependency,
  assessOverfit,
  assessParameterStability,
  assessRegimeAttribution,
  computeIndicatorSeries,
  countValidParameterCombinations,
  runBacktest,
  runMonteCarloSimulation,
  runStrategyOptimization,
  summarizeCrossMarketScan,
  validateAndDecomposeCorrelation,
  validateChronologicalCandles,
  type EquityPoint,
  type NormalizedCandle,
  type TradeRecord,
} from "@girnt/quant-engine";

function makeDeterministicCandles(count: number, basePrice = 100): NormalizedCandle[] {
  const startUnix = 1_700_000_000;
  const candles: NormalizedCandle[] = [];
  for (let i = 0; i < count; i++) {
    const wave = Math.sin(i / 6) * 12 + i * 0.45;
    const open = Number((basePrice + wave).toFixed(4));
    const close = Number((open + Math.cos(i / 4) * 3.2).toFixed(4));
    const high = Number((Math.max(open, close) + 2.5).toFixed(4));
    const low = Number((Math.min(open, close) - 2.5).toFixed(4));
    const ts = startUnix + i * 86_400;
    candles.push({
      timestamp: new Date(ts * 1000).toISOString(),
      unixSeconds: ts,
      open,
      high,
      low,
      close,
      volume: 1000 + i * 25,
    });
  }
  return candles;
}

describe("@girnt/quant-engine", () => {
  it("computes causal indicators (SMA, EMA, RSI, MACD, BollingerBands, ATR, Momentum, Volume)", () => {
    const candles = makeDeterministicCandles(60);
    const sma10 = computeIndicatorSeries(candles, {
      id: "sma10",
      type: "SMA",
      source: "close",
      period: 10,
      outputComponent: "value",
    });
    expect(sma10.slice(0, 9).every((v) => v === null)).toBe(true);
    const expectedFirstSma = candles.slice(0, 10).reduce((s, c) => s + c.close, 0) / 10;
    expect(sma10[9]).toBeCloseTo(expectedFirstSma, 6);

    const rsi14 = computeIndicatorSeries(candles, {
      id: "rsi14",
      type: "RSI",
      source: "close",
      period: 14,
      outputComponent: "value",
    });
    expect(rsi14[13]).toBeNull();
    expect(rsi14[20]).not.toBeNull();
    expect(rsi14[20]!).toBeGreaterThanOrEqual(0);
    expect(rsi14[20]!).toBeLessThanOrEqual(100);

    const bbUpper = computeIndicatorSeries(candles, {
      id: "bb_u",
      type: "BollingerBands",
      source: "close",
      period: 20,
      stdDev: 2,
      outputComponent: "upper",
    });
    const bbLower = computeIndicatorSeries(candles, {
      id: "bb_l",
      type: "BollingerBands",
      source: "close",
      period: 20,
      stdDev: 2,
      outputComponent: "lower",
    });
    expect(bbUpper[25]!).toBeGreaterThan(bbLower[25]!);
  });

  it("rejects out-of-order or duplicate historical candles", () => {
    const candles = makeDeterministicCandles(20);
    const swapped = [...candles];
    const tmp = swapped[5]!;
    swapped[5] = swapped[6]!;
    swapped[6] = tmp;
    expect(() => validateChronologicalCandles(swapped)).toThrow(/chronological/i);
  });

  it("prevents look-ahead bias by executing signal strictly on next bar open and deducting fees + slippage", async () => {
    const candles = makeDeterministicCandles(80);
    const strategy: StrategyDefinition = {
      ...createStarterStrategy("BTC/USD"),
      indicators: [
        { id: "sma_fast", type: "SMA", source: "close", period: 3, outputComponent: "value" },
        { id: "sma_slow", type: "SMA", source: "close", period: 8, outputComponent: "value" },
      ],
      entryConditions: {
        logicalOperator: "AND",
        rules: [
          {
            id: "entry_1",
            left: { kind: "indicator", indicatorId: "sma_fast" },
            operator: "crosses_above",
            right: { kind: "indicator", indicatorId: "sma_slow" },
          },
        ],
      },
      exitConditions: {
        logicalOperator: "AND",
        rules: [
          {
            id: "exit_1",
            left: { kind: "indicator", indicatorId: "sma_fast" },
            operator: "crosses_below",
            right: { kind: "indicator", indicatorId: "sma_slow" },
          },
        ],
      },
      stopLossPct: null,
      takeProfitPct: null,
      riskAssumptions: {
        initialCapital: 10_000,
        feeBps: 20,
        slippageBps: 10,
        executionTiming: "next_open",
        intrabarConflictRule: "stop_loss_first",
        benchmarkSymbol: "BTC/USD",
      },
    };

    const res = await runBacktest({
      strategy,
      candles,
      assetType: "crypto",
      symbol: "BTC/USD",
    });

    expect(res.trades.length).toBeGreaterThan(0);
    const firstTrade = res.trades[0]!;
    const firstBuySignal = res.signals.find((s) => s.side === "buy")!;

    /* Signal bar timestamp is strictly earlier than trade execution bar timestamp */
    expect(new Date(firstTrade.entrySignalTime).getTime()).toBeLessThan(
      new Date(firstTrade.entryTime).getTime()
    );
    expect(firstBuySignal.timestamp).toBe(firstTrade.entryTime);

    /* Slippage increases buy entry price above raw bar open */
    const execBar = candles.find((c) => c.timestamp === firstTrade.entryTime)!;
    expect(firstTrade.entryPrice).toBeCloseTo(execBar.open * 1.001, 3);
    expect(res.metrics.totalFeesPaid).toBeGreaterThan(0);
    expect(res.splits.map((s) => s.split)).toEqual(["full", "train", "validation", "test"]);
  });

  it("warms test splits up on earlier bars and scores only inside the window", async () => {
    const candles = makeDeterministicCandles(200);
    const strategy: StrategyDefinition = {
      ...createStarterStrategy("BTC/USD"),
      indicators: [
        { id: "sma_slow", type: "SMA", source: "close", period: 60, outputComponent: "value" },
      ],
      entryConditions: {
        logicalOperator: "AND",
        rules: [
          {
            id: "above_slow",
            left: { kind: "price", field: "close" },
            operator: "gt",
            right: { kind: "indicator", indicatorId: "sma_slow" },
          },
        ],
      },
      exitConditions: {
        logicalOperator: "AND",
        rules: [
          {
            id: "below_slow",
            left: { kind: "price", field: "close" },
            operator: "lt",
            right: { kind: "indicator", indicatorId: "sma_slow" },
          },
        ],
      },
    };

    const bt = await runBacktest({ strategy, candles, assetType: "crypto", symbol: "BTC/USD" });
    const test = bt.splits.find((s) => s.split === "test")!;
    expect(test.barCount).toBe(40);
    expect(test.warmupBars).toBe(160);
    expect(test.startTime).toBe(candles[160]!.timestamp);
    expect(test.metrics.tradeCount).toBeGreaterThan(0);
    const testFirst = candles[160]!;
    const testLast = candles[199]!;
    expect(test.metrics.benchmarkReturnPct).toBeCloseTo(
      ((testLast.close - testFirst.close) / testFirst.close) * 100,
      1
    );
    expect(bt.overfitCheck).toBeDefined();
    expect(["holds_up", "weakens", "fails", "no_edge", "insufficient_data"]).toContain(
      bt.overfitCheck!.verdict
    );
  });

  it("flags a strategy that wins in training and loses on the held-out test as likely overfit", () => {
    const metrics = (ret: number, trades: number) =>
      ({ totalReturnPct: ret, tradeCount: trades, benchmarkReturnPct: -5 }) as never;
    const check = assessOverfit([
      { split: "train", startTime: "", endTime: "", barCount: 120, metrics: metrics(30, 12) },
      { split: "test", startTime: "", endTime: "", barCount: 40, metrics: metrics(-8, 4) },
    ]);
    expect(check.verdict).toBe("fails");
    expect(check.headline).toBe("Likely overfit");

    const ok = assessOverfit([
      { split: "train", startTime: "", endTime: "", barCount: 120, metrics: metrics(30, 12) },
      { split: "test", startTime: "", endTime: "", barCount: 40, metrics: metrics(8, 4) },
    ]);
    expect(ok.verdict).toBe("holds_up");
    expect(ok.retentionRatio).toBe(0.8);
  });

  it("summarizes cross-market scans into broad_edge, selective, and single_chart verdicts", () => {
    const mkRow = (symbol: string, ret: number, bench: number, oos: "holds_up" | "fails") => ({
      symbol,
      assetType: "stock_token" as const,
      barCount: 250,
      totalReturnPct: ret,
      benchmarkReturnPct: bench,
      excessReturnPct: Number((ret - bench).toFixed(2)),
      maxDrawdownPct: 12,
      sharpeRatio: 1.1,
      tradeCount: 8,
      winRatePct: 55,
      overfitVerdict: oos,
      overfitHeadline: oos === "holds_up" ? "Holds up out of sample" : "Likely overfit",
    });

    const broad = summarizeCrossMarketScan([
      mkRow("NVDA", 24, 10, "holds_up"),
      mkRow("TSLA", 18, 5, "holds_up"),
      mkRow("AMD", 15, 8, "holds_up"),
      mkRow("SPY", 9, 6, "holds_up"),
      mkRow("COIN", -4, -12, "fails"),
    ]);
    expect(broad.verdict).toBe("broad_edge");
    expect(broad.beatBenchmarkCount).toBe(5);
    expect(broad.positiveCount).toBe(4);

    const single = summarizeCrossMarketScan([
      mkRow("HOOD", 95, 20, "holds_up"),
      mkRow("NVDA", -8, 12, "fails"),
      mkRow("TSLA", -14, 6, "fails"),
      mkRow("AMD", -5, 4, "fails"),
      mkRow("SPY", -2, 8, "fails"),
    ]);
    expect(single.verdict).toBe("single_chart");
    expect(single.beatBenchmarkCount).toBe(1);
  });

  it("applies conservative stop-loss priority when both stop-loss and take-profit breach intrabar", async () => {
    const candles = makeDeterministicCandles(25, 100);
    candles[5] = {
      ...candles[5]!,
      open: 100,
      high: 130,
      low: 80,
      close: 120,
    };

    const strategy: StrategyDefinition = {
      ...createStarterStrategy("BTC/USD"),
      indicators: [{ id: "sma_2", type: "SMA", source: "close", period: 2, outputComponent: "value" }],
      entryConditions: {
        logicalOperator: "AND",
        rules: [
          {
            id: "always_enter",
            left: { kind: "price", field: "close" },
            operator: "gt",
            right: { kind: "constant", value: 1 },
          },
        ],
      },
      exitConditions: {
        logicalOperator: "AND",
        rules: [
          {
            id: "never_rule_exit",
            left: { kind: "price", field: "close" },
            operator: "lt",
            right: { kind: "constant", value: 0 },
          },
        ],
      },
      stopLossPct: 0.05,
      takeProfitPct: 0.1,
      riskAssumptions: {
        initialCapital: 10_000,
        feeBps: 0,
        slippageBps: 0,
        executionTiming: "next_open",
        intrabarConflictRule: "stop_loss_first",
        benchmarkSymbol: "BTC/USD",
      },
    };

    const bt = await runBacktest({
      strategy,
      candles,
      assetType: "crypto",
      symbol: "BTC/USD",
    });

    const bar5Trade = bt.trades.find((t) => t.entryTime === candles[5]!.timestamp);
    expect(bar5Trade).toBeDefined();
    expect(bar5Trade!.exitReason).toBe("stop_loss");
  });

  it("optimizes parameter grids while filtering invalid fast>=slow combinations and preserving OOS separation", () => {
    const candles = makeDeterministicCandles(120);
    const base = createStarterStrategy("BTC/USD");
    const ranges: StrategyDefinition["parameterRanges"] = [
      {
        id: "r_fast",
        label: "Fast EMA",
        target: "indicator",
        refId: "ema_fast",
        paramKey: "period",
        min: 10,
        max: 20,
        step: 10,
      },
      {
        id: "r_slow",
        label: "Slow EMA",
        target: "indicator",
        refId: "ema_slow",
        paramKey: "period",
        min: 15,
        max: 25,
        step: 10,
      },
    ];
    const strategy = { ...base, parameterRanges: ranges };

    /* Combinations: (10,15) valid, (10,25) valid, (20,15) INVALID, (20,25) valid => 3 valid */
    const comboCheck = countValidParameterCombinations(strategy, ranges);
    expect(comboCheck.totalCartesian).toBe(4);
    expect(comboCheck.validCombinations).toHaveLength(3);

    const opt = runStrategyOptimization({
      strategy,
      candles,
      assetType: "crypto",
      objective: "oos_robustness",
      maxEvaluations: 10,
      executionTimeLimitMs: 10_000,
    });

    expect(opt.completedEvaluations).toBe(3);
    expect(opt.rankedConfigurations[0]!.outOfSampleMetrics).not.toBeNull();
    expect(opt.heatmap).not.toBeNull();
  });

  it("produces bit-identical seeded Monte Carlo simulations and rejects non-SPD correlation matrices", () => {
    const btc = makeDeterministicCandles(90, 50_000);
    const eth = makeDeterministicCandles(90, 3_000);

    const runA = runMonteCarloSimulation({
      assets: [
        { symbol: "BTC/USD", weight: 0.6, candles: btc },
        { symbol: "ETH/USD", weight: 0.4, candles: eth },
      ],
      initialCapital: 10_000,
      horizonDays: 30,
      numPaths: 500,
      seed: 1337,
      includeStressScenarios: true,
    });

    const runB = runMonteCarloSimulation({
      assets: [
        { symbol: "BTC/USD", weight: 0.6, candles: btc },
        { symbol: "ETH/USD", weight: 0.4, candles: eth },
      ],
      initialCapital: 10_000,
      horizonDays: 30,
      numPaths: 500,
      seed: 1337,
      includeStressScenarios: true,
    });

    expect(runA.medianTerminalValue).toBe(runB.medianTerminalValue);
    expect(runA.var95Value).toBe(runB.var95Value);
    expect(runA.expectedShortfall95Value).toBeLessThanOrEqual(runA.var95Value);
    expect(runA.expectedShortfall95LossPct).toBeGreaterThanOrEqual(runA.var95LossPct);
    expect(runA.stressTests.length).toBeGreaterThan(0);

    expect(() =>
      validateAndDecomposeCorrelation([
        [1, 1.4],
        [1.4, 1],
      ])
    ).toThrow(/correlation/i);

    const L = validateAndDecomposeCorrelation([
      [1, 0.5],
      [0.5, 1],
    ]);
    expect(L[0]![0]).toBeCloseTo(1, 6);
    expect(L[1]![0]).toBeCloseTo(0.5, 6);
  });

  it("computes portfolio HHI concentration, effective holdings, and correlation matrix", () => {
    const c1 = makeDeterministicCandles(60, 100);
    const c2 = makeDeterministicCandles(60, 200);
    const pf = analyzeHypotheticalPortfolio({
      allocations: [
        { symbol: "BTC/USD", weight: 0.5, assetType: "crypto", candles: c1 },
        { symbol: "ETH/USD", weight: 0.5, assetType: "crypto", candles: c2 },
      ],
      initialCapital: 20_000,
      benchmarkSymbol: "BTC/USD",
      benchmarkCandles: c1,
    });

    expect(pf.concentration.hhi).toBeCloseTo(0.5, 3);
    expect(pf.concentration.effectiveHoldings).toBeCloseTo(2, 2);
    expect(pf.correlationMatrix.matrix).toHaveLength(2);
  });

  it("computes fee and slippage execution stress curve and breakeven bps on every backtest", async () => {
    const candles = makeDeterministicCandles(120, 100);
    const bt = await runBacktest({
      strategy: createStarterStrategy(),
      candles,
      assetType: "crypto",
      symbol: "BTC/USD",
    });

    expect(bt.executionStress).toBeDefined();
    expect(bt.executionStress!.curve.map((p) => p.perSideBps)).toEqual([0, 10, 25, 50, 100]);
    if (bt.executionStress!.tradeCount > 0) {
      expect(bt.executionStress!.curve[0]!.totalReturnPct).toBeGreaterThanOrEqual(
        bt.executionStress!.curve[4]!.totalReturnPct
      );
      expect(bt.executionStress!.curve[4]!.frictionDragPct).toBeGreaterThanOrEqual(0);
    }
  });

  it("classifies 20-bar Bull, Sideways, and Bear market regimes and compounds geometric returns", async () => {
    const candles = makeDeterministicCandles(120, 100);
    const bt = await runBacktest({
      strategy: createStarterStrategy(),
      candles,
      assetType: "crypto",
      symbol: "BTC/USD",
    });

    expect(bt.regimeAttribution).toBeDefined();
    expect(bt.regimeAttribution!.lookbackBars).toBe(20);
    expect(bt.regimeAttribution!.thresholdPct).toBe(5);
    expect(bt.regimeAttribution!.buckets.map((b) => b.regime)).toEqual([
      "bull",
      "sideways",
      "bear",
    ]);

    const totalBarsClassified = bt.regimeAttribution!.buckets.reduce(
      (sum, b) => sum + b.barCount,
      0
    );
    expect(totalBarsClassified).toBe(candles.length - 1);

    const totalClosedTrades = bt.regimeAttribution!.buckets.reduce(
      (sum, b) => sum + b.closedTrades,
      0
    );
    expect(totalClosedTrades).toBe(bt.trades.length);

    /* Direct regime threshold and verdict verification on synthetic trajectory */
    const startUnix = 1_700_000_000;
    const closes = [
      100,
      ...Array.from({ length: 20 }, (_, k) => 100 + (k + 1) * 0.6), // +12% over 20 bars, bull on 4h (3% thresh)
      ...Array.from({ length: 20 }, (_, k) => 112 + (k % 2 === 0 ? 0.2 : -0.2)), // sideways chop
      ...Array.from({ length: 20 }, (_, k) => 112 - (k + 1) * 0.5), // -10% drop, bear phase
    ];
    const synthCandles: NormalizedCandle[] = closes.map((c, idx) => ({
      timestamp: new Date((startUnix + idx * 14_400) * 1000).toISOString(),
      unixSeconds: startUnix + idx * 14_400,
      open: c,
      high: c + 0.5,
      low: c - 0.5,
      close: c,
      volume: 1000,
    }));

    /* Build an all-weather equity curve that compounds in bull and sideways and stays flat in bear */
    let eq = 10_000;
    const eqCurve: EquityPoint[] = synthCandles.map((c, idx) => {
      if (idx >= 1 && idx <= 20) eq *= 1.005;
      else if (idx >= 21 && idx <= 40) eq *= 1.001;
      return {
        timestamp: c.timestamp,
        unixSeconds: c.unixSeconds,
        equity: Number(eq.toFixed(2)),
        cash: 0,
        positionValue: Number(eq.toFixed(2)),
        drawdownPct: 0,
        benchmarkEquity: Number((10_000 * (c.close / closes[0]!)).toFixed(2)),
      };
    });
    const mockTrades: TradeRecord[] = [
      {
        id: 1,
        symbol: "NVDA",
        entrySignalTime: synthCandles[1]!.timestamp,
        entryTime: synthCandles[2]!.timestamp,
        entryPrice: 101,
        exitSignalTime: synthCandles[19]!.timestamp,
        exitTime: synthCandles[20]!.timestamp,
        exitPrice: 112,
        quantity: 10,
        grossReturnPct: 10.89,
        netReturnPct: 10.5,
        netPnl: 1050,
        feesPaid: 5,
        barsHeld: 19,
        durationHours: 76,
        exitReason: "signal",
      },
    ];

    const attr4h = assessRegimeAttribution({
      candles: synthCandles,
      timeframe: "4h",
      equityCurve: eqCurve,
      trades: mockTrades,
      totalReturnPct: Number((((eq - 10_000) / 10_000) * 100).toFixed(2)),
    });
    expect(attr4h.thresholdPct).toBe(3);
    expect(attr4h.verdict).toBe("all_weather");
    expect(attr4h.buckets[0]!.strategyReturnPct).toBeGreaterThan(0);

    const attr1h = assessRegimeAttribution({
      candles: synthCandles,
      timeframe: "1h",
      equityCurve: eqCurve,
      trades: [],
      totalReturnPct: 0,
    });
    expect(attr1h.thresholdPct).toBe(2);
    expect(attr1h.verdict).toBe("no_trades");
  });

  it("evaluates -20% to +20% parameter cliff sensitivity and preserves fast < slow MACD ordering", async () => {
    const startUnix = 1_700_000_000;
    /* Smooth upward trend so EMA crossover strategies form a broad profitable plateau */
    const trendCandles: NormalizedCandle[] = Array.from({ length: 140 }, (_, i) => {
      const drift = i < 20 ? 100 - i * 0.3 : 94 + (i - 20) * 0.85;
      const close = Number(drift.toFixed(4));
      return {
        timestamp: new Date((startUnix + i * 86_400) * 1000).toISOString(),
        unixSeconds: startUnix + i * 86_400,
        open: Number((close - 0.2).toFixed(4)),
        high: Number((close + 0.8).toFixed(4)),
        low: Number((close - 0.8).toFixed(4)),
        close,
        volume: 1500,
      };
    });

    const macdStrategy: StrategyDefinition = {
      ...createStarterStrategy(),
      indicators: [
        {
          id: "macd_hist",
          type: "MACD",
          source: "close",
          period: 14,
          fastPeriod: 2,
          slowPeriod: 3,
          signalPeriod: 3,
          outputComponent: "histogram",
        },
      ],
      entryConditions: {
        logicalOperator: "AND",
        rules: [
          {
            id: "r_in",
            left: { kind: "indicator", indicatorId: "macd_hist" },
            operator: "gt",
            right: { kind: "constant", value: 0 },
          },
        ],
      },
      exitConditions: {
        logicalOperator: "AND",
        rules: [
          {
            id: "r_out",
            left: { kind: "indicator", indicatorId: "macd_hist" },
            operator: "lt",
            right: { kind: "constant", value: 0 },
          },
        ],
      },
      stopLossPct: null,
      takeProfitPct: null,
    };

    const bt = await runBacktest({
      strategy: macdStrategy,
      candles: trendCandles,
      assetType: "crypto",
      symbol: "BTC/USD",
    });

    expect(bt.parameterCliff).toBeDefined();
    expect(bt.parameterCliff!.steps.map((st) => st.shiftPct)).toEqual([-20, -10, 0, 10, 20]);
    expect(bt.parameterCliff!.steps[2]!.label).toBe("Base");
    expect(bt.parameterCliff!.steps[2]!.totalReturnPct).toBe(bt.metrics.totalReturnPct);
    expect(bt.parameterCliff!.verdict).toBe("stable_plateau");
    /* At -20%, fastPeriod=2 stays >=2 and slowPeriod stays >= scaledFast + 1 = 3 */
    expect(bt.parameterCliff!.steps[0]!.periodSummary).toBe("2/3");

    /* Price-only rules without referenced tunable indicator periods return no_params */
    const priceOnlyStrategy: StrategyDefinition = {
      ...macdStrategy,
      entryConditions: {
        logicalOperator: "AND",
        rules: [
          {
            id: "p_in",
            left: { kind: "price", field: "close" },
            operator: "gt",
            right: { kind: "price", field: "open" },
          },
        ],
      },
      exitConditions: {
        logicalOperator: "AND",
        rules: [
          {
            id: "p_out",
            left: { kind: "price", field: "close" },
            operator: "lt",
            right: { kind: "price", field: "open" },
          },
        ],
      },
    };
    const noParamsCliff = assessParameterStability({
      strategy: priceOnlyStrategy,
      candles: trendCandles,
      assetType: "crypto",
      symbol: "BTC/USD",
    });
    expect(noParamsCliff.verdict).toBe("no_params");
  });

  it("strips top 1 and top 3 winning trades in assessOutlierDependency across all 5 verdicts", async () => {
    const candles = makeDeterministicCandles(120, 100);
    const bt = await runBacktest({
      strategy: createStarterStrategy(),
      candles,
      assetType: "crypto",
      symbol: "BTC/USD",
    });
    expect(bt.outlierDependency).toBeDefined();
    expect(bt.outlierDependency!.tradeCount).toBe(bt.trades.length);
    expect(bt.outlierDependency!.baseReturnPct).toBe(bt.metrics.totalReturnPct);

    const mkTrade = (id: number, netPnl: number, netReturnPct = netPnl / 100): TradeRecord => ({
      id,
      symbol: "NVDA",
      entrySignalTime: "2026-01-01T00:00:00Z",
      entryTime: "2026-01-02T00:00:00Z",
      entryPrice: 100,
      exitSignalTime: "2026-01-05T00:00:00Z",
      exitTime: "2026-01-06T00:00:00Z",
      exitPrice: 110,
      quantity: 10,
      grossReturnPct: netReturnPct,
      netReturnPct,
      netPnl,
      feesPaid: 2,
      barsHeld: 4,
      durationHours: 96,
      exitReason: "signal",
    });

    /* 1. Low sample (< 4 trades) */
    expect(assessOutlierDependency([mkTrade(1, 500), mkTrade(2, 300)], 10_000, 8).verdict).toBe(
      "low_sample"
    );

    /* 2. Unprofitable */
    expect(
      assessOutlierDependency(
        [mkTrade(1, 200), mkTrade(2, -300), mkTrade(3, -200), mkTrade(4, -200)],
        10_000,
        -5
      ).verdict
    ).toBe("unprofitable");

    /* 3. One-trade wonder (exTop1 < 0) */
    const oneWonder = assessOutlierDependency(
      [mkTrade(1, 2200, 22), mkTrade(2, -300, -3), mkTrade(3, -300, -3), mkTrade(4, -400, -4)],
      10_000,
      12
    );
    expect(oneWonder.verdict).toBe("one_trade_wonder");
    expect(oneWonder.exTop1ReturnPct).toBe(-10);
    expect(oneWonder.topTradeShareOfProfitPct).toBeCloseTo(183.33, 1);

    /* 4. Top-heavy (exTop1 >= 0, but exTop3 < 25% of base) */
    const topHeavy = assessOutlierDependency(
      [mkTrade(1, 900, 9), mkTrade(2, 600, 6), mkTrade(3, 500, 5), mkTrade(4, 100, 1), mkTrade(5, -100, -1)],
      10_000,
      20
    );
    expect(topHeavy.verdict).toBe("top_heavy");
    expect(topHeavy.exTop1ReturnPct).toBe(11);
    expect(topHeavy.exTop3ReturnPct).toBe(0);

    /* 5. Repeatable edge (exTop3 >= 0 and >= 25% of base) */
    const repeatable = assessOutlierDependency(
      [
        mkTrade(1, 500, 5),
        mkTrade(2, 450, 4.5),
        mkTrade(3, 400, 4),
        mkTrade(4, 350, 3.5),
        mkTrade(5, 350, 3.5),
        mkTrade(6, 350, 3.5),
      ],
      10_000,
      24
    );
    expect(repeatable.verdict).toBe("repeatable_edge");
    expect(repeatable.exTop1ReturnPct).toBe(19);
    expect(repeatable.exTop3ReturnPct).toBe(10.5);
  });
});
