// Chain registry. RPCs are public, free, and CORS-friendly.
// Slugs match Balancer GraphQL API & frontend URLs.

export interface ChainInfo {
  id: number
  slug: string // matches go-monitoring naming
  name: string
  short: string
  rpc: string[] // ordered: try in order
  explorer: string
  balancerSorChain: string // GqlChain enum value used by api-v3.balancer.fi
  balancerFrontendSlug: string // for balancer.fi/pools/<slug>
  color: string // accent for chain badge
}

export const CHAINS: Record<string, ChainInfo> = {
  mainnet: {
    id: 1,
    slug: 'mainnet',
    name: 'Ethereum',
    short: 'ETH',
    rpc: [
      'https://eth.llamarpc.com',
      'https://ethereum-rpc.publicnode.com',
      'https://cloudflare-eth.com',
    ],
    explorer: 'https://etherscan.io',
    balancerSorChain: 'MAINNET',
    balancerFrontendSlug: 'ethereum',
    color: '#627eea',
  },
  arbitrum: {
    id: 42161,
    slug: 'arbitrum',
    name: 'Arbitrum',
    short: 'ARB',
    rpc: [
      'https://arbitrum.llamarpc.com',
      'https://arbitrum-one-rpc.publicnode.com',
    ],
    explorer: 'https://arbiscan.io',
    balancerSorChain: 'ARBITRUM',
    balancerFrontendSlug: 'arbitrum',
    color: '#28a0f0',
  },
  base: {
    id: 8453,
    slug: 'base',
    name: 'Base',
    short: 'BASE',
    rpc: [
      'https://base.llamarpc.com',
      'https://base-rpc.publicnode.com',
    ],
    explorer: 'https://basescan.org',
    balancerSorChain: 'BASE',
    balancerFrontendSlug: 'base',
    color: '#0052ff',
  },
  avax: {
    id: 43114,
    slug: 'avax',
    name: 'Avalanche',
    short: 'AVAX',
    rpc: [
      'https://avalanche.public-rpc.com',
      'https://avalanche-c-chain-rpc.publicnode.com',
    ],
    explorer: 'https://snowtrace.io',
    balancerSorChain: 'AVALANCHE',
    balancerFrontendSlug: 'avalanche',
    color: '#e84142',
  },
  gnosis: {
    id: 100,
    slug: 'gnosis',
    name: 'Gnosis',
    short: 'GNO',
    rpc: [
      'https://rpc.gnosischain.com',
      'https://gnosis-rpc.publicnode.com',
    ],
    explorer: 'https://gnosisscan.io',
    balancerSorChain: 'GNOSIS',
    balancerFrontendSlug: 'gnosis',
    color: '#04795b',
  },
  hyper: {
    id: 999,
    slug: 'hyper',
    name: 'Hyperliquid EVM',
    short: 'HYPER',
    rpc: ['https://rpc.hyperliquid.xyz/evm'],
    explorer: 'https://www.hyperscan.com',
    balancerSorChain: 'HYPEREVM',
    balancerFrontendSlug: 'hyperevm',
    color: '#97fce4',
  },
  monad: {
    id: 10143,
    slug: 'monad',
    name: 'Monad Testnet',
    short: 'MON',
    rpc: ['https://testnet-rpc.monad.xyz'],
    explorer: 'https://testnet.monadexplorer.com',
    balancerSorChain: 'MONAD',
    balancerFrontendSlug: 'monad',
    color: '#836ef9',
  },
  plasma: {
    id: 9745,
    slug: 'plasma',
    name: 'Plasma',
    short: 'PLA',
    rpc: ['https://rpc.plasma.to'],
    explorer: 'https://plasmascan.to',
    balancerSorChain: 'PLASMA',
    balancerFrontendSlug: 'plasma',
    color: '#22d3ee',
  },
}

export function chainBySlug(slug: string): ChainInfo | undefined {
  return CHAINS[slug.toLowerCase()]
}

export function chainById(id: number): ChainInfo | undefined {
  return Object.values(CHAINS).find((c) => c.id === id)
}

export const CHAIN_LIST = Object.values(CHAINS)
