import type { PoolConfig } from '../store/pools'
import { useQuotesStore } from '../store/quotes'
import { useSettingsStore } from '../store/settings'
import { ADAPTERS, ADAPTERS_BY_ID } from '../aggregators'
import type { QuoteRequest, QuoteResult } from '../aggregators/types'
import { quoteBalancerDirect } from '../onchain/balancerDirect'
import { configureLimit, limit } from './limit'

// Per-adapter max in-flight requests + min-interval between starts.
// Tuned to stay under each API's per-IP rate limit when 15+ pools refresh together.
// We make TWO calls per (pool, adapter) — restricted + market — so the
// effective request rate per adapter is 2x pool concurrency.
const ADAPTER_CONCURRENCY: Record<string, number> = {
  openocean: 1,
  paraswap: 3,
  kyberswap: 3,
  odos: 3,
  'balancer-sor': 3,
  oneinch: 2,
  zerox: 2,
}
const DEFAULT_ADAPTER_CONCURRENCY = 2
const BALANCER_DIRECT_CONCURRENCY = 3

// Configure spacing once. OpenOcean's free tier is documented as 1 req/sec —
// we make 2 calls per pool, so the effective spacing is 2.2s/pool.
configureLimit('adapter:openocean', { minIntervalMs: 1100 })
configureLimit('balancer-fi', { minIntervalMs: 200 })

function buildReq(pool: PoolConfig, restrictTo: 'balancer' | undefined, signal?: AbortSignal): QuoteRequest {
  let amountIn: bigint
  try {
    amountIn = BigInt(pool.amountIn)
  } catch {
    amountIn = 0n
  }
  return {
    chainSlug: pool.chainSlug,
    poolAddress: pool.poolAddress.toLowerCase(),
    tokenIn: { ...pool.tokenIn },
    tokenOut: { ...pool.tokenOut },
    amountIn,
    restrictTo,
    signal,
  }
}

async function fetchOnce(
  adapterId: string,
  req: QuoteRequest,
): Promise<QuoteResult> {
  const adapter = ADAPTERS_BY_ID[adapterId]
  const settings = useSettingsStore.getState()
  const max = ADAPTER_CONCURRENCY[adapterId] ?? DEFAULT_ADAPTER_CONCURRENCY
  const innerCall = () => adapter.fetchQuote(req, { apiKeys: settings.apiKeys })
  // Adapters that hit api-v3.balancer.fi share a global limiter alongside the
  // direct on-chain SOR call.
  const wrapper = adapterId === 'balancer-sor'
    ? () => limit('balancer-fi', 3, innerCall)
    : innerCall
  try {
    let result = await limit(`adapter:${adapterId}`, max, wrapper)
    if (result.status === 'error' && /failed to fetch|timeout|HTTP 5\d\d/i.test(result.message)) {
      await new Promise((r) => setTimeout(r, 600))
      result = await limit(`adapter:${adapterId}`, max, wrapper)
    }
    return result
  } catch (e) {
    return {
      amountOut: null,
      usesPool: null,
      routeHops: [],
      status: 'error',
      message: (e as Error).message,
      fetchedAt: Date.now(),
    }
  }
}

/** Run BOTH the Balancer-restricted call (integration check) and the
 *  unrestricted market call for one adapter. Stores both results. */
export async function refreshOne(
  pool: PoolConfig,
  adapterId: string,
  signal?: AbortSignal,
): Promise<void> {
  if (!ADAPTERS_BY_ID[adapterId]) return
  const store = useQuotesStore.getState()
  store.setInflight(pool.id, adapterId, true)

  // Balancer SOR is inherently Balancer-only — no separate market call.
  if (adapterId === 'balancer-sor') {
    const restricted = await fetchOnce(adapterId, buildReq(pool, undefined, signal))
    store.setQuote(pool.id, adapterId, 'restricted', restricted)
    store.setQuote(pool.id, adapterId, 'market', restricted)
    store.setInflight(pool.id, adapterId, false)
    return
  }

  const [restricted, market] = await Promise.all([
    fetchOnce(adapterId, buildReq(pool, 'balancer', signal)),
    fetchOnce(adapterId, buildReq(pool, undefined, signal)),
  ])
  store.setQuote(pool.id, adapterId, 'restricted', restricted)
  store.setQuote(pool.id, adapterId, 'market', market)
  store.setInflight(pool.id, adapterId, false)
}

export async function refreshBalancerDirect(pool: PoolConfig, signal?: AbortSignal) {
  const store = useQuotesStore.getState()
  store.setBalancerDirectInflight(pool.id, true)
  const q = await limit('balancer-fi', BALANCER_DIRECT_CONCURRENCY, () =>
    quoteBalancerDirect({
      chainSlug: pool.chainSlug,
      poolAddress: pool.poolAddress.toLowerCase(),
      tokenIn: { address: pool.tokenIn.address, decimals: pool.tokenIn.decimals },
      tokenOut: { address: pool.tokenOut.address, decimals: pool.tokenOut.decimals },
      amountIn: bigOrZero(pool.amountIn),
      signal,
    }),
  )
  store.setBalancerDirect(pool.id, q)
}

function bigOrZero(s: string): bigint {
  try { return BigInt(s) } catch { return 0n }
}

/** Refresh every adapter that supports the pool's chain, plus the on-chain
 * Balancer-direct quote, in parallel. Resolves when all settle. */
export async function refreshPool(pool: PoolConfig, signal?: AbortSignal): Promise<void> {
  const store = useQuotesStore.getState()
  const adapterIds = ADAPTERS.filter((a) => a.supports(pool.chainSlug)).map((a) => a.id)
  const tasks: Promise<unknown>[] = adapterIds.map((id) => refreshOne(pool, id, signal))
  tasks.push(refreshBalancerDirect(pool, signal))
  await Promise.allSettled(tasks)
  store.markRefreshed(pool.id)
}

/** Refresh all pools. Per-adapter limits handle rate-limiting; pool-level
 * concurrency is generous so one slow chain doesn't block others. */
export async function refreshAll(pools: PoolConfig[], poolConcurrency = 6, signal?: AbortSignal) {
  const queue = [...pools]
  const workers = Array.from({ length: Math.min(poolConcurrency, queue.length) }, async () => {
    while (queue.length) {
      const pool = queue.shift()!
      if (signal?.aborted) return
      await refreshPool(pool, signal)
    }
  })
  await Promise.allSettled(workers)
}
