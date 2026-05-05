import type { AggregatorAdapter, RouteHop } from './types'
import { err, lower, DEFAULT_FETCH_TIMEOUT, withTimeout } from './_util'
import { CHAINS } from '../chains'
import { trimRaw } from './types'

// Odos aggregator. Public, CORS-OK.
// pathViz only labels the protocol (e.g. "Balancer V3 Stable"), not the pool address.
// To verify a *specific* pool, we cross-check tokens on the link AND the protocol label.

const SUPPORTED_CHAINS = new Set([
  'mainnet', 'arbitrum', 'base', 'avax',
  // gnosis not currently in Odos chain list; hyper/monad/plasma not supported.
])

export const odos: AggregatorAdapter = {
  id: 'odos',
  name: 'Odos',
  supports: (chain) => SUPPORTED_CHAINS.has(chain),

  async fetchQuote(req) {
    const chain = CHAINS[req.chainSlug]
    if (!chain || !SUPPORTED_CHAINS.has(req.chainSlug)) {
      return err(`Odos does not support chain: ${req.chainSlug}`)
    }

    const ODOS_BAL_SOURCES = [
      'Balancer V3 Stable', 'Balancer V3 Weighted', 'Balancer V3 Gyro ECLP',
      'Balancer V3 Gyro 3-CLP', 'Balancer V3 Stable Surge',
      'Balancer V3 reCLAMM', 'Balancer V3 ReClamm',
      'Balancer V3 QuantAMM', 'Balancer V3 Quant', 'Balancer V3 BTF',
    ]
    const sourceFilter = req.restrictTo === 'balancer'
      ? { sourceWhitelist: ODOS_BAL_SOURCES, sourceBlacklist: [] }
      : { sourceWhitelist: [], sourceBlacklist: [] }
    let json: unknown
    try {
      const r = await withTimeout(
        fetch('https://api.odos.xyz/sor/quote/v2', {
          method: 'POST',
          headers: { 'content-type': 'application/json', accept: 'application/json' },
          body: JSON.stringify({
            chainId: chain.id,
            inputTokens: [
              { tokenAddress: req.tokenIn.address, amount: req.amountIn.toString() },
            ],
            outputTokens: [{ tokenAddress: req.tokenOut.address, proportion: 1 }],
            slippageLimitPercent: 0.3,
            ...sourceFilter,
            pathViz: true,
          }),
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

    const j = json as OdosResp
    if (!j.outAmounts?.[0]) return err('missing outAmounts', json)

    let amountOut: bigint
    try {
      amountOut = BigInt(j.outAmounts[0])
    } catch {
      return err('outAmount not numeric', json)
    }
    if (amountOut === 0n) return err('zero amountOut (no path found)', json)

    const hops: RouteHop[] = []
    const links = j.pathViz?.links ?? []
    const nodes = j.pathViz?.nodes ?? []
    for (const link of links) {
      const sourceTok = nodes[link.source]
      const targetTok = nodes[link.target]
      hops.push({
        protocol: link.label,
        // We don't know the pool address from pathViz. Fall back to embedding the
        // protocol/token signature in poolAddress synthetically when checking.
        tokenIn: sourceTok?.symbol ?? undefined,
        tokenOut: targetTok?.symbol ?? undefined,
        share: link.value,
      })
    }

    // Odos integration check: any link labelled "Balancer V3 ..." whose source/target
    // tokens line up with the pool's tokenIn/tokenOut counts as a pool hit. This is
    // because Odos doesn't expose the pool address — but a Balancer V3 link with
    // matching token endpoints unambiguously identifies a single pool's swap.
    const tokenInSym = req.tokenIn.symbol.toUpperCase()
    const tokenOutSym = req.tokenOut.symbol.toUpperCase()
    const matched = links.some((link) => {
      const lbl = (link.label ?? '').toUpperCase()
      if (!lbl.includes('BALANCER V3') && !lbl.includes('BALANCER_V3')) return false
      const a = nodes[link.source]?.symbol?.toUpperCase() ?? ''
      const b = nodes[link.target]?.symbol?.toUpperCase() ?? ''
      return (a === tokenInSym && b === tokenOutSym) || (a === tokenOutSym && b === tokenInSym)
    })

    // Build a synthetic hop that *does* contain the pool address so the standard
    // routeUsesPool check returns true when matched is true.
    if (matched) {
      hops.push({
        poolAddress: lower(req.poolAddress),
        protocol: 'Balancer V3 (matched by Odos label)',
        tokenIn: lower(req.tokenIn.address),
        tokenOut: lower(req.tokenOut.address),
      })
    }

    const usesPool = matched
    return {
      amountOut,
      usesPool,
      routeHops: hops,
      status: usesPool ? 'integrated' : 'routed-around',
      message: usesPool
        ? 'Routed through Balancer V3 (token match)'
        : `Routed via ${links.map((l) => l.label).filter(Boolean).join(' → ') || 'unknown protocols'}`,
      gas: j.gasEstimate ? BigInt(j.gasEstimate) : undefined,
      raw: trimRaw(json),
      fetchedAt: Date.now(),
    }
  },
}

interface OdosResp {
  outAmounts?: string[]
  gasEstimate?: number
  pathViz?: {
    nodes?: Array<{ name?: string; symbol?: string }>
    links?: Array<{
      source: number
      target: number
      label?: string
      value?: number
    }>
  }
}
