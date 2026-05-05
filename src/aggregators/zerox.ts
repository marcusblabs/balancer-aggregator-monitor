import type { AggregatorAdapter, RouteHop } from './types'
import { err, ok, lower, DEFAULT_FETCH_TIMEOUT, withTimeout } from './_util'
import { CHAINS } from '../chains'

// 0x Swap API v2 (permit2). Requires `0x-api-key` header from 0x.org/docs/api.
// Route shape: route.fills[].{ source, poolAddress, ... }

const SUPPORTED_CHAINS = new Set([
  'mainnet', 'arbitrum', 'base', 'avax',
])

export const zerox: AggregatorAdapter = {
  id: 'zerox',
  name: '0x',
  needsKey: true,
  supports: (chain) => SUPPORTED_CHAINS.has(chain),

  async fetchQuote(req, ctx) {
    const apiKey = ctx.apiKeys.zerox?.trim()
    if (!apiKey) {
      return {
        amountOut: null,
        usesPool: null,
        routeHops: [],
        status: 'needs-key',
        message: 'Add a 0x API key in Settings (0x.org/docs/api)',
        fetchedAt: Date.now(),
      }
    }

    const chain = CHAINS[req.chainSlug]
    if (!chain || !SUPPORTED_CHAINS.has(req.chainSlug)) {
      return err(`0x does not support chain: ${req.chainSlug}`)
    }

    // Use the `price` endpoint (no taker required) for read-only quoting.
    const restrictParam = req.restrictTo === 'balancer' ? '&includedSources=Balancer_V3' : ''
    const url = `https://api.0x.org/swap/permit2/price?chainId=${chain.id}&sellToken=${req.tokenIn.address}&buyToken=${req.tokenOut.address}&sellAmount=${req.amountIn.toString()}${restrictParam}`
    let json: unknown
    try {
      const r = await withTimeout(
        fetch(url, {
          headers: { '0x-api-key': apiKey, '0x-version': 'v2', accept: 'application/json' },
          signal: req.signal,
        }),
        DEFAULT_FETCH_TIMEOUT,
        req.signal,
      )
      json = await r.json().catch(() => ({}))
      if (r.status === 401 || r.status === 403) return err('0x: invalid / missing API key', json)
      if (!r.ok) {
        const msg = (json as { reason?: string; message?: string })?.reason ?? (json as { message?: string }).message ?? `HTTP ${r.status}`
        return err(msg, json)
      }
    } catch (e) {
      return err(`fetch failed: ${(e as Error).message}`)
    }

    const j = json as ZeroXResp
    if (!j.buyAmount) return err('missing buyAmount', json)

    const hops: RouteHop[] = []
    for (const fill of j.route?.fills ?? []) {
      hops.push({
        poolAddress: fill.poolAddress ? lower(fill.poolAddress) : undefined,
        protocol: fill.source,
        tokenIn: fill.from ? lower(fill.from) : undefined,
        tokenOut: fill.to ? lower(fill.to) : undefined,
        share: fill.proportionBps ? fill.proportionBps / 100 : undefined,
      })
    }

    let amountOut: bigint
    try {
      amountOut = BigInt(j.buyAmount)
    } catch {
      return err('buyAmount not numeric', json)
    }

    return ok(amountOut, hops, req.poolAddress, json, j.gas ? { gas: BigInt(j.gas) } : {})
  },
}

interface ZeroXResp {
  buyAmount?: string
  gas?: string
  route?: {
    fills?: Array<{
      source?: string
      poolAddress?: string
      from?: string
      to?: string
      proportionBps?: number
    }>
  }
}
