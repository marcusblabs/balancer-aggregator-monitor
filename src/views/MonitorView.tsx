import { useEffect, useMemo, useState } from 'react'
import { usePoolsStore, type PoolConfig } from '../store/pools'
import { useSettingsStore } from '../store/settings'
import { PoolCard } from '../components/PoolCard'
import { ChainFilter } from '../components/ChainFilter'
import { AddPoolDialog } from '../components/AddPoolDialog'
import { SettingsDialog } from '../components/SettingsDialog'
import { refreshAll, refreshPool } from '../lib/refresh'
import { CHAINS } from '../chains'

export function MonitorView() {
  const { pools, removePool } = usePoolsStore()
  const refreshIntervalSec = useSettingsStore((s) => s.refreshIntervalSec)
  const [chainFilter, setChainFilter] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [addOpen, setAddOpen] = useState(false)
  const [editing, setEditing] = useState<PoolConfig | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)

  // Initial fetch on mount.
  useEffect(() => {
    if (pools.length) refreshAll(pools)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Auto-refresh.
  useEffect(() => {
    if (!refreshIntervalSec) return
    const id = setInterval(() => refreshAll(pools), refreshIntervalSec * 1000)
    return () => clearInterval(id)
  }, [refreshIntervalSec, pools])

  const poolsByChain = useMemo(() => {
    const acc: Record<string, number> = {}
    for (const p of pools) acc[p.chainSlug] = (acc[p.chainSlug] ?? 0) + 1
    return acc
  }, [pools])

  const filtered = useMemo(() => {
    let out = pools
    if (chainFilter) out = out.filter((p) => p.chainSlug === chainFilter)
    if (search.trim()) {
      const q = search.toLowerCase()
      out = out.filter((p) =>
        p.name.toLowerCase().includes(q) ||
        p.poolAddress.includes(q) ||
        p.tokenIn.symbol.toLowerCase().includes(q) ||
        p.tokenOut.symbol.toLowerCase().includes(q),
      )
    }
    // Sort: chain (slug), then name
    return [...out].sort(
      (a, b) =>
        a.chainSlug.localeCompare(b.chainSlug) || a.name.localeCompare(b.name),
    )
  }, [pools, chainFilter, search])

  return (
    <div className="space-y-5">
      <section className="flex flex-wrap items-center gap-3">
        <ChainFilter
          active={chainFilter}
          poolsByChain={poolsByChain}
          onChange={setChainFilter}
        />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by name, token, address…"
          className="ml-auto w-64 bg-bal-surface border border-bal-border rounded px-2 py-1.5 text-sm text-white"
        />
        <button
          onClick={() => refreshAll(pools)}
          className="px-3 py-1.5 rounded text-sm bg-bal-blue text-white hover:bg-bal-blue/80"
        >
          Refresh all
        </button>
        <button
          onClick={() => { setEditing(null); setAddOpen(true) }}
          className="px-3 py-1.5 rounded text-sm bg-bal-surface ring-1 ring-bal-border text-white hover:bg-bal-surface-hi"
        >
          + Add pool
        </button>
        <button
          onClick={() => setSettingsOpen(true)}
          className="px-3 py-1.5 rounded text-sm bg-bal-surface ring-1 ring-bal-border text-bal-muted hover:text-white"
          title="API keys, auto-refresh, import/export"
        >
          ⚙
        </button>
      </section>

      <section className="text-xs text-bal-muted leading-relaxed border border-bal-border bg-bal-surface/50 rounded-lg px-4 py-3">
        Each aggregator is queried <em>twice</em> per pool. The
        <span className="text-white ml-1 mr-1">balancer-only out</span> column is
        the integration check: the aggregator is forced to route only through
        Balancer V3 sources. <span className="text-emerald-300">Integrated</span>
        = succeeded; <span className="text-rose-300">Error</span> = aggregator
        cannot route via Balancer for this pair (broken integration). The
        <span className="text-white ml-1 mr-1">market-best out</span> column is
        the unrestricted optimal quote — context for whether the Balancer route
        is competitive. <span className="text-amber-300">Underused</span> = pool
        works but is much worse than the open market.
        <span className="block mt-1">
          "Δ pool" compares balancer-only output to the on-chain Balancer SOR
          ground truth (bottom of card). Should be near 0% for well-integrated
          solvers since they're all asked to route through the same pool.
        </span>
      </section>

      {filtered.length === 0 ? (
        <div className="border border-bal-border bg-bal-surface rounded-lg p-12 text-center text-bal-muted">
          {pools.length === 0 ? 'No pools yet — click "Add pool" to start.' : 'No pools match the filter.'}
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((p) => {
            const chain = CHAINS[p.chainSlug]
            return (
              <PoolCard
                key={p.id}
                pool={p}
                onEdit={() => { setEditing(p); setAddOpen(true) }}
                onRemove={() => {
                  if (confirm(`Remove "${p.name}" (${chain?.name ?? p.chainSlug})?`)) {
                    removePool(p.id)
                  }
                }}
              />
            )
          })}
        </div>
      )}

      <AddPoolDialog
        open={addOpen}
        initial={editing ?? undefined}
        onClose={() => { setAddOpen(false); setEditing(null) }}
      />
      <SettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} />

      <div className="flex justify-end pt-2">
        <button
          onClick={() => filtered.forEach((p) => refreshPool(p))}
          className="text-xs text-bal-muted hover:text-white"
        >
          refresh visible
        </button>
      </div>
    </div>
  )
}
