import { useMemo } from 'react'
import type { PoolConfig } from '../store/pools'
import { useQuotesStore } from '../store/quotes'
import { ADAPTERS } from '../aggregators'
import { SolverRow } from './SolverRow'
import { CHAINS } from '../chains'
import { formatAmount, shortAddr, timeAgo } from '../lib/format'
import { refreshOne, refreshBalancerDirect, refreshPool } from '../lib/refresh'

export function PoolCard({
  pool,
  onEdit,
  onRemove,
}: {
  pool: PoolConfig
  onEdit: () => void
  onRemove: () => void
}) {
  const status = useQuotesStore((s) => s.byPool[pool.id])
  const chain = CHAINS[pool.chainSlug]

  const adapters = useMemo(() => ADAPTERS.filter((a) => a.supports(pool.chainSlug)), [pool.chainSlug])

  const baseAmountOut = status?.balancerDirect?.amountOut ?? null

  // Winner: highest amountOut among integrated quotes that aren't degenerate.
  // We require the quote to be at least 50% of the Balancer-direct ground truth
  // (or, lacking that, the largest non-zero amountOut on the card) to be eligible.
  const winnerId = useMemo(() => {
    const integrated = adapters
      .map((a) => ({ id: a.id, q: status?.byAdapter[a.id] }))
      .filter((x) => x.q?.amountOut != null && x.q.status === 'integrated') as Array<{
        id: string
        q: { amountOut: bigint }
      }>
    if (!integrated.length) return undefined
    const reference = baseAmountOut ??
      integrated.reduce<bigint>((m, x) => (x.q.amountOut > m ? x.q.amountOut : m), 0n)
    const minEligible = reference / 2n // 50% of reference
    let bestId: string | undefined
    let bestVal: bigint | null = null
    for (const { id, q } of integrated) {
      if (q.amountOut < minEligible) continue
      if (bestVal == null || q.amountOut > bestVal) {
        bestVal = q.amountOut
        bestId = id
      }
    }
    return bestId
  }, [adapters, status, baseAmountOut])

  const amountIn = (() => {
    try { return BigInt(pool.amountIn) } catch { return 0n }
  })()
  const inflightCount = status ? status.inflight.size + (status.balancerDirectInflight ? 1 : 0) : 0
  const lastRefreshed = status?.lastRefreshedAt

  return (
    <section className="rounded-xl border border-bal-border bg-bal-surface overflow-hidden">
      <header className="flex items-start gap-3 px-4 py-3 border-b border-bal-border bg-bal-surface-hi/30">
        <div className="flex flex-col items-start gap-1 min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded"
              style={{ background: `${chain?.color ?? '#475569'}20`, color: chain?.color ?? '#94a3b8' }}
            >
              {chain?.short ?? pool.chainSlug}
            </span>
            <h3 className="text-white font-semibold truncate">{pool.name}</h3>
            {pool.needsManualReview && (
              <span className="text-[10px] text-amber-300 ring-1 ring-amber-400/30 rounded px-1.5">
                review tokens
              </span>
            )}
          </div>
          <div className="flex items-center gap-3 text-xs text-bal-muted font-mono flex-wrap">
            <a
              href={`https://balancer.fi/pools/${chain?.balancerFrontendSlug}/v3/${pool.poolAddress}`}
              target="_blank"
              rel="noreferrer"
              className="hover:text-white"
              title={pool.poolAddress}
            >
              pool {shortAddr(pool.poolAddress)} ↗
            </a>
            <span>
              swap{' '}
              <span className="text-white">{formatAmount(amountIn, pool.tokenIn.decimals, pool.tokenIn.symbol)}</span>{' '}
              → {pool.tokenOut.symbol}
            </span>
            {baseAmountOut != null && (
              <span title="On-chain Balancer-direct quote (sorGetSwapPaths with poolIds filter)">
                pool quote{' '}
                <span className="text-white">
                  {formatAmount(baseAmountOut, pool.tokenOut.decimals, pool.tokenOut.symbol)}
                </span>
              </span>
            )}
            {lastRefreshed && <span>· refreshed {timeAgo(lastRefreshed)}</span>}
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => refreshPool(pool)}
            className="text-xs px-2.5 py-1 rounded-md bg-bal-blue/20 text-bal-blue hover:bg-bal-blue/30 ring-1 ring-bal-blue/40"
            disabled={inflightCount > 0}
          >
            {inflightCount > 0 ? `↻ ${inflightCount}` : 'Refresh'}
          </button>
          <button
            onClick={onEdit}
            className="text-xs px-2 py-1 rounded-md text-bal-muted hover:text-white hover:bg-bal-surface-hi"
            title="Edit"
          >
            ✎
          </button>
          <button
            onClick={onRemove}
            className="text-xs px-2 py-1 rounded-md text-bal-muted hover:text-rose-300 hover:bg-bal-surface-hi"
            title="Remove pool"
          >
            ✕
          </button>
        </div>
      </header>

      <div className="px-3 pt-2 pb-1 grid grid-cols-12 gap-3 text-[11px] uppercase tracking-wider text-bal-muted">
        <div className="col-span-3">Solver</div>
        <div className="col-span-2">Status</div>
        <div className="col-span-3 text-right">amountOut</div>
        <div className="col-span-2 text-right">vs pool</div>
        <div className="col-span-1 text-right">age</div>
        <div className="col-span-1" />
      </div>

      <div className="px-3 pb-3 space-y-1.5">
        {adapters.map((a) => (
          <SolverRow
            key={a.id}
            pool={pool}
            adapter={a}
            quote={status?.byAdapter[a.id]}
            inflight={status?.inflight.has(a.id)}
            baseAmountOut={baseAmountOut}
            isWinner={winnerId === a.id}
            onRefresh={() => refreshOne(pool, a.id)}
          />
        ))}
        <div className="flex items-center gap-3 text-xs text-bal-muted pt-1">
          <span>Pool ground-truth (sorGetSwapPaths · pool-only):</span>
          {status?.balancerDirectInflight ? (
            <span>fetching…</span>
          ) : status?.balancerDirect ? (
            status.balancerDirect.amountOut != null ? (
              <span className="text-white font-mono">
                {formatAmount(status.balancerDirect.amountOut, pool.tokenOut.decimals, pool.tokenOut.symbol)}
              </span>
            ) : (
              <span className="text-rose-300">{status.balancerDirect.message}</span>
            )
          ) : (
            <span>—</span>
          )}
          <button
            onClick={() => refreshBalancerDirect(pool)}
            className="ml-auto px-2 py-0.5 rounded hover:bg-bal-surface-hi"
            title="Re-quote pool"
          >
            ↻
          </button>
        </div>
      </div>
    </section>
  )
}
