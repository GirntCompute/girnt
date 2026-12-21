export interface GirntReleaseEntry {
  version: string;
  tag: string;
  date: string;
  publishedIso: string;
  title: string;
  summary: string;
  highlights: string[];
  githubUrl: string;
}

export const GIRNT_RELEASES: GirntReleaseEntry[] = [
  {
    version: "1.7.0",
    tag: "v1.7.0",
    date: "2026-12-21",
    publishedIso: "2026-12-21T22:15:00Z",
    title: "Outlier Trade Check (Ex-Top-1 & Ex-Top-3 Return Strip)",
    summary:
      "Production v1.7.0 release adding an automatic outlier trade concentration check to every backtest in Strategy Lab, the Strategy Marketplace, and the REST API, stripping the single largest and top 3 winning trades to separate repeatable edges from one-trade wonders.",
    highlights: [
      "Added outlierDependency (assessOutlierDependency in @girnt/quant-engine v1.6.0) to every BacktestResult in under 0.1 ms with zero candle re-evaluation, computing All trades, Ex-top 1 trade, Ex-top 3 trades, and topTradeShareOfProfitPct.",
      "Shipped OutlierDependencyCard in Strategy Lab and the Strategy Marketplace instant-backtest modal with Repeatable edge, Top-heavy, and One-trade wonder verdicts plus a best-trade profit share badge.",
      "Updated OpenAPI 3.1 (/openapi.json), Atom release syndication (/feed.xml), and expanded Vitest automated suites to 41 passing tests across 6 files.",
    ],
    githubUrl: "https://github.com/GirntCompute/girnt/releases/tag/v1.7.0",
  },
  {
    version: "1.6.0",
    tag: "v1.6.0",
    date: "2026-12-20",
    publishedIso: "2026-12-20T12:15:00Z",
    title: "Parameter Cliff Check (-20% to +20% Neighbor Sensitivity)",
    summary:
      "Production v1.6.0 release adding an automatic 5-point indicator period sensitivity sweep (-20%, -10%, Base, +10%, +20%) to every backtest in Strategy Lab, the Strategy Marketplace, and the REST API so researchers immediately spot fragile single-parameter spikes versus broad profitable plateaus.",
    highlights: [
      "Added parameterCliff (assessParameterStability in @girnt/quant-engine v1.5.0) to every BacktestResult, perturbing indicator periods across -20%, -10%, Base, +10%, and +20% while reusing the base run and lightweight slice evaluation in ~1 ms.",
      "Shipped ParameterCliffCard in Strategy Lab and the Strategy Marketplace instant-backtest modal with Broad parameter plateau, Moderate neighbor drift, and Fragile parameter spike verdicts.",
      "Automatically preserves MACD fastPeriod < slowPeriod invariants under period compression and detects rules without tunable lookback periods.",
    ],
    githubUrl: "https://github.com/GirntCompute/girnt/releases/tag/v1.6.0",
  },
  {
    version: "1.5.0",
    tag: "v1.5.0",
    date: "2026-12-20",
    publishedIso: "2026-12-20T09:30:00Z",
    title: "Market Regime Breakdown Across Bull, Sideways, and Bear Phases",
    summary:
      "Production v1.5.0 release adding automatic 20-bar Bull, Sideways, and Bear market regime attribution to every backtest in Strategy Lab, the Strategy Marketplace, and the REST API so researchers can immediately distinguish all-weather edges from bull-only or chop-bleeding setups.",
    highlights: [
      "Added regimeAttribution (assessRegimeAttribution in @girnt/quant-engine v1.4.0) to every BacktestResult, classifying trailing 20-bar asset moves with timeframe-aware thresholds (5% on 1d, 3% on 4h, 2% intraday) and compounding exact geometric strategy and asset returns per phase.",
      "Shipped RegimeBreakdownCard in Strategy Lab and the Strategy Marketplace instant-backtest modal with Bull, Sideways, and Bear columns showing strategy return, underlying asset return, bar share, and closed trade count.",
      "Surfaces automatic regime diagnostics including All-weather edge, Thrives in sideways chop, Bull-dependent: bleeds in chop, and Chop bleeder: whipsawed in ranges.",
    ],
    githubUrl: "https://github.com/GirntCompute/girnt/releases/tag/v1.5.0",
  },
  {
    version: "1.4.0",
    tag: "v1.4.0",
    date: "2026-12-19",
    publishedIso: "2026-12-19T23:55:00Z",
    title: "Fee & Slippage Stress Check and Breakeven Bps on Every Backtest",
    summary:
      "Production v1.4.0 release adding an automatic fee and slippage execution stress sweep (0 to 100 bps per fill) and exact breakeven cost ceiling to every backtest in Strategy Lab, the Strategy Marketplace, and the REST API.",
    highlights: [
      "Added executionStress (assessExecutionStress in @girnt/quant-engine v1.3.0) to every BacktestResult, sweeping 0, 10, 25, 50, and 100 bps per fill and binary-searching the exact breakeven bps ceiling.",
      "Shipped ExecutionStressCard in Strategy Lab and the Strategy Marketplace instant-backtest modal with Survives real friction, Tight spreads only, and Eaten by fees verdicts.",
      "Precomputed indicator series reuse keeps the full 5-tier friction sweep and breakeven search under 2 ms of CPU overhead per backtest.",
    ],
    githubUrl: "https://github.com/GirntCompute/girnt/releases/tag/v1.4.0",
  },
  {
    version: "1.3.0",
    tag: "v1.3.0",
    date: "2026-12-19",
    publishedIso: "2026-12-19T15:45:00Z",
    title: "Cross-Market Strategy Scan Across 10 Stock Tokens, ETFs, and Crypto",
    summary:
      "Production v1.3.0 release adding one-click 10-market generalization scans in Strategy Lab, the Strategy Marketplace, and the REST API so every StrategyDefinition can be tested untouched across Stock Tokens, ETFs, and crypto to catch ticker-specific curve fitting.",
    highlights: [
      "Added Scan 10 Markets in Strategy Lab and the Strategy Marketplace modal, running the exact same StrategyDefinition untouched across BTC/USD, ETH/USD, SOL/USD, NVDA, TSLA, AMD, HOOD, COIN, SPY, and QQQ.",
      "Added summarizeCrossMarketScan to @girnt/quant-engine (v1.2.0) with three generalization verdicts: Holds across markets, Regime selective, and Likely fit to one chart, plus median excess return vs buy and hold.",
      "Shipped POST /api/v1/backtests/scan and POST /api/v1/marketplace/strategies/{slug}/scan in the Edge Worker and OpenAPI 3.1 specification.",
      "Clicking any row in the scan table switches Strategy Lab or the Marketplace modal directly to that market's signal chart and trade ledger.",
    ],
    githubUrl: "https://github.com/GirntCompute/girnt/releases/tag/v1.3.0",
  },
  {
    version: "1.2.0",
    tag: "v1.2.0",
    date: "2026-12-19",
    publishedIso: "2026-12-19T03:30:00Z",
    title: "Overfit Check on Every Backtest, Warmed-Up OOS Splits, and Strategy Cup #1",
    summary:
      "Production v1.2.0 release adding an automatic overfit check to every backtest in Strategy Lab and the Strategy Marketplace, warming up held-out validation and test splits on earlier history, and shipping Strategy Cup #1 live forward paper scoring.",
    highlights: [
      "Added an overfit verdict to every backtest result (overfitCheck): Holds up, Weakens, Likely overfit, No edge, or Not enough data, with train, test, and buy and hold returns side by side.",
      "Validation and test splits now compute indicators on all earlier bars and only trade and score inside their own window via executeBacktestSlice({ evaluateFromUnixSeconds }), so slow rules can act from the first test bar. Quant engine bumped to 1.1.0.",
      "Launched Strategy Cup #1 (/marketplace/cup and GET /api/v1/marketplace/cup) with forward paper scoring, live Robinhood Chain $GRNT eligibility checks, and causal indicator warmup before the contest window.",
      "Exported assessOverfit and OverfitCheck types from @girnt/quant-engine and expanded automated Vitest coverage to 35 tests across 6 suites.",
    ],
    githubUrl: "https://github.com/GirntCompute/girnt/releases/tag/v1.2.0",
  },
  {
    version: "1.1.0",
    tag: "v1.1.0",
    date: "2026-12-18",
    publishedIso: "2026-12-18T17:45:00Z",
    title: "Strategy Marketplace, Robinhood Stock Token OHLCV Feeds, and 15-Tool MCP Upgrade",
    summary:
      "Production v1.1.0 release replacing the planned /marketplace route with a live Strategy Marketplace featuring 10 schema-locked regime templates, split-adjusted historical OHLCV bars across 200+ Robinhood Stock Tokens, instant one-click causal backtesting, and $GRNT Researcher-tier community strategy publishing.",
    highlights: [
      "Launched the live Strategy Marketplace (/marketplace) with 10 SHA-256 verified templates across five market regimes (Robinhood Stock Tokens, Momentum & Trend, Volatility Breakout, Mean Reversion, and ETF & Macro Regime) with one-click Fork in Strategy Lab.",
      "Enabled split-adjusted historical OHLCV candles across 200+ Robinhood Stock Tokens, US Equities, and ETFs (NVDA, HOOD, TSLA, AMD, COIN, AAPL, MSFT, META, SPY, QQQ) for instant causal next-open backtests.",
      "Added non-custodial creator publishing (POST /api/v1/marketplace/publish) allowing Researcher tier (250,000+ $GRNT) and above to publish automatically verified strategies stamped with Held-Out OOS metrics.",
      "Expanded the JSON-RPC 2.0 MCP server (/api/v1/mcp) and @girnt/sdk to 15 tools with list_marketplace_strategies, run_marketplace_backtest, and get_holder_tier.",
    ],
    githubUrl: "https://github.com/GirntCompute/girnt/releases/tag/v1.1.0",
  },
  {
    version: "1.0.0",
    tag: "v1.0.0",
    date: "2026-12-18",
    publishedIso: "2026-12-18T17:00:00Z",
    title: "Onchain $GRNT Holder Tiers, Guest Research Trial, and Multi-Model Inference",
    summary:
      "Production v1.0.0 release introducing live ERC-20 $GRNT holder tier verification on Robinhood Chain (Chain ID 4663), frictionless single-run guest access, multi-RPC onchain balance failover, and OpenRouter multi-model strategy synthesis.",
    highlights: [
      "Launched and verified $GRNT (0x5da02dc452ec690b6f96e14acc84f754c25fd97f) on Robinhood Chain Mainnet (Chain ID 4663) with source verification on Sourcify and Blockscout.",
      "Implemented live onchain ERC-20 balance checks unlocking four non-custodial tiers (Observer, Researcher, Strategist, Autonomous Desk) up to unlimited daily runs, 5,000 bars, 500 optimizer evaluations, 10,000 Monte Carlo paths, 50 Agent API keys, and 0% CPU and AI compute surcharge.",
      "Added server-enforced single free guest run across Strategy Lab, Backtester, Parameter Optimizer, Monte Carlo, and Portfolio Lab without requiring wallet connection on first visit.",
      "Added multi-model AI inference failover for deterministic StrategyDefinition JSON synthesis and published Atom release syndication (/feed.xml), OpenAPI 3.1 (/openapi.json), and LLM documentation (/llms.txt).",
    ],
    githubUrl: "https://github.com/GirntCompute/girnt/releases/tag/v1.0.0",
  },
  {
    version: "0.1.0",
    tag: "v0.1.0",
    date: "2026-12-18",
    publishedIso: "2026-12-18T10:05:26Z",
    title: "Initial Quantitative Engine, Allowlisted Strategy Schema, SDK, and MCP Server",
    summary:
      "Initial open-source release of Girnt computational trading infrastructure across TypeScript quantitative packages, Edge Worker API, React 19 workspace, and Model Context Protocol server.",
    highlights: [
      "Shipped @girnt/strategy-schema allowlisted strategy AST with Zod validation and canonical SHA-256 strategy definition hashing.",
      "Shipped @girnt/quant-engine with causal SMA, EMA, RSI, MACD, Bollinger Bands, Momentum, ATR, and Volume indicators, next-open backtester, chronological dataset splits, grid optimizer, and seeded Cholesky Monte Carlo engine.",
      "Shipped @girnt/sdk typed client, 12-tool JSON-RPC 2.0 MCP endpoint (/api/v1/mcp), non-custodial SIWE EVM wallet authentication, and Robinhood Chain USDG quote/payment verifier.",
      "Shipped React 19 quantitative workspace with TradingView Lightweight Charts, Alpaca Crypto feeds, and Robinhood Stock Token telemetry.",
    ],
    githubUrl: "https://github.com/GirntCompute/girnt/releases/tag/v0.1.0",
  },
];
