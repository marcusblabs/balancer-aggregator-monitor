// Normalized quote / route data shared by every aggregator fetcher.

export interface RouteHop {
  /** Pool / pair address if known. Lowercased. */
  poolAddress?: string
  /** Aggregator-internal protocol/dex label, e.g. "BALANCER_V3", "UNISWAP_V3". */
  protocol?: string
  tokenIn?: string
  tokenOut?: string
  /** Percent of the trade routed via this hop (0-100), if reported. */
  share?: number
}

export type IntegrationStatus =
  | 'integrated' // aggregator's optimal route includes the target pool
  | 'routed-around' // aggregator returned a quote but route does not touch the pool
  | 'error' // API failure / no route / insufficient liquidity
  | 'needs-key' // user has not provided an API key for this aggregator
  | 'unknown' // route could not be parsed

export interface QuoteResult {
  amountOut: bigint | null
  /** True iff `routeHops` contains the target pool address. Null if unparseable. */
  usesPool: boolean | null
  routeHops: RouteHop[]
  status: IntegrationStatus
  /** Human-readable error / status message. */
  message: string
  /** Estimated gas units for the swap, if the API reports it. */
  gas?: bigint
  /** Raw response (last 4KB cap on storage). For debugging in RouteInspector. */
  raw?: unknown
  /** When the quote was obtained, ms epoch. */
  fetchedAt: number
}

export interface QuoteRequest {
  chainSlug: string
  poolAddress: string // lowercased
  tokenIn: { address: string; decimals: number; symbol: string }
  tokenOut: { address: string; decimals: number; symbol: string }
  amountIn: bigint
  /** When 'balancer', force the aggregator to route only through Balancer V3
   * sources. The integration check: if this errors, the aggregator's Balancer
   * V3 integration is broken or missing. Unset means open routing. */
  restrictTo?: 'balancer'
  // Some aggregators want a slippage cap or recipient. We pass safe defaults internally.
  signal?: AbortSignal
}

export interface AggregatorAdapter {
  id: string
  name: string
  needsKey?: boolean
  /** Set of chain slugs supported. */
  supports: (chainSlug: string) => boolean
  fetchQuote: (req: QuoteRequest, ctx: AggregatorContext) => Promise<QuoteResult>
}

export interface AggregatorContext {
  apiKeys: Record<string, string | undefined> // keyed by adapter id
}

/** Helper: true if `routeHops` contains an entry whose poolAddress matches `target`. */
export function routeUsesPool(hops: RouteHop[], target: string): boolean {
  const t = target.toLowerCase()
  return hops.some((h) => h.poolAddress?.toLowerCase() === t)
}

/** Slice raw response so it doesn't bloat localStorage / state. */
export function trimRaw(raw: unknown, limit = 4096): unknown {
  try {
    const s = JSON.stringify(raw)
    if (s.length <= limit) return raw
    return s.slice(0, limit) + '…[truncated]'
  } catch {
    return undefined
  }
}
