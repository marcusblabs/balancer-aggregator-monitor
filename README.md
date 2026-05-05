# Balancer Aggregator & Solver Monitor

Live integration check for DEX aggregators against Balancer v3 pools. For each
pool in the watch-list, every aggregator is queried for its optimal route on
the swap, and we inspect that route to answer one question:

> **Did the aggregator's best route actually go through the Balancer pool?**

Results are labelled per row:

| Badge            | Meaning                                                       |
| ---------------- | ------------------------------------------------------------- |
| ✅ Integrated    | aggregator's route includes the target pool                   |
| ⚠️ Routed around | aggregator returned a quote, but routed via other DEXes       |
| ❌ Error         | API failed, no route, or insufficient liquidity               |
| 🔑 Needs key     | aggregator requires an API key (1inch, 0x) — paste in Settings |

Secondary columns: `amountOut` (formatted with token decimals) and `Δ vs pool`
(percentage above/below the on-chain Balancer-direct quote — i.e. is the
aggregator's integrated quote actually competitive with what the pool itself
would price?).

Pure static SPA. No backend. Hosted on GitHub Pages.

## Aggregators covered

- **Balancer SOR** — `api-v3.balancer.fi` GraphQL.
- **KyberSwap**   — `aggregator-api.kyberswap.com`.
- **Paraswap**    — `api.paraswap.io` v6.2.
- **Odos**        — `api.odos.xyz` SOR v2.
- **OpenOcean**   — `open-api.openocean.finance` v4. *Free tier is 1 req/sec; heavy refresh can hit a 1-hour cooldown.*
- **1inch**       — `api.1inch.dev` v6.0. **Requires user-supplied API key.**
- **0x**          — `api.0x.org` permit2 / v2. **Requires user-supplied API key.**

API keys are stored in `localStorage` only and sent only to their respective
aggregator. They never leave the browser.

## Run locally

```bash
pnpm install
pnpm dev      # http://localhost:5173
```

The app initialises with 15 seed pools parsed from
[go-monitoring.fly.dev](https://go-monitoring.fly.dev/) — the existing
internal monitor this project replaces. Use **+ Add pool** to monitor
additional pools; the watch-list is persisted to `localStorage` and can be
exported / imported as JSON via Settings.

## Deploy to GitHub Pages

The repo includes a workflow at `.github/workflows/deploy.yml` that builds and
publishes to GitHub Pages on every push to `main`. To enable:

1. Push the repo to GitHub.
2. **Settings → Pages → Source: GitHub Actions**.
3. Push to `main`. The workflow infers the base path from the repo name, so the
   site lands at `https://<user>.github.io/<repo>/`.

To preview the production bundle locally with the same base path:

```bash
GH_PAGES_BASE=/balancer-aggregator-monitor/ pnpm build
pnpm preview
```

## Architecture

```
src/
├── chains.ts                  # 8-chain registry (RPC + Balancer slugs)
├── aggregators/
│   ├── types.ts              # QuoteResult shape — amountOut + usesPool + routeHops
│   ├── _util.ts              # ok/err helpers, withTimeout
│   ├── kyberswap.ts          # one file per aggregator; each parses its own
│   ├── openocean.ts          #   route shape and reports usesPool
│   ├── odos.ts
│   ├── paraswap.ts
│   ├── balancerSor.ts
│   ├── oneinch.ts            # key-gated (settings.apiKeys.oneinch)
│   ├── zerox.ts              # key-gated (settings.apiKeys.zerox)
│   └── index.ts              # ADAPTERS registry
├── onchain/
│   ├── balancerDirect.ts     # SOR baseline — what the Balancer pool would price
│   └── erc20.ts              # decimals/symbol via viem + public RPC
├── lib/
│   ├── refresh.ts            # orchestrator with per-adapter rate limits
│   ├── limit.ts              # concurrency limiter w/ min-interval spacing
│   ├── format.ts             # formatAmount, deltaPct, timeAgo
│   └── compareHtml.ts        # parser for go-monitoring.fly.dev's HTML
├── store/
│   ├── pools.ts              # localStorage-persisted watch-list
│   ├── settings.ts           # API keys + auto-refresh interval
│   └── quotes.ts             # in-memory quote cache (cleared on reload)
├── components/
│   ├── PoolCard.tsx          # one card per pool; integration badge per solver
│   ├── SolverRow.tsx         # individual solver row + RouteInspector toggle
│   ├── RouteInspector.tsx    # per-row expand: hops with target-pool highlight
│   ├── ChainFilter.tsx
│   ├── AddPoolDialog.tsx     # add/edit pool + auto-detect token decimals
│   └── SettingsDialog.tsx    # API keys, interval, import/export pools
├── views/
│   ├── MonitorView.tsx       # /
│   └── CompareView.tsx       # /compare — side-by-side vs go-monitoring.fly.dev
└── data/
    └── seedPools.json        # 15 default pools (committed)
```

## Why not just use `go-monitoring.fly.dev`?

- Static, runs entirely in your browser — no backend to maintain.
- Live quotes (the existing monitor's data can be hours stale).
- Pool addresses, tokens, and decimals are formatted; raw wei integers are gone.
- Per-row "Refresh" without full page reload; auto-refresh interval available.
- Add / edit / remove pools at runtime; export/import the watch-list as JSON.
- Headline metric is **integration**, not just price — the badge tells you
  whether the aggregator's route actually touched the pool, which is what you
  care about when verifying integrations.

## Limitations

- **OpenOcean rate limits** are aggressive; with the default 1.1 s spacing,
  a full refresh of 15 pools takes ~17 s and may still trip the daily cap.
  Use Refresh on individual pools rather than Refresh All if this happens.
- **Odos and 1inch don't expose pool addresses** in their route metadata.
  The integration check matches on protocol label (`BALANCER_V3*`) plus
  matching tokenIn/tokenOut endpoints, which is unambiguous in practice but
  technically heuristic.
- **Hyper, Monad, Plasma**: only Balancer SOR is wired up; aggregators don't
  yet support these chains. Pools on those chains will mostly show "does not
  support chain" outside Balancer SOR.
