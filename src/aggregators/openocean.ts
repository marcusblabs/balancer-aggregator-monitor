import type { AggregatorAdapter, RouteHop } from './types'
import { err, ok, lower, DEFAULT_FETCH_TIMEOUT, withTimeout } from './_util'

// OpenOcean aggregator. Public, CORS-OK.
// Route shape: data.path.routes[].subRoutes[].dexes[].id  (id is the pool/contract address)
// Plus data.dexes[] for top-level summary

const SLUGS: Record<string, string> = {
  mainnet: 'eth',
  arbitrum: 'arbitrum',
  base: 'base',
  avax: 'avax',
  gnosis: 'xdai',
  // hyperevm, monad, plasma not currently supported by OpenOcean
}

// Balancer V3 dex indexes per chain. Probed via /v4/{slug}/dexList.
const BALANCER_V3_DEX_IDS: Record<string, string> = {
  eth: '76,77,78,97',         // Stable, Weighted, GyroECLP, ReClamm
  arbitrum: '73,74,76,88',
  base: '62,63,73',           // no GyroECLP yet
  avax: '44,45,46',           // no ReClamm yet
  xdai: '11,12,14',           // gnosis
}

export const openocean: AggregatorAdapter = {
  id: 'openocean',
  name: 'OpenOcean',
  supports: (chain) => chain in SLUGS,

  async fetchQuote(req) {
    const slug = SLUGS[req.chainSlug]
    if (!slug) return err(`OpenOcean does not support chain: ${req.chainSlug}`)

    // OpenOcean's "amount" is in WHOLE units, not raw — convert.
    const whole = formatWhole(req.amountIn, req.tokenIn.decimals)
    const dexIds = BALANCER_V3_DEX_IDS[slug]
    const restrictParam =
      req.restrictTo === 'balancer' && dexIds ? `&enabledDexIds=${dexIds}` : ''
    const url = `https://open-api.openocean.finance/v4/${slug}/quote?inTokenAddress=${req.tokenIn.address}&outTokenAddress=${req.tokenOut.address}&amount=${whole}&gasPrice=1${restrictParam}`

    let json: unknown
    try {
      const r = await withTimeout(
        fetch(url, { headers: { accept: 'application/json' }, signal: req.signal }),
        DEFAULT_FETCH_TIMEOUT,
        req.signal,
      )
      const text = await r.text()
      if (!r.ok) return err(`HTTP ${r.status}: ${text.slice(0, 200)}`, text)
      try { json = JSON.parse(text) }
      catch { return err(`non-JSON response: ${text.slice(0, 120)}`, text) }
    } catch (e) {
      return err(`fetch failed: ${(e as Error).message}`)
    }

    const j = json as OoResp
    if (j.code !== 200) return err(j.error ?? `code ${j.code}`, json)
    if (!j.data) return err('missing data', json)

    const hops: RouteHop[] = []
    for (const r of j.data.path?.routes ?? []) {
      for (const sub of r.subRoutes ?? []) {
        for (const d of sub.dexes ?? []) {
          hops.push({
            poolAddress: d.id ? lower(d.id) : undefined,
            protocol: d.dex,
            tokenIn: sub.from ? lower(sub.from) : undefined,
            tokenOut: sub.to ? lower(sub.to) : undefined,
            share: d.percentage,
          })
        }
      }
    }

    let amountOut: bigint
    try {
      amountOut = BigInt(j.data.outAmount)
    } catch {
      return err('outAmount not numeric', json)
    }

    const gas = j.data.estimatedGas ? safeBigInt(j.data.estimatedGas) : undefined
    return ok(amountOut, hops, req.poolAddress, json, gas !== undefined ? { gas } : {})
  },
}

function formatWhole(raw: bigint, decimals: number): string {
  if (decimals === 0) return raw.toString()
  const s = raw.toString().padStart(decimals + 1, '0')
  const intPart = s.slice(0, -decimals).replace(/^0+(?=\d)/, '')
  const fracPart = s.slice(-decimals).replace(/0+$/, '')
  return fracPart ? `${intPart}.${fracPart}` : intPart
}

function safeBigInt(s: string): bigint | undefined {
  try { return BigInt(s) } catch { return undefined }
}

interface OoResp {
  code: number
  error?: string
  data?: {
    outAmount: string
    estimatedGas?: string
    path?: {
      routes?: Array<{
        subRoutes?: Array<{
          from?: string
          to?: string
          dexes?: Array<{
            dex?: string
            id?: string
            percentage?: number
          }>
        }>
      }>
    }
  }
}
