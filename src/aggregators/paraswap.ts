import type { AggregatorAdapter, RouteHop } from './types'
import { err, ok, lower, DEFAULT_FETCH_TIMEOUT, withTimeout } from './_util'
import { CHAINS } from '../chains'

// Paraswap aggregator. Public, CORS-OK.
// Route shape: priceRoute.bestRoute[].swaps[].swapExchanges[].{ exchange, poolAddresses[], data.steps[] }

const SUPPORTED_CHAINS = new Set([
  'mainnet', 'arbitrum', 'base', 'avax', 'gnosis',
])

export const paraswap: AggregatorAdapter = {
  id: 'paraswap',
  name: 'Paraswap',
  supports: (chain) => SUPPORTED_CHAINS.has(chain),

  async fetchQuote(req) {
    const chain = CHAINS[req.chainSlug]
    if (!chain || !SUPPORTED_CHAINS.has(req.chainSlug)) {
      return err(`Paraswap does not support chain: ${req.chainSlug}`)
    }

    // maxImpact=100 disables Paraswap's default ESTIMATED_LOSS_GREATER_THAN_MAX_IMPACT
    // refusal which fires on legitimately illiquid Balancer pools. We're
    // monitoring, not executing.
    const restrictParam = req.restrictTo === 'balancer' ? '&includeDEXS=BalancerV3' : ''
    const url = `https://api.paraswap.io/prices?srcToken=${req.tokenIn.address}&destToken=${req.tokenOut.address}&amount=${req.amountIn.toString()}&srcDecimals=${req.tokenIn.decimals}&destDecimals=${req.tokenOut.decimals}&network=${chain.id}&side=SELL&version=6.2&maxImpact=100${restrictParam}`

    let json: unknown
    try {
      const r = await withTimeout(
        fetch(url, { headers: { accept: 'application/json' }, signal: req.signal }),
        DEFAULT_FETCH_TIMEOUT,
        req.signal,
      )
      const text = await r.text()
      if (!r.ok) return err(`HTTP ${r.status}: ${text.slice(0, 160)}`, text)
      try { json = JSON.parse(text) }
      catch { return err(`non-JSON response: ${text.slice(0, 120)}`, text) }
      const errMsg = (json as { error?: string })?.error
      if (errMsg) return err(errMsg, json)
    } catch (e) {
      return err(`fetch failed: ${(e as Error).message}`)
    }

    const j = json as PsResp
    if (!j.priceRoute) return err((j as { error?: string }).error ?? 'no priceRoute', json)

    const hops: RouteHop[] = []
    for (const route of j.priceRoute.bestRoute ?? []) {
      for (const swap of route.swaps ?? []) {
        for (const ex of swap.swapExchanges ?? []) {
          // Top-level pool addresses
          for (const addr of ex.poolAddresses ?? []) {
            hops.push({
              poolAddress: lower(addr),
              protocol: ex.exchange,
              tokenIn: lower(swap.srcToken),
              tokenOut: lower(swap.destToken),
              share: ex.percent,
            })
          }
          // Inner step pools (Balancer V3 uses sub-steps for buffers etc.)
          for (const step of (ex.data as { steps?: Array<{ pool?: string }> })?.steps ?? []) {
            if (step.pool) {
              hops.push({
                poolAddress: lower(step.pool),
                protocol: `${ex.exchange ?? '?'}/step`,
                tokenIn: lower(swap.srcToken),
                tokenOut: lower(swap.destToken),
              })
            }
          }
        }
      }
    }

    let amountOut: bigint
    try {
      amountOut = BigInt(j.priceRoute.destAmount)
    } catch {
      return err('destAmount not numeric', json)
    }
    const gas = j.priceRoute.gasCost ? safeBigInt(j.priceRoute.gasCost) : undefined
    return ok(amountOut, hops, req.poolAddress, json, gas !== undefined ? { gas } : {})
  },
}

function safeBigInt(s: string): bigint | undefined {
  try { return BigInt(s) } catch { return undefined }
}

interface PsResp {
  priceRoute?: {
    destAmount: string
    gasCost?: string
    bestRoute?: Array<{
      swaps?: Array<{
        srcToken: string
        destToken: string
        swapExchanges?: Array<{
          exchange?: string
          percent?: number
          poolAddresses?: string[]
          data?: unknown
        }>
      }>
    }>
  }
}
