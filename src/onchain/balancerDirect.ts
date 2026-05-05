import { CHAINS } from '../chains'

// "Balancer-direct" baseline: the best amountOut Balancer's SOR can produce when
// routing through Balancer pools alone. We deliberately do *not* pass `poolIds`,
// because boosted-pool swaps fan out across multiple internal pools (the buffer
// pools wrapping each underlying token) — filtering to a single id breaks them.
// The unfiltered SOR result IS the ground-truth for "how the pool would price
// this swap when used as Balancer intends" since SOR routes only through
// Balancer liquidity.

const QUERY = `query Q($chain: GqlChain!, $tokenIn: String!, $tokenOut: String!, $swapAmount: AmountHumanReadable!, $swapType: GqlSorSwapType!) {
  sorGetSwapPaths(chain: $chain, tokenIn: $tokenIn, tokenOut: $tokenOut, swapAmount: $swapAmount, swapType: $swapType) {
    tokenInAmount
    tokenOutAmount
    returnAmount
    paths { pools }
  }
}`

export interface BalancerDirectQuote {
  amountOut: bigint | null
  message: string
  /** True iff the chosen Balancer SOR route includes the target pool. */
  includesTargetPool: boolean | null
  fetchedAt: number
}

export async function quoteBalancerDirect(opts: {
  chainSlug: string
  poolAddress: string
  tokenIn: { address: string; decimals: number }
  tokenOut: { address: string; decimals: number }
  amountIn: bigint
  signal?: AbortSignal
}): Promise<BalancerDirectQuote> {
  const chain = CHAINS[opts.chainSlug]
  if (!chain) {
    return {
      amountOut: null,
      message: `unknown chain ${opts.chainSlug}`,
      includesTargetPool: null,
      fetchedAt: Date.now(),
    }
  }

  const swapAmount = formatWhole(opts.amountIn, opts.tokenIn.decimals)
  const target = opts.poolAddress.toLowerCase()

  let json: unknown
  try {
    const r = await fetch('https://api-v3.balancer.fi/graphql', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        query: QUERY,
        variables: {
          chain: chain.balancerSorChain,
          tokenIn: opts.tokenIn.address,
          tokenOut: opts.tokenOut.address,
          swapAmount,
          swapType: 'EXACT_IN',
        },
      }),
      signal: opts.signal,
    })
    if (!r.ok) {
      return {
        amountOut: null,
        message: `HTTP ${r.status}`,
        includesTargetPool: null,
        fetchedAt: Date.now(),
      }
    }
    json = await r.json()
  } catch (e) {
    return {
      amountOut: null,
      message: `fetch failed: ${(e as Error).message}`,
      includesTargetPool: null,
      fetchedAt: Date.now(),
    }
  }

  const j = json as Resp
  if (j.errors?.length) {
    return {
      amountOut: null,
      message: j.errors[0].message,
      includesTargetPool: null,
      fetchedAt: Date.now(),
    }
  }
  const data = j.data?.sorGetSwapPaths
  if (!data || !data.paths?.length) {
    return {
      amountOut: null,
      message: 'no path',
      includesTargetPool: null,
      fetchedAt: Date.now(),
    }
  }
  let amountOut: bigint
  try {
    amountOut = BigInt(data.tokenOutAmount)
  } catch {
    return {
      amountOut: null,
      message: 'tokenOutAmount not numeric',
      includesTargetPool: null,
      fetchedAt: Date.now(),
    }
  }
  if (amountOut === 0n) {
    return {
      amountOut: null,
      message: 'zero amountOut',
      includesTargetPool: null,
      fetchedAt: Date.now(),
    }
  }
  const includesTargetPool = data.paths.some((p) =>
    p.pools.some((id) => id.toLowerCase() === target),
  )
  return {
    amountOut,
    message: includesTargetPool ? 'ok' : 'ok (route did not include target pool)',
    includesTargetPool,
    fetchedAt: Date.now(),
  }
}

function formatWhole(raw: bigint, decimals: number): string {
  if (decimals === 0) return raw.toString()
  const s = raw.toString().padStart(decimals + 1, '0')
  const intPart = s.slice(0, -decimals).replace(/^0+(?=\d)/, '')
  const fracPart = s.slice(-decimals).replace(/0+$/, '')
  return fracPart ? `${intPart}.${fracPart}` : intPart
}

interface Resp {
  errors?: Array<{ message: string }>
  data?: {
    sorGetSwapPaths?: {
      tokenInAmount: string
      tokenOutAmount: string
      returnAmount: string
      paths?: Array<{ pools: string[] }>
    }
  }
}
