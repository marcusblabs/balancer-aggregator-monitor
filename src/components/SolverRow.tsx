import { useState } from 'react'
import type { QuoteResult } from '../aggregators/types'
import type { PoolConfig } from '../store/pools'
import { StatusBadge } from './StatusBadge'
import { RouteInspector } from './RouteInspector'
import { formatAmount, formatPct, deltaPct, timeAgo } from '../lib/format'
import { CHAINS } from '../chains'

export function SolverRow({
  pool,
  adapter,
  quote,
  inflight,
  baseAmountOut,
  isWinner,
  onRefresh,
}: {
  pool: PoolConfig
  adapter: { id: string; name: string; needsKey?: boolean }
  quote?: QuoteResult
  inflight?: boolean
  baseAmountOut?: bigint | null
  isWinner?: boolean
  onRefresh: () => void
}) {
  const [open, setOpen] = useState(false)
  const explorer = CHAINS[pool.chainSlug]?.explorer

  const delta =
    quote?.amountOut != null && baseAmountOut != null
      ? deltaPct(quote.amountOut, baseAmountOut)
      : null

  const hasRoute = (quote?.routeHops?.length ?? 0) > 0

  return (
    <div
      className={`group rounded-lg border transition-colors ${
        isWinner
          ? 'border-emerald-500/40 bg-emerald-500/5'
          : 'border-bal-border bg-bal-surface'
      }`}
    >
      <div className="grid grid-cols-12 gap-3 items-center px-3 py-2.5 text-sm">
        <div className="col-span-3 flex items-center gap-2 min-w-0">
          <span className="font-medium text-white truncate">{adapter.name}</span>
          {adapter.needsKey && !quote && (
            <span className="text-[10px] text-sky-300 ring-1 ring-sky-400/30 rounded px-1.5">key</span>
          )}
          {isWinner && (
            <span className="text-[10px] uppercase tracking-wide text-emerald-300 font-semibold">best</span>
          )}
        </div>
        <div className="col-span-2">
          {quote ? <StatusBadge status={quote.status} /> : (
            <span className="text-bal-muted text-xs">{inflight ? 'fetching…' : '—'}</span>
          )}
        </div>
        <div className="col-span-3 font-mono text-right text-white tabular-nums">
          {quote
            ? formatAmount(quote.amountOut, pool.tokenOut.decimals, pool.tokenOut.symbol)
            : '—'}
        </div>
        <div className="col-span-2 text-right tabular-nums">
          {delta != null ? (
            <span
              className={
                delta > 0
                  ? 'text-emerald-300'
                  : delta < -0.0001
                    ? 'text-rose-300'
                    : 'text-bal-muted'
              }
            >
              {formatPct(delta)}
            </span>
          ) : (
            <span className="text-bal-muted">—</span>
          )}
        </div>
        <div className="col-span-1 text-right text-xs text-bal-muted">
          {quote ? timeAgo(quote.fetchedAt) : ''}
        </div>
        <div className="col-span-1 flex justify-end gap-1">
          {hasRoute && (
            <button
              onClick={() => setOpen((v) => !v)}
              className="text-[11px] text-bal-muted hover:text-white px-1.5 py-1 rounded hover:bg-bal-surface-hi"
              title="Inspect route"
            >
              {open ? '▴' : '▾'}
            </button>
          )}
          <button
            onClick={onRefresh}
            disabled={inflight}
            className="text-[11px] text-bal-muted hover:text-white px-1.5 py-1 rounded hover:bg-bal-surface-hi disabled:opacity-50"
            title="Refresh this solver"
          >
            {inflight ? '…' : '↻'}
          </button>
        </div>
      </div>
      {quote && quote.message && quote.status !== 'integrated' && (
        <div className={`px-3 pb-2 text-xs ${
          quote.status === 'error' ? 'text-rose-300' :
          quote.status === 'routed-around' ? 'text-amber-300' :
          'text-bal-muted'
        }`}>
          {quote.message}
        </div>
      )}
      {open && quote && (
        <div className="px-3 pb-3">
          <RouteInspector hops={quote.routeHops} poolAddress={pool.poolAddress} explorer={explorer} raw={quote.raw} />
        </div>
      )}
    </div>
  )
}
