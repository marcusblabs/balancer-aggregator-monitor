import type { AggregatorAdapter, RouteHop } from './types'
import { err, ok, lower, DEFAULT_FETCH_TIMEOUT, withTimeout } from './_util'

// KyberSwap aggregator. Public, CORS-OK, no auth.
// Route shape: data.routeSummary.route[ pathIdx ][ hopIdx ].{ pool, tokenIn, tokenOut, exchange, amountOut }

const SLUGS: Record<string, string> = {
  mainnet: 'ethereum',
  arbitrum: 'arbitrum',
  base: 'base',
  avax: 'avalanche',
  gnosis: 'gnosis',
  // KyberSwap does not currently support Hyper, Monad, Plasma — return needs-key/error
}

export const kyberswap: AggregatorAdapter = {
  id: 'kyberswap',
  name: 'KyberSwap',
  supports: (chain) => chain in SLUGS,

  async fetchQuote(req) {
    const slug = SLUGS[req.chainSlug]
    if (!slug) return err(`KyberSwap does not support chain: ${req.chainSlug}`)

    // KyberSwap source IDs for every Balancer V3 pool flavour. We include both
    // canonical and alias names defensively — KyberSwap accepts all of them.
    const BAL_SOURCES = [
      'balancer-v3-stable', 'balancer-v3-stable-surge', 'balancer-v3-weighted',
      'balancer-v3-eclp', 'balancer-v3-3clp',
      'balancer-v3-gyro-eclp', 'balancer-v3-gyro-3clp',
      'balancer-v3-gyroscope-eclp', 'balancer-v3-gyroscope-3clp',
      'balancer-v3-quant', 'balancer-v3-quantamm',
      'balancer-v3-recl-amm', 'balancer-v3-reclamm',
      'balancer-v3-btf',
    ].join(',')
    const restrictParam = req.restrictTo === 'balancer' ? `&includedSources=${BAL_SOURCES}` : ''
    const url = `https://aggregator-api.kyberswap.com/${slug}/api/v1/routes?tokenIn=${req.tokenIn.address}&tokenOut=${req.tokenOut.address}&amountIn=${req.amountIn.toString()}&saveGas=false&gasInclude=true${restrictParam}`
    let json: unknown
    try {
      const r = await withTimeout(
        fetch(url, {
          headers: {
            'x-client-id': 'balancer-aggregator-monitor',
            accept: 'application/json',
          },
          signal: req.signal,
        }),
        DEFAULT_FETCH_TIMEOUT,
        req.signal,
      )
      const text = await r.text()
      if (!r.ok) return err(`HTTP ${r.status}: ${text.slice(0, 160)}`, text)
      try { json = JSON.parse(text) }
      catch { return err(`non-JSON response: ${text.slice(0, 120)}`, text) }
    } catch (e) {
      return err(`fetch failed: ${(e as Error).message}`)
    }

    const j = json as KyberResp
    if (j.code !== 0) return err(j.message ?? 'unknown error', json)

    const summary = j.data?.routeSummary
    if (!summary) return err('missing routeSummary', json)

    const hops: RouteHop[] = []
    for (const path of summary.route ?? []) {
      for (const hop of path) {
        hops.push({
          poolAddress: lower(hop.pool),
          protocol: hop.exchange ?? hop.poolType,
          tokenIn: lower(hop.tokenIn),
          tokenOut: lower(hop.tokenOut),
        })
      }
    }

    let amountOut: bigint
    try {
      amountOut = BigInt(summary.amountOut)
    } catch {
      return err('amountOut not numeric', json)
    }

    const gas = summary.gas ? safeBigInt(summary.gas) : undefined
    return ok(amountOut, hops, req.poolAddress, json, gas !== undefined ? { gas } : {})
  },
}

function safeBigInt(s: string): bigint | undefined {
  try {
    return BigInt(s)
  } catch {
    return undefined
  }
}

interface KyberResp {
  code: number
  message?: string
  data?: {
    routeSummary?: {
      amountOut: string
      gas?: string
      route?: Array<
        Array<{
          pool: string
          tokenIn: string
          tokenOut: string
          exchange?: string
          poolType?: string
        }>
      >
    }
  }
}
