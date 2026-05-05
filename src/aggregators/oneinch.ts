import type { AggregatorAdapter, RouteHop } from './types'
import { err, ok, lower, DEFAULT_FETCH_TIMEOUT, withTimeout } from './_util'
import { CHAINS } from '../chains'

// 1inch v6 swap API. Requires Authorization: Bearer <key> from dev.1inch.dev.
// Route shape: protocols[][][] (3D array — paths × chunks × hops). Each hop carries
// `name`, `fromTokenAddress`, `toTokenAddress`, plus `part` (percent share).

const SUPPORTED_CHAINS = new Set([
  'mainnet', 'arbitrum', 'base', 'avax', 'gnosis',
])

export const oneinch: AggregatorAdapter = {
  id: 'oneinch',
  name: '1inch',
  needsKey: true,
  supports: (chain) => SUPPORTED_CHAINS.has(chain),

  async fetchQuote(req, ctx) {
    const apiKey = ctx.apiKeys.oneinch?.trim()
    if (!apiKey) {
      return {
        amountOut: null,
        usesPool: null,
        routeHops: [],
        status: 'needs-key',
        message: 'Add a 1inch API key in Settings (dev.1inch.dev)',
        fetchedAt: Date.now(),
      }
    }

    const chain = CHAINS[req.chainSlug]
    if (!chain || !SUPPORTED_CHAINS.has(req.chainSlug)) {
      return err(`1inch does not support chain: ${req.chainSlug}`)
    }

    const ONEINCH_BAL_PROTOCOLS = [
      'BALANCER_V3', 'BALANCER_V3_STABLE', 'BALANCER_V3_WEIGHTED',
      'BALANCER_V3_STABLE_SURGE', 'BALANCER_V3_GYRO', 'BALANCER_V3_GYRO_ECLP',
      'BALANCER_V3_GYRO_3CLP', 'BALANCER_V3_RECLAMM', 'BALANCER_V3_QUANTAMM',
    ].join(',')
    const restrictParam = req.restrictTo === 'balancer' ? `&protocols=${ONEINCH_BAL_PROTOCOLS}` : ''
    const url = `https://api.1inch.dev/swap/v6.0/${chain.id}/quote?src=${req.tokenIn.address}&dst=${req.tokenOut.address}&amount=${req.amountIn.toString()}&includeProtocols=true&includeGas=true${restrictParam}`

    let json: unknown
    try {
      const r = await withTimeout(
        fetch(url, {
          headers: {
            authorization: `Bearer ${apiKey}`,
            accept: 'application/json',
          },
          signal: req.signal,
        }),
        DEFAULT_FETCH_TIMEOUT,
        req.signal,
      )
      json = await r.json().catch(() => ({}))
      if (r.status === 401 || r.status === 403) return err('1inch: invalid / missing API key', json)
      if (!r.ok) {
        const msg = (json as { description?: string; message?: string })?.description ?? (json as { message?: string }).message ?? `HTTP ${r.status}`
        return err(msg, json)
      }
    } catch (e) {
      return err(`fetch failed: ${(e as Error).message}`)
    }

    const j = json as OneInchResp
    const dst = j.dstAmount ?? j.toAmount ?? j.toTokenAmount
    if (!dst) return err('missing destination amount', json)

    const hops: RouteHop[] = []
    for (const path of j.protocols ?? []) {
      for (const chunk of path) {
        for (const hop of chunk) {
          hops.push({
            protocol: hop.name,
            tokenIn: hop.fromTokenAddress ? lower(hop.fromTokenAddress) : undefined,
            tokenOut: hop.toTokenAddress ? lower(hop.toTokenAddress) : undefined,
            share: hop.part,
          })
        }
      }
    }

    // 1inch doesn't expose pool addresses — match by protocol name (BALANCER_V3*) AND
    // matching tokenIn/tokenOut endpoints, same heuristic as Odos.
    const tIn = req.tokenIn.address.toLowerCase()
    const tOut = req.tokenOut.address.toLowerCase()
    const matched = hops.some((h) => {
      const lbl = (h.protocol ?? '').toUpperCase()
      if (!lbl.includes('BALANCER') || !lbl.includes('V3')) return false
      const a = h.tokenIn ?? ''
      const b = h.tokenOut ?? ''
      return (a === tIn && b === tOut) || (a === tOut && b === tIn)
    })

    if (matched) {
      hops.push({
        poolAddress: lower(req.poolAddress),
        protocol: 'Balancer V3 (matched by 1inch protocol label)',
        tokenIn: tIn,
        tokenOut: tOut,
      })
    }

    let amountOut: bigint
    try {
      amountOut = BigInt(dst)
    } catch {
      return err('amountOut not numeric', json)
    }
    const result = ok(amountOut, hops, req.poolAddress, json)
    if (j.gas) result.gas = BigInt(j.gas)
    return result
  },
}

interface OneInchResp {
  dstAmount?: string
  toAmount?: string
  toTokenAmount?: string
  gas?: string
  protocols?: Array<
    Array<
      Array<{
        name?: string
        part?: number
        fromTokenAddress?: string
        toTokenAddress?: string
      }>
    >
  >
}
