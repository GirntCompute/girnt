# Girnt

**Compute your edge.**

Girnt is computational trading infrastructure for humans and autonomous agents on Robinhood Chain (Chain ID 4663). It turns plain-English or structured trading hypotheses into validated strategy definitions, runs causal next-open historical backtests, executes bounded out-of-sample parameter sweeps, and models multi-asset tail risk with seeded Cholesky Monte Carlo simulations.

- Live product: [https://girnt.com](https://girnt.com)
- Strategy Marketplace: [https://girnt.com/marketplace](https://girnt.com/marketplace)
- Strategy Cup #1: [https://girnt.com/marketplace/cup](https://girnt.com/marketplace/cup)
- Changelog & Atom feed: [https://girnt.com/changelog](https://girnt.com/changelog) · [https://girnt.com/feed.xml](https://girnt.com/feed.xml)
- OpenAPI 3.1 & LLM manifest: [https://girnt.com/openapi.json](https://girnt.com/openapi.json) · [https://girnt.com/llms.txt](https://girnt.com/llms.txt)
- X: [@GirntAI](https://x.com/GirntAI)

## Onchain Identity ($GRNT on Robinhood Chain)

- Token: `$GRNT` (`Girnt`)
- Network: Robinhood Chain Mainnet (`Chain ID 4663`, `eip155:4663`)
- Contract Address (`CA`): `0x5da02dc452ec690b6f96e14acc84f754c25fd97f`
- CAIP-10: `eip155:4663:0x5da02dc452ec690b6f96e14acc84f754c25fd97f`
- Explorer (Verified Source): [https://robinhoodchain.blockscout.com/token/0x5da02dc452ec690b6f96e14acc84f754c25fd97f](https://robinhoodchain.blockscout.com/token/0x5da02dc452ec690b6f96e14acc84f754c25fd97f)
- Launchpad: [https://ponsfamily.com/launchpad/0x5da02dc452ec690b6f96e14acc84f754c25fd97f](https://ponsfamily.com/launchpad/0x5da02dc452ec690b6f96e14acc84f754c25fd97f)

Holding `$GRNT` in a non-custodial EVM wallet unlocks live onchain verified compute tiers (`Observer`, `Researcher`, `Strategist`, `Autonomous Desk`) with up to unlimited daily runs, 5,000 historical bars, 500 grid evaluations, 10,000 Monte Carlo paths, 50 Agent API keys, and 0% CPU and AI surcharge, with zero staking locks.

## Repository Architecture

- `packages/strategy-schema`: Allowlisted strategy AST, Zod validation, curated Strategy Marketplace regime templates, and canonical SHA-256 definition hash
- `packages/quant-engine`: Causal indicators (SMA, EMA, RSI, MACD, Bollinger Bands, Momentum, ATR, Volume), next-open backtests, warmed-up chronological splits, automatic held-out `overfitCheck` verdicts, 10-market generalization scans (`summarizeCrossMarketScan`), automatic `executionStress` fee and slippage sweeps (`0 to 100 bps` + breakeven bps ceiling), automatic `regimeAttribution` across Bull, Sideways, and Bear phases, automatic `parameterCliff` `-20% to +20%` neighbor stability checks, automatic `outlierDependency` Ex-Top-1 and Ex-Top-3 winner strips, bounded grid optimization, and seeded Cholesky Monte Carlo
- `packages/sdk`: Typed TypeScript client and stdio Model Context Protocol adapter
- `src`: React 19 quantitative workspace, Strategy Lab, Strategy Marketplace, Strategy Cup leaderboard, market browser, `$GRNT` tier telemetry, and procedural trajectory canvas
- `worker`: Hono Cloudflare Worker API, Strategy Marketplace verifier (`worker/services/marketplace.ts`), Strategy Cup forward paper scorer (`worker/services/strategy-cup.ts`), live ERC-20 `$GRNT` holder tier verifier (`worker/services/holder-tiers.ts`), guest trial gate (`worker/services/free-trial.ts`), OpenAPI 3.1 spec, Atom feed, and 15-tool MCP endpoint
- `contracts`: Non-custodial Solidity USDG payment router (`GirntComputePaymentRouter.sol`)
- `gpu-worker`: Optional CUDA Monte Carlo worker and CPU/GPU parity harness
- `supabase/migrations`: PostgreSQL schema and Row Level Security policies
- `tests`: Automated Vitest suites covering quant math, API auth, holder tiers, guest trial limits, USDG payment verification, and React UI

## Local Development

```bash
cp .env.example .env
cp .env.example .dev.vars
npm install
npm run dev
```

Quality checks and automated tests:

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

## Non-Custodial Scope & Disclosures

Girnt does not place brokerage orders, custody customer funds, or execute arbitrary untrusted code. Historical backtests and simulated probability distributions are hypothetical mathematical outputs and do not constitute financial advice.

## License

MIT. See [LICENSE](LICENSE) and [CHANGELOG.md](CHANGELOG.md).
