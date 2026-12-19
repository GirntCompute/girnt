import { GIRNT_RELEASES } from "../src/lib/releases";
import {
  EXPLORER_TOKEN_BASE_URL,
  LAUNCHPAD_BASE_URL,
  TOKEN_CA,
  TOKEN_CHAIN_ID,
  TOKEN_CHAIN_NAME,
  TOKEN_TICKER,
} from "../src/lib/token";

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function buildAtomFeedXml(baseUrl = "https://girnt.com"): string {
  const updated = GIRNT_RELEASES[0]?.publishedIso ?? "2026-12-18T17:00:00Z";
  const entries = GIRNT_RELEASES.map((rel) => {
    const entryUrl = `${baseUrl}/changelog#${rel.tag}`;
    const bulletsHtml = `<ul>${rel.highlights
      .map((item) => `<li>${escapeXml(item)}</li>`)
      .join("")}</ul>`;
    const contentHtml = `<p>${escapeXml(rel.summary)}</p>${bulletsHtml}<p>GitHub Release: <a href="${escapeXml(
      rel.githubUrl
    )}">${escapeXml(rel.tag)}</a></p>`;

    return [
      "  <entry>",
      `    <id>${escapeXml(entryUrl)}</id>`,
      `    <title>${escapeXml(`${rel.date} · ${rel.tag} · ${rel.title}`)}</title>`,
      `    <link href="${escapeXml(entryUrl)}" rel="alternate" type="text/html" />`,
      `    <link href="${escapeXml(rel.githubUrl)}" rel="related" type="text/html" />`,
      `    <published>${escapeXml(rel.publishedIso)}</published>`,
      `    <updated>${escapeXml(rel.publishedIso)}</updated>`,
      "    <author><name>Girnt</name><uri>https://girnt.com</uri></author>",
      `    <summary>${escapeXml(rel.summary)}</summary>`,
      `    <content type="html">${escapeXml(contentHtml)}</content>`,
      "  </entry>",
    ].join("\n");
  }).join("\n");

  return [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<feed xmlns="http://www.w3.org/2005/Atom">',
    `  <id>${escapeXml(baseUrl)}/feed.xml</id>`,
    "  <title>Girnt Changelog</title>",
    "  <subtitle>Computational trading infrastructure releases and onchain updates on Robinhood Chain.</subtitle>",
    `  <link href="${escapeXml(baseUrl)}/feed.xml" rel="self" type="application/atom+xml" />`,
    `  <link href="${escapeXml(baseUrl)}/changelog" rel="alternate" type="text/html" />`,
    `  <updated>${escapeXml(updated)}</updated>`,
    "  <author>",
    "    <name>Girnt</name>",
    `    <uri>${escapeXml(baseUrl)}</uri>`,
    "  </author>",
    entries,
    "</feed>",
    "",
  ].join("\n");
}

