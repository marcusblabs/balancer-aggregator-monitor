import { createPublicClient, http, getContract, parseAbi, type PublicClient } from 'viem'
import { CHAINS, type ChainInfo } from '../chains'

const erc20Abi = parseAbi([
  'function decimals() view returns (uint8)',
  'function symbol() view returns (string)',
  'function name() view returns (string)',
])

const clientCache = new Map<string, PublicClient>()

function getClient(chain: ChainInfo): PublicClient {
  const cached = clientCache.get(chain.slug)
  if (cached) return cached
  const c = createPublicClient({
    transport: http(chain.rpc[0]),
    chain: {
      id: chain.id,
      name: chain.name,
      nativeCurrency: { name: 'Native', symbol: chain.short, decimals: 18 },
      rpcUrls: { default: { http: chain.rpc }, public: { http: chain.rpc } },
    },
  })
  clientCache.set(chain.slug, c)
  return c
}

export interface TokenMeta {
  address: string
  decimals: number
  symbol: string
  name?: string
}

export async function readTokenMeta(
  chainSlug: string,
  address: string,
): Promise<TokenMeta> {
  const chain = CHAINS[chainSlug]
  if (!chain) throw new Error(`Unknown chain ${chainSlug}`)
  const client = getClient(chain)
  const contract = getContract({
    address: address as `0x${string}`,
    abi: erc20Abi,
    client,
  })

  // Some tokens (rare) revert on symbol(); fall back to "?" in that case.
  const [decimals, symbol, name] = await Promise.all([
    contract.read.decimals(),
    contract.read.symbol().catch(() => '?'),
    contract.read.name().catch(() => undefined),
  ])
  return { address: address.toLowerCase(), decimals: Number(decimals), symbol, name }
}
