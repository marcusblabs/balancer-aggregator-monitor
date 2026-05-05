import { useEffect, useState } from 'react'
import { CHAIN_LIST, CHAINS } from '../chains'
import { readTokenMeta } from '../onchain/erc20'
import { usePoolsStore, type PoolConfig } from '../store/pools'

export function AddPoolDialog({
  open,
  initial,
  onClose,
}: {
  open: boolean
  initial?: PoolConfig
  onClose: () => void
}) {
  const isEdit = Boolean(initial)
  const addPool = usePoolsStore((s) => s.addPool)
  const updatePool = usePoolsStore((s) => s.updatePool)

  const [chainSlug, setChainSlug] = useState<string>(initial?.chainSlug ?? 'mainnet')
  const [name, setName] = useState(initial?.name ?? '')
  const [poolAddress, setPoolAddress] = useState(initial?.poolAddress ?? '')
  const [tokenInAddr, setTokenInAddr] = useState(initial?.tokenIn.address ?? '')
  const [tokenOutAddr, setTokenOutAddr] = useState(initial?.tokenOut.address ?? '')
  const [tokenInMeta, setTokenInMeta] = useState<{ symbol: string; decimals: number } | null>(
    initial ? { symbol: initial.tokenIn.symbol, decimals: initial.tokenIn.decimals } : null,
  )
  const [tokenOutMeta, setTokenOutMeta] = useState<{ symbol: string; decimals: number } | null>(
    initial ? { symbol: initial.tokenOut.symbol, decimals: initial.tokenOut.decimals } : null,
  )
  const [amountIn, setAmountIn] = useState(initial?.amountIn ?? '')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) setError(null)
  }, [open])

  async function detectToken(addr: string, side: 'in' | 'out') {
    if (!isAddress(addr)) return
    setBusy(true)
    try {
      const m = await readTokenMeta(chainSlug, addr)
      const meta = { symbol: m.symbol, decimals: m.decimals }
      if (side === 'in') setTokenInMeta(meta)
      else setTokenOutMeta(meta)
    } catch (e) {
      setError(`Token metadata read failed for ${addr.slice(0, 8)}…: ${(e as Error).message}`)
    } finally {
      setBusy(false)
    }
  }

  function submit() {
    setError(null)
    if (!isAddress(poolAddress)) return setError('Pool address invalid')
    if (!isAddress(tokenInAddr)) return setError('Token-in address invalid')
    if (!isAddress(tokenOutAddr)) return setError('Token-out address invalid')
    if (!tokenInMeta || !tokenOutMeta) return setError('Detect token metadata first')
    if (!amountIn || !/^\d+$/.test(amountIn)) return setError('Amount must be a raw integer (in token-in decimals)')
    if (!name.trim()) return setError('Name required')

    const id = isEdit && initial ? initial.id : `${chainSlug}-${name}-${Date.now()}`
    const pool: PoolConfig = {
      id,
      name: name.trim(),
      chainSlug,
      poolAddress: poolAddress.toLowerCase(),
      tokenIn: { address: tokenInAddr.toLowerCase(), ...tokenInMeta },
      tokenOut: { address: tokenOutAddr.toLowerCase(), ...tokenOutMeta },
      amountIn,
    }
    if (isEdit && initial) updatePool(initial.id, pool)
    else addPool(pool)
    onClose()
  }

  if (!open) return null

  return (
    <div className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-bal-surface border border-bal-border rounded-xl p-5 w-full max-w-lg" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-white font-semibold">{isEdit ? 'Edit pool' : 'Add Balancer pool'}</h2>
          <button onClick={onClose} className="text-bal-muted hover:text-white text-lg">×</button>
        </div>

        <div className="space-y-3 text-sm">
          <Field label="Chain">
            <select
              value={chainSlug}
              onChange={(e) => setChainSlug(e.target.value)}
              className="w-full bg-bal-surface-hi border border-bal-border rounded px-2 py-1.5 text-white"
            >
              {CHAIN_LIST.map((c) => (
                <option key={c.slug} value={c.slug}>{c.name}</option>
              ))}
            </select>
          </Field>

          <Field label="Display name">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Mainnet-Boosted-Stable(GHO/USDC)"
              className="w-full bg-bal-surface-hi border border-bal-border rounded px-2 py-1.5 text-white font-mono"
            />
          </Field>

          <Field label="Pool address">
            <input
              value={poolAddress}
              onChange={(e) => setPoolAddress(e.target.value.trim())}
              placeholder="0x…"
              className="w-full bg-bal-surface-hi border border-bal-border rounded px-2 py-1.5 text-white font-mono"
            />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Token-in address">
              <div className="flex gap-1">
                <input
                  value={tokenInAddr}
                  onChange={(e) => {
                    setTokenInAddr(e.target.value.trim())
                    setTokenInMeta(null)
                  }}
                  className="flex-1 bg-bal-surface-hi border border-bal-border rounded px-2 py-1.5 text-white font-mono text-xs"
                />
                <button
                  onClick={() => detectToken(tokenInAddr, 'in')}
                  disabled={busy || !isAddress(tokenInAddr)}
                  className="text-xs px-2 rounded bg-bal-blue/20 text-bal-blue ring-1 ring-bal-blue/40 disabled:opacity-50"
                >
                  detect
                </button>
              </div>
              {tokenInMeta && (
                <div className="text-xs text-emerald-300 mt-1">
                  {tokenInMeta.symbol} · {tokenInMeta.decimals} decimals
                </div>
              )}
            </Field>

            <Field label="Token-out address">
              <div className="flex gap-1">
                <input
                  value={tokenOutAddr}
                  onChange={(e) => {
                    setTokenOutAddr(e.target.value.trim())
                    setTokenOutMeta(null)
                  }}
                  className="flex-1 bg-bal-surface-hi border border-bal-border rounded px-2 py-1.5 text-white font-mono text-xs"
                />
                <button
                  onClick={() => detectToken(tokenOutAddr, 'out')}
                  disabled={busy || !isAddress(tokenOutAddr)}
                  className="text-xs px-2 rounded bg-bal-blue/20 text-bal-blue ring-1 ring-bal-blue/40 disabled:opacity-50"
                >
                  detect
                </button>
              </div>
              {tokenOutMeta && (
                <div className="text-xs text-emerald-300 mt-1">
                  {tokenOutMeta.symbol} · {tokenOutMeta.decimals} decimals
                </div>
              )}
            </Field>
          </div>

          <Field label="Amount in (raw integer, token-in decimals)">
            <input
              value={amountIn}
              onChange={(e) => setAmountIn(e.target.value.trim())}
              placeholder="e.g. 1000000000000000000000 for 1000 with 18 decimals"
              className="w-full bg-bal-surface-hi border border-bal-border rounded px-2 py-1.5 text-white font-mono"
            />
            {tokenInMeta && /^\d+$/.test(amountIn) && (
              <div className="text-xs text-bal-muted mt-1">
                ≈ {humanAmount(amountIn, tokenInMeta.decimals)} {tokenInMeta.symbol}
              </div>
            )}
          </Field>

          <div className="text-xs text-bal-muted">
            On{' '}
            <a
              href={`${CHAINS[chainSlug]?.explorer}`}
              target="_blank"
              rel="noreferrer"
              className="underline hover:text-white"
            >
              {CHAINS[chainSlug]?.name}
            </a>
            ; pool will appear at balancer.fi/pools/{CHAINS[chainSlug]?.balancerFrontendSlug}
          </div>

          {error && <div className="text-rose-300 text-xs">{error}</div>}

          <div className="flex justify-end gap-2 pt-2">
            <button onClick={onClose} className="px-3 py-1.5 rounded text-bal-muted hover:text-white hover:bg-bal-surface-hi text-sm">Cancel</button>
            <button
              onClick={submit}
              className="px-3 py-1.5 rounded text-sm bg-bal-blue text-white hover:bg-bal-blue/80"
            >
              {isEdit ? 'Save' : 'Add pool'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="text-bal-muted text-xs mb-1">{label}</div>
      {children}
    </div>
  )
}

function isAddress(s: string): boolean {
  return /^0x[0-9a-fA-F]{40}$/.test(s)
}

function humanAmount(raw: string, decimals: number): string {
  if (decimals === 0) return raw
  const padded = raw.padStart(decimals + 1, '0')
  const intPart = padded.slice(0, -decimals).replace(/^0+(?=\d)/, '')
  const fracPart = padded.slice(-decimals).replace(/0+$/, '')
  return fracPart ? `${intPart}.${fracPart}` : intPart
}