export function buildLlmsTxt(baseUrl = "https://girnt.com", ca = TOKEN_CA): string {
  const cleanCa = ca || TOKEN_CA;
  return [
    "# Girnt",
    "",
    "> Computational trading infrastructure for humans and autonomous agents on Robinhood Chain.",
    "",
    "Girnt turns plain-English or structured trading hypotheses into validated AST strategy definitions, runs causal next-open historical backtests, executes bounded out-of-sample parameter sweeps, and models multi-asset tail risk via seeded Cholesky Monte Carlo simulations.",
    "",
    "## Canonical Identity & Onchain Verification",
    `- Website: ${baseUrl}`,
    "- GitHub Repository: https://github.com/GirntCompute/girnt",
    "- X (Twitter): https://x.com/GirntAI",
    `- Network: ${TOKEN_CHAIN_NAME} (Chain ID ${TOKEN_CHAIN_ID}, CAIP-2 eip155:${TOKEN_CHAIN_ID})`,
    `- Token (${TOKEN_TICKER}): ${cleanCa}`,
    `- CAIP-10 Identifier: eip155:${TOKEN_CHAIN_ID}:${cleanCa}`,
    `- Blockscout Explorer: ${EXPLORER_TOKEN_BASE_URL}${cleanCa}`,
    `- Pons Launchpad: ${LAUNCHPAD_BASE_URL}${cleanCa}`,
    "",
    "## Machine-Readable Discovery",
    `- Strategy Marketplace: ${baseUrl}/marketplace`,
    `- Strategy Cup #1 (live paper trading contest, Dec 28 2026 to Jan 3 2027): ${baseUrl}/marketplace/cup`,
    `- Strategy Cup Leaderboard API: ${baseUrl}/api/v1/marketplace/cup`,
    `- Changelog: ${baseUrl}/changelog`,
    `- Atom Release Feed: ${baseUrl}/feed.xml`,
    `- OpenAPI 3.1 Specification: ${baseUrl}/openapi.json`,
    `- MCP JSON-RPC 2.0 Endpoint: ${baseUrl}/api/v1/mcp`,
    `- System Telemetry Status: ${baseUrl}/api/v1/status`,
    `- Onchain Holder Tier Lookup: ${baseUrl}/api/v1/token/tier`,
    "",
    "## Core Packages (MIT Open Source)",
    "- `@girnt/strategy-schema`: Allowlisted indicator and rule AST, Zod validation, and canonical SHA-256 strategy hash.",
    "- `@girnt/quant-engine`: Causal technical indicators, next-open backtester, chronological splits, grid optimizer, and correlated Monte Carlo.",
    "- `@girnt/sdk`: Typed TypeScript client and Model Context Protocol stdio adapter.",
    "",
    "## $GRNT Non-Custodial Holder Tiers (Robinhood Chain 4663)",
    "- Observer (0 GRNT): 5 daily runs, 500 max bars, 36 grid runs, 1,000 Monte Carlo paths, 2 Agent API keys.",
    "- Researcher (250,000 GRNT): 25 daily runs, 1,500 max bars, 100 grid runs, 2,500 Monte Carlo paths, 25% compute quote discount, 5 Agent API keys.",
    "- Strategist (1,000,000 GRNT): 100 daily runs, 3,000 max bars, 250 grid runs, 5,000 Monte Carlo paths, 50% compute quote discount, 15 Agent API keys.",
    "- Autonomous Desk (5,000,000 GRNT): Unlimited daily runs, 5,000 max bars, 500 grid runs, 10,000 Monte Carlo paths, 0% CPU and AI surcharge, 50 Agent API keys.",
    "",
  ].join("\n");
}

export function buildRobotsTxt(baseUrl = "https://girnt.com"): string {
  return [
    "User-agent: *",
    "Allow: /",
    "",
    "User-agent: HeyResearchBot",
    "Allow: /",
    "",
    `Sitemap: ${baseUrl}/sitemap.xml`,
    "",
  ].join("\n");
}

export function buildSitemapXml(baseUrl = "https://girnt.com"): string {
  const lastmod = GIRNT_RELEASES[0]?.date ?? "2026-12-18";
  const routes = [
    { path: "/", priority: "1.0" },
    { path: "/marketplace", priority: "0.9" },
    { path: "/marketplace/cup", priority: "0.9" },
    { path: "/token", priority: "0.9" },
    { path: "/changelog", priority: "0.9" },
    { path: "/markets", priority: "0.8" },
    { path: "/compute", priority: "0.8" },
    { path: "/agents", priority: "0.8" },
    { path: "/pricing", priority: "0.7" },
    { path: "/docs", priority: "0.8" },
    { path: "/docs/api", priority: "0.8" },
    { path: "/status", priority: "0.7" },
    { path: "/feed.xml", priority: "0.7" },
    { path: "/openapi.json", priority: "0.7" },
    { path: "/llms.txt", priority: "0.7" },
  ];

  const urls = routes
    .map(
      (r) =>
        `  <url>\n    <loc>${escapeXml(`${baseUrl}${r.path}`)}</loc>\n    <lastmod>${lastmod}</lastmod>\n    <priority>${r.priority}</priority>\n  </url>`
    )
    .join("\n");

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    urls,
    "</urlset>",
    "",
  ].join("\n");
}

export function buildSecurityTxt(baseUrl = "https://girnt.com"): string {
  return [
    "Contact: https://github.com/GirntCompute/girnt/issues",
    "Contact: https://x.com/GirntAI",
    "Expires: 2027-12-31T23:59:59.000Z",
    "Preferred-Languages: en",
    `Canonical: ${baseUrl}/.well-known/security.txt`,
    `Policy: ${baseUrl}/terms`,
    "",
  ].join("\n");
}
