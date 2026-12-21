# Changelog

All notable releases of [Girnt](https://girnt.com) on Robinhood Chain (Chain ID 4663).
Atom feed: [https://girnt.com/feed.xml](https://girnt.com/feed.xml) · Web changelog: [https://girnt.com/changelog](https://girnt.com/changelog)

## 2026-12-21 · v1.7.0 · Outlier Trade Check (Ex-Top-1 & Ex-Top-3 Return Strip)

- Added automatic outlier trade concentration diagnostics (`outlierDependency` via `assessOutlierDependency` in `@girnt/quant-engine` `1.6.0`) to every backtest across Strategy Lab, the Strategy Marketplace, and the REST API, computing `exTop1ReturnPct`, `exTop3ReturnPct`, and `topTradeShareOfProfitPct` in under `0.1 ms` with zero extra candle scans.
- Added `OutlierDependencyCard` (`src/features/strategies/OutlierDependencyCard.tsx`) in Strategy Lab and the Strategy Marketplace modal (`Repeatable edge: holds without top 3 trades`, `Top-heavy: relies on top 3 winners`, `One-trade wonder: negative without best trade`).

## 2026-12-20 · v1.6.0 · Parameter Cliff Check (-20% to +20% Neighbor Sensitivity)

- Added automatic parameter cliff sensitivity (`parameterCliff` via `assessParameterStability` in `@girnt/quant-engine` `1.5.0`) to every backtest across Strategy Lab, the Strategy Marketplace, and the REST API, sweeping indicator lookback windows across `-20%`, `-10%`, `Base`, `+10%`, and `+20%` while reusing the base evaluation in ~1 ms.
- Added `ParameterCliffCard` (`src/features/strategies/ParameterCliffCard.tsx`) in Strategy Lab and the Strategy Marketplace modal (`Broad parameter plateau`, `Moderate neighbor drift`, `Fragile parameter spike`).

## 2026-12-20 · v1.5.0 · Market Regime Breakdown Across Bull, Sideways, and Bear Phases

- Added automatic market regime attribution (`regimeAttribution` via `assessRegimeAttribution` in `@girnt/quant-engine` `1.4.0`) to every backtest across Strategy Lab, the Strategy Marketplace, and the REST API, classifying each bar by trailing 20-bar asset return (`5%` on `1d`, `3%` on `4h`, `2%` on `1h` and intraday) and compounding geometric strategy and asset returns across `Bull`, `Sideways`, and `Bear` phases.
- Added `RegimeBreakdownCard` (`src/features/strategies/RegimeBreakdownCard.tsx`) in Strategy Lab and the Strategy Marketplace modal (`All-weather edge`, `Thrives in sideways chop`, `Bull-dependent: bleeds in chop`, `Chop bleeder: whipsawed in ranges`).

## 2026-12-19 · v1.4.0 · Fee & Slippage Stress Check and Breakeven Bps on Every Backtest

- Added automatic fee and slippage execution stress (`executionStress` via `assessExecutionStress` in `@girnt/quant-engine` `1.3.0`) to every backtest across Strategy Lab, the Strategy Marketplace, and the REST API, sweeping `0`, `10`, `25`, `50`, and `100` bps per fill and locating the exact breakeven bps ceiling.
- Added `ExecutionStressCard` (`src/features/strategies/ExecutionStressCard.tsx`) in Strategy Lab and the Strategy Marketplace modal (`Survives real friction`, `Tight spreads only`, `Eaten by fees`).

## 2026-12-19 · v1.3.0 · Cross-Market Strategy Scan Across 10 Stock Tokens, ETFs, and Crypto

- Added one-click `Scan 10 Markets` in Strategy Lab (`src/features/strategies/StrategyLabPage.tsx`, `src/features/strategies/CrossMarketScanCard.tsx`) and the Strategy Marketplace (`src/pages/MarketplacePage.tsx`), running the exact same `StrategyDefinition` untouched across `BTC/USD`, `ETH/USD`, `SOL/USD`, `NVDA`, `TSLA`, `AMD`, `HOOD`, `COIN`, `SPY`, and `QQQ`.
- Added `summarizeCrossMarketScan` and `CrossMarketScanResult` types in `@girnt/quant-engine` (`1.2.0`), scoring each strategy as `Holds across markets`, `Regime selective`, or `Likely fit to one chart` against buy and hold.
- Added `POST /api/v1/backtests/scan` and `POST /api/v1/marketplace/strategies/:slug/scan` in `worker/app.ts`, `worker/services/marketplace.ts`, and `worker/openapi.ts`.

## 2026-12-19 · v1.2.0 · Overfit Check on Every Backtest, Warmed-Up OOS Splits, and Strategy Cup #1

- Added an automatic overfit check (`overfitCheck` via `assessOverfit` in `@girnt/quant-engine` and `src/features/strategies/OverfitCheckCard.tsx`) to every backtest in Strategy Lab and the Strategy Marketplace, comparing training performance against the held-out final 20% test split alongside buy and hold (`Holds up`, `Caution`, `Likely overfit`, `No edge`, `Not enough data`).
- Upgraded chronological `validation` and `test` splits in `packages/quant-engine/src/backtest.ts` (`evaluateFromUnixSeconds`) so indicators warm up on all prior bars while entries, equity curves, drawdowns, Sharpe, and benchmark returns are scored strictly inside each split window. Bumped `@girnt/quant-engine` to `1.1.0`.
- Shipped Strategy Cup #1 (`src/pages/StrategyCupPage.tsx`, `src/lib/cup.ts`, `worker/services/strategy-cup.ts`, `GET /api/v1/marketplace/cup`) with live forward paper scoring, causal warmup prior to contest start, and live onchain `$GRNT` eligibility checks.
- Expanded automated Vitest suites (`tests/quant-engine.test.ts`, `tests/strategy-cup.test.ts`) to 35 passing tests across 6 files.

## 2026-12-18 · v1.1.0 · Strategy Marketplace, Robinhood Stock Token OHLCV Feeds, and 15-Tool MCP Upgrade

- Launched the live Strategy Marketplace (`src/pages/MarketplacePage.tsx`, `worker/services/marketplace.ts`, `packages/strategy-schema/src/marketplace.ts`) with 10 SHA-256 verified templates across five market regimes (`Robinhood Stock Tokens`, `Momentum & Trend`, `Volatility Breakout`, `Mean Reversion`, and `ETF & Macro Regime`) and one-click `Fork in Lab`.
- Enabled split-adjusted historical OHLCV candles across 200+ Robinhood Stock Tokens, US Equities, and ETFs (`NVDA`, `HOOD`, `TSLA`, `AMD`, `COIN`, `AAPL`, `MSFT`, `META`, `SPY`, `QQQ`) in `worker/providers/market-data.ts` for instant causal next-open backtesting.
- Added non-custodial creator publishing (`POST /api/v1/marketplace/publish`) allowing `Researcher` tier (`250,000+ $GRNT`) and above to publish automatically verified strategies stamped with Held-Out OOS metrics.
- Expanded the JSON-RPC 2.0 MCP server (`worker/mcp.ts`) and `@girnt/sdk` to 15 tools with `list_marketplace_strategies`, `run_marketplace_backtest`, and `get_holder_tier`.

## 2026-12-18 · v1.0.0 · Onchain $GRNT Holder Tiers, Guest Research Trial, and Multi-Model Inference

- Launched and verified `$GRNT` (`0x5da02dc452ec690b6f96e14acc84f754c25fd97f`) on Robinhood Chain Mainnet (Chain ID 4663) with source verification on Sourcify and Blockscout.
- Implemented live onchain ERC-20 `balanceOf` checks across multi-RPC Robinhood Chain endpoints (`worker/services/holder-tiers.ts`), unlocking four non-custodial tiers (`Observer`, `Researcher`, `Strategist`, `Autonomous Desk`) up to unlimited daily runs, 5,000 historical bars, 500 optimizer evaluations, 10,000 Monte Carlo paths, 50 Agent API keys, and 0% CPU and AI compute surcharge.
- Added server-enforced single free guest run (`worker/services/free-trial.ts` and `GET /api/v1/trial/status`) across Strategy Lab, Backtester, Parameter Optimizer, Monte Carlo, and Portfolio Lab without requiring wallet connection on first visit.
- Added multi-model AI inference failover (`worker/providers/openai.ts`) for deterministic `StrategyDefinition` JSON synthesis and published Atom release syndication (`/feed.xml`), OpenAPI 3.1 (`/openapi.json`), and LLM documentation (`/llms.txt`).

## 2026-12-18 · v0.1.0 · Initial Quantitative Engine, Allowlisted Strategy Schema, SDK, and MCP Server

- Shipped `@girnt/strategy-schema` allowlisted strategy AST with Zod validation and canonical SHA-256 strategy definition hashing.
- Shipped `@girnt/quant-engine` with causal SMA, EMA, RSI, MACD, Bollinger Bands, Momentum, ATR, and Volume indicators, next-open backtester, chronological dataset splits, grid optimizer, and seeded Cholesky Monte Carlo engine.
- Shipped `@girnt/sdk` typed client, 12-tool JSON-RPC 2.0 MCP endpoint (`/api/v1/mcp`), non-custodial SIWE EVM wallet authentication, and Robinhood Chain USDG quote/payment verifier.
- Shipped React 19 quantitative workspace with TradingView Lightweight Charts, Alpaca Crypto feeds, and Robinhood Stock Token telemetry.
