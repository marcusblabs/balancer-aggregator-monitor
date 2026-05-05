import { formatUnits } from 'viem'

export function formatAmount(
  raw: bigint | null,
  decimals: number,
  symbol?: string,
  opts: { sigFigs?: number } = {},
): string {
  if (raw == null) return '—'
  const sigFigs = opts.sigFigs ?? 6
  let s: string
  try {
    s = formatUnits(raw, decimals)
  } catch {
    return raw.toString()
  }
  // Trim insignificant zeros and round to sig-figs.
  const num = Number(s)
  if (Number.isFinite(num) && num !== 0) {
    s = num.toLocaleString('en-US', {
      maximumSignificantDigits: sigFigs,
      useGrouping: true,
    })
  } else {
    s = num === 0 ? '0' : s
  }
  return symbol ? `${s} ${symbol}` : s
}

export function formatPct(decimal: number, digits = 2): string {
  if (!Number.isFinite(decimal)) return '—'
  const v = decimal * 100
  const sign = v > 0 ? '+' : ''
  return `${sign}${v.toFixed(digits)}%`
}

export function deltaPct(actual: bigint | null, base: bigint | null): number | null {
  if (actual == null || base == null || base === 0n) return null
  // (actual - base) / base, with bigint→number conversion safe for typical sizes
  const diff = actual - base
  // Compute in fixed-point to keep precision: (diff * 1e9) / base
  const SCALE = 1_000_000_000n
  const scaled = (diff * SCALE) / base
  return Number(scaled) / 1_000_000_000
}

export function timeAgo(ms: number): string {
  const diff = Date.now() - ms
  if (diff < 5_000) return 'just now'
  const s = Math.floor(diff / 1000)
  if (s < 60) return `${s}s ago`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ago`
  const d = Math.floor(h / 24)
  return `${d}d ago`
}

export function shortAddr(addr: string): string {
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`
}
