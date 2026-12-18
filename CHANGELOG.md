# Changelog

All notable releases of [Girnt](https://girnt.com) on Robinhood Chain (Chain ID 4663).
Atom feed: [https://girnt.com/feed.xml](https://girnt.com/feed.xml) · Web changelog: [https://girnt.com/changelog](https://girnt.com/changelog)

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
