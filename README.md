# Girnt

**Compute your edge.**

Girnt is computational trading infrastructure for people and autonomous agents. It turns a trading idea into a validated strategy, tests it on real historical candles, and explores risk with deterministic simulation.

Live product: [girnt.com](https://girnt.com) · [@GrintAI](https://x.com/GrintAI)

## What is in this repository

- `packages/strategy-schema`: allowlisted strategy schema, Zod validation, and a stable definition hash
- `packages/quant-engine`: causal indicators, next-open backtests, chronological splits, bounded optimization, and seeded Monte Carlo
- `packages/sdk`: typed client and a stdio MCP adapter
- `src`: React 19 quantitative workspace, Strategy Lab, market browser, and procedural trajectory canvas
- `worker`: the HTTP API, market data adapters, quote and job orchestration, and the OpenAPI document
- `contracts`: optional non-custodial USDG payment router
- `gpu-worker`: optional CUDA worker, disabled until a real GPU provider is connected
- `supabase/migrations`: Postgres schema and row level security
- `tests`: engine, API, payment, and interface tests

## Run it locally

```bash
cp .env.example .env
cp .env.example .dev.vars
npm install
npm run dev
```

The app starts at `http://localhost:5173`. Crypto candles and Robinhood Stock Token metadata work without extra keys. Equities, natural language strategy synthesis, wallet QR login, and USDG payments stay off until the matching variables in `.env.example` are set.

```bash
npm run typecheck
npm test
npm run build
```

## What it does today

- Live crypto candles and Robinhood Stock Token references
- Deterministic backtests, parameter search, and correlated Monte Carlo on CPU
- Scoped agent API keys, an OpenAPI 3.1 document, and an MCP endpoint
- Optional USDG settlement on Robinhood Chain, off until payments are enabled

## What it does not do

Girnt does not place brokerage orders, hold customer funds, or run arbitrary user code. GPU acceleration is planned and is not enabled in the default configuration. Historical and simulated results are not financial advice.

## License

MIT. See [LICENSE](LICENSE).
