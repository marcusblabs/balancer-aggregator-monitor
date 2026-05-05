import type { RouteHop } from '../aggregators/types'
import { shortAddr } from '../lib/format'

export function RouteInspector({
  hops,
  poolAddress,
  explorer,
  raw,
}: {
  hops: RouteHop[]
  poolAddress: string
  explorer?: string
  raw?: unknown
}) {
  const target = poolAddress.toLowerCase()

  return (
    <div className="bg-bal-bg/60 border border-bal-border rounded-md p-3 mt-2 text-xs">
      <div className="text-bal-muted mb-2">Route hops ({hops.length})</div>
      {hops.length === 0 ? (
        <div className="text-bal-muted italic">no hops parsed</div>
      ) : (
        <ol className="space-y-1.5">
          {hops.map((h, i) => {
            const hit = h.poolAddress?.toLowerCase() === target
            return (
              <li
                key={i}
                className={`flex items-center gap-2 px-2 py-1 rounded ${
                  hit ? 'bg-emerald-500/10 ring-1 ring-emerald-500/30' : 'bg-bal-surface'
                }`}
              >
                <span className="text-bal-muted w-5">{i + 1}</span>
                <span className="font-medium text-white">
                  {h.protocol ?? 'unknown'}
                </span>
                {h.poolAddress && (
                  <a
                    href={explorer ? `${explorer}/address/${h.poolAddress}` : '#'}
                    target="_blank"
                    rel="noreferrer"
                    className={`font-mono text-[11px] hover:underline ${
                      hit ? 'text-emerald-300' : 'text-bal-muted'
                    }`}
                  >
                    {shortAddr(h.poolAddress)}
                  </a>
                )}
                {h.tokenIn && h.tokenOut && (
                  <span className="text-bal-muted ml-auto font-mono text-[11px]">
                    {shortAddr(h.tokenIn)} → {shortAddr(h.tokenOut)}
                  </span>
                )}
                {h.share != null && (
                  <span className="text-bal-muted text-[11px]">{h.share.toFixed(0)}%</span>
                )}
              </li>
            )
          })}
        </ol>
      )}
      {raw !== undefined && (
        <details className="mt-2">
          <summary className="cursor-pointer text-bal-muted hover:text-white">raw response</summary>
          <pre className="mt-1 max-h-64 overflow-auto bg-black/30 p-2 rounded text-[10px] text-bal-muted font-mono">
            {typeof raw === 'string' ? raw : JSON.stringify(raw, null, 2)}
          </pre>
        </details>
      )}
    </div>
  )
}
