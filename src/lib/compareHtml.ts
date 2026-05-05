// Parser for go-monitoring.fly.dev HTML.
// Extracts every (pool, solver) pair with its current "Balancer Price" and
// "Market Price" columns. Used by the /compare view.

export interface ColleagueRow {
  pool: string // e.g. "Mainet-Boosted-Stable(GHO/USDC)"
  chainSlug: string // best-effort from pool href: arbitrum/avalanche/base/etc.
  poolAddress: string
  amountIn: string // raw integer (token-in decimals)
  tokenIn: string
  tokenOut: string
  solver: string // OpenOcean / 0x / KyberSwap / Paraswap / Odos / 1inch / Balancer SOR / Barter / HyperBloom
  status: 'up' | 'down' | 'unknown'
  message: string
  /** "Balancer Price" column — colleague's first numeric column. */
  balancerPrice: bigint | null
  /** "Market Price" column — colleague's second numeric column. */
  marketPrice: bigint | null
  lastChecked: string
}

interface ProxyAttempt { name: string; build: (target: string) => string }

const CORS_PROXIES: ProxyAttempt[] = [
  { name: 'direct', build: (t) => t },
  { name: 'codetabs', build: (t) => `https://api.codetabs.com/v1/proxy/?quest=${encodeURIComponent(t)}` },
  { name: 'allorigins', build: (t) => `https://api.allorigins.win/raw?url=${encodeURIComponent(t)}` },
]

export async function fetchColleagueHtml(): Promise<{ html: string; via: string }> {
  const target = 'https://go-monitoring.fly.dev/'
  const errors: string[] = []
  for (const proxy of CORS_PROXIES) {
    try {
      const r = await fetch(proxy.build(target), { headers: { accept: 'text/html' } })
      if (!r.ok) {
        errors.push(`${proxy.name}: HTTP ${r.status}`)
        continue
      }
      const text = await r.text()
      if (text.length < 1000 || !text.includes('base-name-row')) {
        errors.push(`${proxy.name}: unexpected body (${text.length} bytes)`)
        continue
      }
      return { html: text, via: proxy.name }
    } catch (e) {
      errors.push(`${proxy.name}: ${(e as Error).message}`)
    }
  }
  throw new Error(`All proxies failed — ${errors.join(' · ')}`)
}

export function parseColleagueHtml(html: string): ColleagueRow[] {
  // Use DOMParser in browser; fall back to manual regex for SSR (we never SSR here).
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const tbody = doc.querySelector('tbody')
  if (!tbody) return []

  const out: ColleagueRow[] = []
  let currentPool: {
    name: string
    chainSlug: string
    poolAddress: string
    tokenIn: string
    tokenOut: string
    amountIn: string
  } | null = null

  for (const tr of tbody.querySelectorAll('tr')) {
    if (tr.classList.contains('base-name-row')) {
      const td = tr.querySelector('td')
      if (!td) continue
      // First text node is the pool name.
      const name = td.firstChild?.textContent?.trim() ?? ''
      const span = td.querySelector('span')
      const text = span?.textContent ?? ''
      const m = text.match(/In:\s*(0x[0-9a-fA-F]+)\s*Out:\s*(0x[0-9a-fA-F]+)\s*Pool:\s*(0x[0-9a-fA-F]+)\s*Amount:\s*(\d+)/)
      const aHref = span?.querySelector('a')?.getAttribute('href') ?? ''
      const chainMatch = aHref.match(/balancer\.fi\/pools\/([^/]+)\//)
      const chain = chainMatch?.[1] ?? 'unknown'
      const slugMap: Record<string, string> = {
        ethereum: 'mainnet', arbitrum: 'arbitrum', avalanche: 'avax', base: 'base',
        gnosis: 'gnosis', hyperevm: 'hyper', monad: 'monad', plasma: 'plasma',
      }
      currentPool = m
        ? {
            name,
            chainSlug: slugMap[chain] ?? chain,
            poolAddress: m[3].toLowerCase(),
            tokenIn: m[1].toLowerCase(),
            tokenOut: m[2].toLowerCase(),
            amountIn: m[4],
          }
        : null
    } else if (tr.classList.contains('solver-row') && currentPool) {
      const cells = tr.querySelectorAll('td')
      if (cells.length < 6) continue
      const solver = cells[0].textContent?.trim() ?? ''
      const statusCls = cells[1].className
      let status: ColleagueRow['status'] = 'unknown'
      if (statusCls.includes('status-up')) status = 'up'
      else if (statusCls.includes('status-down')) status = 'down'
      const message = cells[2].textContent?.trim() ?? ''
      const balancerPrice = parseBig(cells[3].textContent?.trim())
      const marketPrice = parseBig(cells[4].textContent?.trim())
      const lastChecked = cells[5].textContent?.trim() ?? ''
      out.push({
        ...currentPool,
        pool: currentPool.name,
        solver,
        status,
        message,
        balancerPrice,
        marketPrice,
        lastChecked,
      })
    }
  }

  return out
}

function parseBig(s?: string): bigint | null {
  if (!s) return null
  const cleaned = s.replace(/[, ]/g, '')
  if (!/^\d+$/.test(cleaned)) return null
  try { return BigInt(cleaned) } catch { return null }
}
