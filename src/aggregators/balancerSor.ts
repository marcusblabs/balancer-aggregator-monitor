import type { AggregatorAdapter, RouteHop } from './types'
import { err, ok, lower, DEFAULT_FETCH_TIMEOUT, withTimeout } from './_util'
import { CHAINS } from '../chains'

// Balancer SOR via api-v3.balancer.fi/graphql.
// Quotes the best route across Balancer pools only.

const QUERY = `query Q($chain: GqlChain!, $tokenIn: String!, $tokenOut: String!, $swapAmount: AmountHumanReadable!, $swapType: GqlSorSwapType!) {
  sorGetSwapPaths(chain: $chain, tokenIn: $tokenIn, tokenOut: $tokenOut, swapAmount: $swapAmount, swapType: $swapType) {
    tokenInAmount
    tokenOutAmount
    returnAmount
    paths {
      protocolVersion
      pools
      tokens { address decimals }
      inputAmountRaw
      outputAmountRaw
    }
  }
}`

export const balancerSor: AggregatorAdapter = {
  id: 'balancer-sor',
  name: 'Balancer SOR',
  supports: (chain) => Boolean(CHAINS[chain]?.balancerSorChain),

  async fetchQuote(req) {
    const chain = CHAINS[req.chainSlug]
    if (!chain) return err(`Unknown chain: ${req.chainSlug}`)

    const swapAmount = formatWhole(req.amountIn, req.tokenIn.decimals)
    let json: unknown
    try {
      const r = await withTimeout(
        fetch('https://api-v3.balancer.fi/graphql', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            query: QUERY,
            variables: {
              chain: chain.balancerSorChain,
              tokenIn: req.tokenIn.address,
              tokenOut: req.tokenOut.address,
              swapAmount,
              swapType: 'EXACT_IN',
            },
          }),
          signal: req.signal,
        }),
        DEFAULT_FETCH_TIMEOUT,
        req.signal,
      )
      json = await r.json()
    } catch (e) {
      return err(`fetch failed: ${(e as Error).message}`)
    }

    const j = json as SorResp
    if (j.errors?.length) return err(j.errors[0].message, json)

    const data = j.data?.sorGetSwapPaths
    if (!data) return err('empty response', json)
    if (!data.paths?.length) return err('no path found', json)

    const hops: RouteHop[] = []
    for (const path of data.paths) {
      for (let i = 0; i < path.pools.length; i++) {
        hops.push({
          poolAddress: lower(path.pools[i]),
          protocol: `Balancer V${path.protocolVersion ?? 3}`,
          tokenIn: path.tokens[i] ? lower(path.tokens[i].address) : undefined,
          tokenOut: path.tokens[i + 1] ? lower(path.tokens[i + 1].address) : undefined,
        })
      }
    }

    let amountOut: bigint
    try {
      amountOut = BigInt(data.tokenOutAmount)
    } catch {
      return err('tokenOutAmount not numeric', json)
    }
    return ok(amountOut, hops, req.poolAddress, json)
  },
}

function formatWhole(raw: bigint, decimals: number): string {
  if (decimals === 0) return raw.toString()
  const s = raw.toString().padStart(decimals + 1, '0')
  const intPart = s.slice(0, -decimals).replace(/^0+(?=\d)/, '')
  const fracPart = s.slice(-decimals).replace(/0+$/, '')
  return fracPart ? `${intPart}.${fracPart}` : intPart
}

interface SorResp {
  errors?: Array<{ message: string }>
  data?: {
    sorGetSwapPaths?: {
      tokenInAmount: string
      tokenOutAmount: string
      returnAmount: string
      paths: Array<{
        protocolVersion?: number
        pools: string[]
        tokens: Array<{ address: string; decimals: number }>
        inputAmountRaw: string
        outputAmountRaw: string
      }>
    }
  }
}
