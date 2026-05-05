import { useState } from 'react'
import type { QuoteResult, IntegrationStatus } from '../aggregators/types'
import type { PoolConfig } from '../store/pools'
import type { AdapterState } from '../store/quotes'
import { StatusBadge } from './StatusBadge'
import { RouteInspector } from './RouteInspector'
import { formatAmount, formatPct, deltaPct } from '../lib/format'
import { CHAINS } from '../chains'

export function SolverRow({
  pool,
  adapter,
  state,
  inflight,
  baseAmountOut,
  isWinner,
  onRefresh,
}: {
  pool: PoolConfig
  adapter: { id: string; name: string; needsKey?: boolean }
  state?: AdapterState
  inflight?: boolean
  baseAmountOut?: bigint | null
  isWinner?: boolean
  onRefresh: () => void
}) {
  const [open, setOpen] = useState(false)
  const explorer = CHAINS[pool.chainSlug]?.explorer

  const restricted = state?.restricted
  const market = state?.market

  // Integration status derived from the Balancer-restricted call.
  const integrationStatus: IntegrationStatus | undefined = (() => {
    if (!restricted) return undefined
    if (restricted.status === 'needs-key') return 'needs-key'
    if (restricted.amountOut == null || restricted.amountOut === 0n) return 'error'
    return 'integrated'
  })()

  // "Underused" warning: the Balancer-restricted output is much worse than
  // the unrestricted optimal route. Indicates the pool isn't being chosen.
  const underused =
    restricted?.amountOut != null && market?.amountOut != null && market.amountOut > 0n &&
    restricted.amountOut < (market.amountOut * 5n) / 10n // <50% of unrestricted

  const balDeltaVsPool =
    restricted?.amountOut != null && baseAmountOut != null
      ? deltaPct(restricted.amountOut, baseAmountOut)
      : null

  const marketDeltaVsBal =
    restricted?.amountOut != null && market?.amountOut != null && restricted.amountOut > 0n
      ? deltaPct(market.amountOut, restricted.amountOut)
      : null

  const hasRoute = (restricted?.routeHops?.length ?? 0) > 0 || (market?.routeHops?.length ?? 0) > 0

  return (
    <div
      className={`group rounded-lg border transition-colors ${
        isWinner
          ? 'border-emerald-500/40 bg-emerald-500/5'
          : underused
            ? 'border-amber-500/30 bg-amber-500/5'
            : 'border-bal-border bg-bal-surface'
      }`}
    >
      <div className="grid grid-cols-12 gap-3 items-center px-3 py-2.5 text-sm">
        <div className="col-span-2 flex items-center gap-2 min-w-0">
          <span className="font-medium text-white truncate">{adapter.name}</span>
          {adapter.needsKey && !restricted && (
            <span className="text-[10px] text-sky-300 ring-1 ring-sky-400/30 rounded px-1.5">key</span>
          )}
          {isWinner && (
            <span className="text-[10px] uppercase tracking-wide text-emerald-300 font-semibold">best</span>
          )}
        </div>
        <div className="col-span-2">
          {integrationStatus
            ? <StatusBadge status={integrationStatus} />
            : <span className="text-bal-muted text-xs">{inflight ? 'fetching…' : '—'}</span>
          }
          {underused && integrationStatus === 'integrated' && (
            <div className="text-[10px] text-amber-300 mt-0.5">underused</div>
          )}
        </div>
        <div className="col-span-3 font-mono text-right text-white tabular-nums">
          {restricted?.amountOut != null
            ? formatAmount(restricted.amountOut, pool.tokenOut.decimals, pool.tokenOut.symbol)
            : '—'}
          <div className="text-[10px] text-bal-muted">balancer-only</div>
        </div>
        <div className="col-span-3 font-mono text-right text-bal-text tabular-nums">
          {market?.amountOut != null
            ? formatAmount(market.amountOut, pool.tokenOut.decimals, pool.tokenOut.symbol)
            : '—'}
          <div className="text-[10px] text-bal-muted">
            market{marketDeltaVsBal != null && Math.abs(marketDeltaVsBal) >= 0.001 ? (
              <> · <span className={marketDeltaVsBal > 0 ? 'text-emerald-300' : 'text-rose-300'}>
                {formatPct(marketDeltaVsBal)} vs bal
              </span></>
            ) : null}
          </div>
        </div>
        <div className="col-span-1 text-right tabular-nums text-xs">
          {balDeltaVsPool != null ? (
            <span
              className={
                Math.abs(balDeltaVsPool) < 0.0005
                  ? 'text-bal-muted'
                  : balDeltaVsPool > 0
                    ? 'text-emerald-300'
                    : 'text-rose-300'
              }
            >
              {formatPct(balDeltaVsPool)}
            </span>
          ) : (
            <span className="text-bal-muted">—</span>
          )}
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

      {/* Error / status messages */}
      {restricted && restricted.status === 'error' && (
        <div className="px-3 pb-2 text-xs text-rose-300">
          <span className="text-bal-muted">balancer-only:</span> {restricted.message}
        </div>
      )}
      {market && market.status === 'error' && (
        <div className="px-3 pb-2 text-xs text-rose-300/80">
          <span className="text-bal-muted">market:</span> {market.message}
        </div>
      )}
      {restricted && restricted.status === 'needs-key' && (
        <div className="px-3 pb-2 text-xs text-bal-muted">{restricted.message}</div>
      )}

      {open && (
        <div className="px-3 pb-3 space-y-2">
          {restricted && (
            <div>
              <div className="text-[11px] text-bal-muted mb-1">Balancer-only route</div>
              <RouteInspector hops={restricted.routeHops} poolAddress={pool.poolAddress} explorer={explorer} raw={restricted.raw} />
            </div>
          )}
          {market && market !== restricted && (
            <div>
              <div className="text-[11px] text-bal-muted mb-1">Unrestricted route</div>
              <RouteInspector hops={market.routeHops} poolAddress={pool.poolAddress} explorer={explorer} raw={market.raw} />
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// Helper used by the legacy QuoteResult re-export so we don't break imports.
export type { QuoteResult }
