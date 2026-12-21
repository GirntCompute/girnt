import type { StrategyDefinition, Timeframe } from "@girnt/strategy-schema";

export const QUANT_ENGINE_VERSION = "1.6.0";

export interface NormalizedCandle {
  timestamp: string;
  unixSeconds: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface CandleDatasetMeta {
  symbol: string;
  provider: string;
  exchange: string;
  currency: string;
  timeframe: Timeframe;
  adjustmentMode: "raw" | "split" | "all";
  assetType: "crypto" | "equity" | "etf" | "stock_token";
  fetchedAt: string;
  delayed: boolean;
}

export interface TradeRecord {
  id: number;
  symbol: string;
  entrySignalTime: string;
  entryTime: string;
  entryPrice: number;
  exitSignalTime: string;
  exitTime: string;
  exitPrice: number;
  quantity: number;
  grossReturnPct: number;
  netReturnPct: number;
  netPnl: number;
  feesPaid: number;
  barsHeld: number;
  durationHours: number;
  exitReason: "signal" | "stop_loss" | "take_profit" | "end_of_period";
}

export interface EquityPoint {
  timestamp: string;
  unixSeconds: number;
  equity: number;
  cash: number;
  positionValue: number;
  drawdownPct: number;
  benchmarkEquity: number | null;
}

export interface SignalMarker {
  timestamp: string;
  unixSeconds: number;
  side: "buy" | "sell";
  price: number;
  reason: string;
}

export interface PerformanceMetrics {
  initialCapital: number;
  finalEquity: number;
  totalReturnPct: number;
  annualizedReturnPct: number | null;
  maxDrawdownPct: number;
  sharpeRatio: number | null;
  sortinoRatio: number | null;
  winRatePct: number | null;
  profitFactor: number | null;
  tradeCount: number;
  averageTradeDurationHours: number | null;
  totalFeesPaid: number;
  exposureTimePct: number;
  benchmarkReturnPct: number | null;
  excessReturnPct: number | null;
  statisticallyReliable: boolean;
  reliabilityNotes: string[];
}

export interface DatasetSplitRatios {
  train: number;
  validation: number;
  test: number;
}

export interface SplitBacktestSummary {
  split: "full" | "train" | "validation" | "test";
  startTime: string;
  endTime: string;
  barCount: number;
  /** Earlier bars used only to warm up indicators before this split starts trading. */
  warmupBars?: number;
  metrics: PerformanceMetrics;
}

export type OverfitVerdict = "holds_up" | "weakens" | "fails" | "no_edge" | "insufficient_data";

export interface OverfitCheck {
  verdict: OverfitVerdict;
  headline: string;
  detail: string;
  trainReturnPct: number | null;
  testReturnPct: number | null;
  testBenchmarkReturnPct: number | null;
  testTradeCount: number;
  /** Test return per bar divided by train return per bar, when both are positive. */
  retentionRatio: number | null;
}

export const DEFAULT_CROSS_MARKET_SYMBOLS = [
  "BTC/USD",
  "ETH/USD",
  "SOL/USD",
  "NVDA",
  "TSLA",
  "AMD",
  "HOOD",
  "COIN",
  "SPY",
  "QQQ",
] as const;

export type CrossMarketVerdict =
  | "broad_edge"
  | "selective"
  | "single_chart"
  | "insufficient_data";

export interface CrossMarketScanRow {
  symbol: string;
  assetType: "crypto" | "equity" | "etf" | "stock_token";
  barCount: number;
  totalReturnPct: number;
  benchmarkReturnPct: number | null;
  excessReturnPct: number | null;
  maxDrawdownPct: number;
  sharpeRatio: number | null;
  tradeCount: number;
  winRatePct: number | null;
  overfitVerdict: OverfitVerdict;
  overfitHeadline: string;
}

export interface CrossMarketScanSummary {
  verdict: CrossMarketVerdict;
  headline: string;
  detail: string;
  testedCount: number;
  activeCount: number;
  positiveCount: number;
  beatBenchmarkCount: number;
  holdsUpCount: number;
  medianReturnPct: number | null;
  medianExcessReturnPct: number | null;
}

export interface CrossMarketScanResult {
  engineVersion: string;
  strategyHash: string;
  timeframe: Timeframe;
  limit: number;
  summary: CrossMarketScanSummary;
  rows: CrossMarketScanRow[];
}

export const DEFAULT_EXECUTION_STRESS_BPS = [0, 10, 25, 50, 100] as const;

export type ExecutionStressVerdict =
  | "resilient"
  | "tight_books_only"
  | "fragile"
  | "unprofitable"
  | "no_trades";

export interface ExecutionStressPoint {
  perSideBps: number;
  roundTripPct: number;
  totalReturnPct: number;
  finalEquity: number;
  maxDrawdownPct: number;
  sharpeRatio: number | null;
  frictionDragPct: number;
}

export interface ExecutionStressCheck {
  verdict: ExecutionStressVerdict;
  headline: string;
  detail: string;
  configuredPerSideBps: number;
  tradeCount: number;
  breakevenPerSideBps: number | null;
  breakevenCapped: boolean;
  zeroCostReturnPct: number;
  curve: ExecutionStressPoint[];
}

export type MarketRegimePhase = "bull" | "sideways" | "bear";

export type RegimeVerdict =
  | "all_weather"
  | "bull_dependent"
  | "chop_specialist"
  | "chop_bleeder"
  | "unprofitable"
  | "no_trades";

export interface RegimeBucketSummary {
  regime: MarketRegimePhase;
  label: string;
  barCount: number;
  barSharePct: number;
  strategyReturnPct: number;
  benchmarkReturnPct: number;
  excessReturnPct: number;
  closedTrades: number;
}

export interface RegimeAttributionCheck {
  verdict: RegimeVerdict;
  headline: string;
  detail: string;
  lookbackBars: number;
  thresholdPct: number;
  buckets: RegimeBucketSummary[];
}

export const DEFAULT_PARAMETER_CLIFF_SHIFTS = [-0.2, -0.1, 0, 0.1, 0.2] as const;

export type ParameterCliffVerdict =
  | "stable_plateau"
  | "moderate_drift"
  | "fragile_spike"
  | "unprofitable"
  | "no_params";

export interface ParameterCliffStep {
  shiftRatio: number;
  shiftPct: number;
  label: string;
  totalReturnPct: number;
  maxDrawdownPct: number;
  sharpeRatio: number | null;
  tradeCount: number;
  periodSummary: string;
}

export interface ParameterCliffCheck {
  verdict: ParameterCliffVerdict;
  headline: string;
  detail: string;
  baseReturnPct: number;
  minReturnPct: number;
  maxReturnPct: number;
  retentionPct: number | null;
  steps: ParameterCliffStep[];
}

export type OutlierVerdict =
  | "repeatable_edge"
  | "top_heavy"
  | "one_trade_wonder"
  | "unprofitable"
  | "low_sample";

export interface OutlierDependencyCheck {
  verdict: OutlierVerdict;
  headline: string;
  detail: string;
  tradeCount: number;
  baseReturnPct: number;
  exTop1ReturnPct: number;
  exTop3ReturnPct: number;
  bestTradeSymbol: string | null;
  bestTradeReturnPct: number | null;
  bestTradeNetPnl: number | null;
  topTradeShareOfProfitPct: number | null;
}

export interface BacktestResult {
  engineVersion: string;
  strategyHash: string;
  datasetHash: string;
  symbol: string;
  timeframe: Timeframe;
  executionModel: "next_open_conservative_intrabar";
  metrics: PerformanceMetrics;
  splits: SplitBacktestSummary[];
  overfitCheck?: OverfitCheck;
  executionStress?: ExecutionStressCheck;
  regimeAttribution?: RegimeAttributionCheck;
  parameterCliff?: ParameterCliffCheck;
  outlierDependency?: OutlierDependencyCheck;
  equityCurve: EquityPoint[];
  trades: TradeRecord[];
  signals: SignalMarker[];
  indicatorOverlays: Record<string, Array<{ unixSeconds: number; value: number | null }>>;
  warnings: string[];
}

export type OptimizationObjective =
  | "sharpe"
  | "max_drawdown_constrained"
  | "profit_factor"
  | "oos_robustness";

export interface OptimizationInput {
  strategy: StrategyDefinition;
  candles: NormalizedCandle[];
  benchmarkCandles?: NormalizedCandle[];
  assetType: "crypto" | "equity" | "etf" | "stock_token";
  objective: OptimizationObjective;
  maxDrawdownConstraintPct?: number;
  maxEvaluations: number;
  executionTimeLimitMs?: number;
  splitRatios?: DatasetSplitRatios;
}

export interface OptimizationCandidateResult {
  rank: number;
  parameters: Record<string, number>;
  objectiveScore: number;
  inSampleMetrics: PerformanceMetrics;
  validationMetrics: PerformanceMetrics | null;
  outOfSampleMetrics: PerformanceMetrics | null;
  meetsConstraints: boolean;
}

export interface ParameterHeatmapCell {
  xValue: number;
  yValue: number;
  score: number;
  inSampleReturnPct: number;
  maxDrawdownPct: number;
}

export interface OptimizationResult {
  engineVersion: string;
  objective: OptimizationObjective;
  totalPossibleCombinations: number;
  completedEvaluations: number;
  processingDurationMs: number;
  truncatedByLimit: boolean;
  rankedConfigurations: OptimizationCandidateResult[];
  scatterPoints: Array<{
    rank: number;
    annualizedReturnPct: number;
    maxDrawdownPct: number;
    sharpeRatio: number;
    outOfSampleReturnPct: number | null;
    parameters: Record<string, number>;
  }>;
  heatmap: {
    xAxisLabel: string;
    yAxisLabel: string;
    xValues: number[];
    yValues: number[];
    cells: ParameterHeatmapCell[];
  } | null;
  sensitivity: Array<{
    parameterId: string;
    label: string;
    buckets: Array<{ value: number; meanScore: number; meanReturnPct: number }>;
  }>;
  benchmarkReturnPct: number | null;
  warnings: string[];
}

export type StressScenarioId =
  | "baseline"
  | "volatility_spike"
  | "correlation_breakdown"
  | "bear_drift";

export interface SimulationAssetInput {
  symbol: string;
  weight: number;
  annualExpectedReturn?: number;
  annualVolatility?: number;
  candles?: NormalizedCandle[];
}

export interface MonteCarloInput {
  assets: SimulationAssetInput[];
  initialCapital: number;
  horizonDays: number;
  numPaths: number;
  seed: number;
  correlationMatrix?: number[][];
  includeStressScenarios?: boolean;
}

export interface PercentileBandPoint {
  day: number;
  p5: number;
  p25: number;
  p50: number;
  p75: number;
  p95: number;
}

export interface StressTestSummary {
  scenario: StressScenarioId;
  label: string;
  medianTerminalValue: number;
  medianReturnPct: number;
  var95LossPct: number;
  cvar95LossPct: number;
  medianMaxDrawdownPct: number;
}

export interface MonteCarloResult {
  engineVersion: string;
  seed: number;
  initialCapital: number;
  horizonDays: number;
  numPaths: number;
  processingDurationMs: number;
  assetAssumptions: Array<{
    symbol: string;
    weight: number;
    annualDrift: number;
    annualVolatility: number;
    source: "historical_candles" | "user_configured";
  }>;
  correlationMatrix: number[][];
  medianTerminalValue: number;
  meanTerminalValue: number;
  medianReturnPct: number;
  probabilityOfGainPct: number;
  var95Value: number;
  var95LossPct: number;
  var99LossPct: number;
  expectedShortfall95Value: number;
  expectedShortfall95LossPct: number;
  medianMaxDrawdownPct: number;
  p95MaxDrawdownPct: number;
  percentileFan: PercentileBandPoint[];
  samplePaths: number[][];
  outcomeHistogram: Array<{
    binStart: number;
    binEnd: number;
    count: number;
    frequencyPct: number;
  }>;
  drawdownHistogram: Array<{
    binStartPct: number;
    binEndPct: number;
    count: number;
    frequencyPct: number;
  }>;
  stressTests: StressTestSummary[];
  limitations: string[];
}

export interface PortfolioAllocationInput {
  symbol: string;
  weight: number;
  assetType: "crypto" | "equity" | "etf" | "stock_token";
  candles: NormalizedCandle[];
}

export interface PortfolioAnalysisResult {
  engineVersion: string;
  initialCapital: number;
  alignedBarCount: number;
  startTime: string;
  endTime: string;
  totalReturnPct: number;
  annualizedReturnPct: number | null;
  annualizedVolatilityPct: number;
  sharpeRatio: number | null;
  maxDrawdownPct: number;
  benchmarkSymbol: string | null;
  benchmarkReturnPct: number | null;
  concentration: {
    hhi: number;
    effectiveHoldings: number;
    topHoldingSymbol: string;
    topHoldingWeightPct: number;
    classification: "diversified" | "moderate" | "concentrated";
  };
  assetSummaries: Array<{
    symbol: string;
    weightPct: number;
    returnPct: number;
    annualizedVolatilityPct: number;
    contributionPct: number;
  }>;
  correlationMatrix: {
    symbols: string[];
    matrix: number[][];
  };
  equityCurve: Array<{
    timestamp: string;
    unixSeconds: number;
    portfolioEquity: number;
    drawdownPct: number;
    benchmarkEquity: number | null;
  }>;
  stressTests: Array<{
    name: string;
    description: string;
    estimatedPortfolioImpactPct: number;
    estimatedDollarImpact: number;
  }>;
}
