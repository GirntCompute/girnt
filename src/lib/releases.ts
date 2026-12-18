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
