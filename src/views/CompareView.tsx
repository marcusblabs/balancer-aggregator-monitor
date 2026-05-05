import { useEffect, useMemo, useState } from 'react'
import { fetchColleagueHtml, parseColleagueHtml, type ColleagueRow } from '../lib/compareHtml'
import { usePoolsStore } from '../store/pools'
import { useQuotesStore } from '../store/quotes'
import { formatAmount, formatPct, deltaPct, shortAddr } from '../lib/format'

// Map go-monitoring solver name → our adapter id.
const SOLVER_TO_ADAPTER: Record<string, string> = {
  OpenOcean: 'openocean',
  '0x': 'zerox',
  KyberSwap: 'kyberswap',
  Paraswap: 'paraswap',
  Odos: 'odos',
  '1inch': 'oneinch',
  'Balancer SOR': 'balancer-sor',
}

export function CompareView() {
  const [rows, setRows] = useState<ColleagueRow[] | null>(null)
  const [via, setVia] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [showPaste, setShowPaste] = useState(false)
  const [pasted, setPasted] = useState('')

  const pools = usePoolsStore((s) => s.pools)
  const byPool = useQuotesStore((s) => s.byPool)

  async function load() {
    setBusy(true)
    setError(null)
    try {
      const { html, via } = await fetchColleagueHtml()
      const parsed = parseColleagueHtml(html)
      setRows(parsed)
      setVia(via)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  function loadPasted() {
    setError(null)
    try {
      const parsed = parseColleagueHtml(pasted)
      if (parsed.length === 0) {
        setError('parse returned 0 rows — make sure you pasted the full HTML of go-monitoring.fly.dev')
        return
      }
      setRows(parsed)
      setVia('manual paste')
      setShowPaste(false)
    } catch (e) {
      setError((e as Error).message)
    }
  }

  useEffect(() => { load() }, [])

  // Group rows by pool address.
  const grouped = useMemo(() => {
    if (!rows) return new Map<string, ColleagueRow[]>()
    const m = new Map<string, ColleagueRow[]>()
    for (const r of rows) {
      const key = r.poolAddress
      if (!m.has(key)) m.set(key, [])
      m.get(key)!.push(r)
    }
    return m
  }, [rows])

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl text-white font-semibold">Compare vs go-monitoring.fly.dev</h1>
        <div className="ml-auto flex items-center gap-3">
          {via && <span className="text-xs text-bal-muted">via {via}</span>}
          <button
            onClick={() => setShowPaste((v) => !v)}
            className="px-3 py-1.5 rounded text-sm bg-bal-surface ring-1 ring-bal-border text-white hover:bg-bal-surface-hi"
          >
            {showPaste ? 'Cancel paste' : 'Paste HTML'}
          </button>
          <button
            onClick={load}
            disabled={busy}
            className="px-3 py-1.5 rounded text-sm bg-bal-blue text-white hover:bg-bal-blue/80 disabled:opacity-50"
          >
            {busy ? 'Fetching…' : 'Reload'}
          </button>
        </div>
      </header>

      {showPaste && (
        <div className="border border-bal-border bg-bal-surface rounded-lg p-3 space-y-2">
          <div className="text-xs text-bal-muted">
            If auto-fetch is blocked, open{' '}
            <a className="underline hover:text-white" href="https://go-monitoring.fly.dev/" target="_blank" rel="noreferrer">
              go-monitoring.fly.dev
            </a>{' '}
            in another tab, View Source, copy the entire HTML, and paste it below.
          </div>
          <textarea
            value={pasted}
            onChange={(e) => setPasted(e.target.value)}
            placeholder="<html>…</html>"
            className="w-full h-32 bg-bal-bg border border-bal-border rounded p-2 text-xs font-mono text-bal-text"
          />
          <div className="flex justify-end">
            <button
              onClick={loadPasted}
              disabled={!pasted}
              className="px-3 py-1.5 rounded text-sm bg-bal-blue text-white hover:bg-bal-blue/80 disabled:opacity-50"
            >
              Parse pasted HTML
            </button>
          </div>
        </div>
      )}

      <div className="text-xs text-bal-muted border border-bal-border bg-bal-surface/50 rounded-lg px-4 py-3">
        Side-by-side comparison of the colleague's last-polled values vs ours.
        "balancerPrice" is the colleague's first numeric column (their "Balancer Price").
        Their values can be hours stale; ours are live. Column matches use the same pool address.
      </div>

      {error && (
        <div className="text-rose-300 text-sm border border-rose-400/30 bg-rose-500/10 rounded p-3">
          {error}
        </div>
      )}

      {rows && rows.length > 0 && (
        <div className="text-xs text-bal-muted">
          Parsed <span className="text-white">{rows.length}</span> solver-pool rows across{' '}
          <span className="text-white">{grouped.size}</span> pools.
        </div>
      )}

      {[...grouped.entries()].map(([poolAddr, rows]) => {
        const ourPool = pools.find((p) => p.poolAddress === poolAddr)
        const ourQuotes = ourPool ? byPool[ourPool.id]?.byAdapter ?? {} : {}
        return (
          <section key={poolAddr} className="border border-bal-border bg-bal-surface rounded-lg overflow-hidden">
            <header className="px-4 py-2 bg-bal-surface-hi/30 border-b border-bal-border flex items-center gap-2 flex-wrap">
              <span className="text-white font-semibold">{rows[0].pool}</span>
              <span className="text-xs text-bal-muted font-mono">pool {shortAddr(poolAddr)}</span>
              {ourPool ? (
                <span className="ml-auto text-[10px] text-emerald-300 ring-1 ring-emerald-400/30 rounded px-1.5">
                  matched in your list
                </span>
              ) : (
                <span className="ml-auto text-[10px] text-amber-300 ring-1 ring-amber-400/30 rounded px-1.5">
                  not in your list
                </span>
              )}
            </header>
            <table className="w-full text-sm">
              <thead className="text-[11px] uppercase tracking-wider text-bal-muted">
                <tr>
                  <th className="text-left px-3 py-2 font-normal">Solver</th>
                  <th className="text-left px-3 py-2 font-normal">Their status</th>
                  <th className="text-right px-3 py-2 font-normal">Their balPrice</th>
                  <th className="text-right px-3 py-2 font-normal">Their marketPrice</th>
                  <th className="text-right px-3 py-2 font-normal">Our amountOut</th>
                  <th className="text-right px-3 py-2 font-normal">Δ vs theirs (bal)</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => {
                  const adapterId = SOLVER_TO_ADAPTER[r.solver]
                  const ourState = adapterId ? ourQuotes[adapterId] : undefined
                  // Compare against the Balancer-restricted call — same semantics
                  // as the colleague's "Balancer Price" column.
                  const oursAmount = ourState?.restricted?.amountOut ?? null
                  const decimals = ourPool?.tokenOut.decimals ?? 18
                  const sym = ourPool?.tokenOut.symbol
                  const delta = deltaPct(oursAmount, r.balancerPrice)
                  return (
                    <tr key={i} className="border-t border-bal-border/50">
                      <td className="px-3 py-2 text-white">{r.solver}</td>
                      <td className="px-3 py-2">
                        <span className={
                          r.status === 'up' ? 'text-emerald-300' :
                          r.status === 'down' ? 'text-rose-300' :
                          'text-bal-muted'
                        }>{r.status}</span>
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-bal-text tabular-nums">
                        {formatAmount(r.balancerPrice, decimals, sym, { sigFigs: 6 })}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-bal-muted tabular-nums">
                        {formatAmount(r.marketPrice, decimals, sym, { sigFigs: 6 })}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-white tabular-nums">
                        {ourState ? formatAmount(oursAmount, decimals, sym, { sigFigs: 6 }) : '—'}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {delta != null ? (
                          <span className={
                            Math.abs(delta) < 0.001 ? 'text-bal-muted' :
                            delta > 0 ? 'text-emerald-300' : 'text-rose-300'
                          }>{formatPct(delta, 3)}</span>
                        ) : '—'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </section>
        )
      })}
    </div>
  )
}
