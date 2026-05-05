import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import seedPoolsJson from '../data/seedPools.json'

export interface PoolToken {
  address: string
  decimals: number
  symbol: string
  name?: string
}

export interface PoolConfig {
  id: string // unique within store. Format: chainSlug-name, must be stable.
  name: string
  chainSlug: string
  poolAddress: string // lowercase
  tokenIn: PoolToken
  tokenOut: PoolToken
  /** Raw amount-in as a decimal string, in tokenIn's decimals (matches go-monitoring). */
  amountIn: string
  needsManualReview?: boolean
  /** True when this pool was added by the user (not from seed). */
  custom?: boolean
}

interface PoolsState {
  pools: PoolConfig[]
  addPool: (p: Omit<PoolConfig, 'custom'>) => void
  updatePool: (id: string, patch: Partial<PoolConfig>) => void
  removePool: (id: string) => void
  resetToSeed: () => void
  importPools: (pools: PoolConfig[], replace?: boolean) => void
  exportPools: () => PoolConfig[]
}

const SEED: PoolConfig[] = (seedPoolsJson as unknown as PoolConfig[]).map((p) => ({
  ...p,
  poolAddress: p.poolAddress.toLowerCase(),
  tokenIn: { ...p.tokenIn, address: p.tokenIn.address.toLowerCase() },
  tokenOut: { ...p.tokenOut, address: p.tokenOut.address.toLowerCase() },
  custom: false,
}))

export const usePoolsStore = create<PoolsState>()(
  persist(
    (set, get) => ({
      pools: SEED,
      addPool: (p) =>
        set((s) => ({
          pools: [...s.pools.filter((x) => x.id !== p.id), { ...p, custom: true }],
        })),
      updatePool: (id, patch) =>
        set((s) => ({ pools: s.pools.map((p) => (p.id === id ? { ...p, ...patch } : p)) })),
      removePool: (id) => set((s) => ({ pools: s.pools.filter((p) => p.id !== id) })),
      resetToSeed: () => set({ pools: SEED }),
      importPools: (pools, replace = false) =>
        set((s) => {
          if (replace) return { pools }
          const map = new Map(s.pools.map((p) => [p.id, p]))
          for (const p of pools) map.set(p.id, p)
          return { pools: [...map.values()] }
        }),
      exportPools: () => get().pools,
    }),
    {
      name: 'bal-monitor-pools/v1',
      storage: createJSONStorage(() => localStorage),
    },
  ),
)
