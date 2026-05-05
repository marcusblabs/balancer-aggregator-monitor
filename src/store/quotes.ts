import { create } from 'zustand'
import type { QuoteResult } from '../aggregators/types'
import type { BalancerDirectQuote } from '../onchain/balancerDirect'

export interface PoolStatus {
  /** Per-aggregator quote keyed by adapter id. */
  byAdapter: Record<string, QuoteResult | undefined>
  inflight: Set<string> // adapter ids currently fetching
  balancerDirect?: BalancerDirectQuote
  balancerDirectInflight?: boolean
  lastRefreshedAt?: number
}

interface QuotesState {
  /** Keyed by pool id. */
  byPool: Record<string, PoolStatus>
  setQuote: (poolId: string, adapterId: string, q: QuoteResult) => void
  setInflight: (poolId: string, adapterId: string, on: boolean) => void
  setBalancerDirect: (poolId: string, q: BalancerDirectQuote) => void
  setBalancerDirectInflight: (poolId: string, on: boolean) => void
  markRefreshed: (poolId: string) => void
  clearAll: () => void
}

const empty = (): PoolStatus => ({ byAdapter: {}, inflight: new Set() })

export const useQuotesStore = create<QuotesState>((set) => ({
  byPool: {},

  setQuote: (poolId, adapterId, q) =>
    set((s) => {
      const cur = s.byPool[poolId] ?? empty()
      const inflight = new Set(cur.inflight)
      inflight.delete(adapterId)
      return {
        byPool: {
          ...s.byPool,
          [poolId]: {
            ...cur,
            byAdapter: { ...cur.byAdapter, [adapterId]: q },
            inflight,
          },
        },
      }
    }),

  setInflight: (poolId, adapterId, on) =>
    set((s) => {
      const cur = s.byPool[poolId] ?? empty()
      const inflight = new Set(cur.inflight)
      if (on) inflight.add(adapterId)
      else inflight.delete(adapterId)
      return { byPool: { ...s.byPool, [poolId]: { ...cur, inflight } } }
    }),

  setBalancerDirect: (poolId, q) =>
    set((s) => {
      const cur = s.byPool[poolId] ?? empty()
      return {
        byPool: {
          ...s.byPool,
          [poolId]: { ...cur, balancerDirect: q, balancerDirectInflight: false },
        },
      }
    }),

  setBalancerDirectInflight: (poolId, on) =>
    set((s) => {
      const cur = s.byPool[poolId] ?? empty()
      return { byPool: { ...s.byPool, [poolId]: { ...cur, balancerDirectInflight: on } } }
    }),

  markRefreshed: (poolId) =>
    set((s) => {
      const cur = s.byPool[poolId] ?? empty()
      return {
        byPool: { ...s.byPool, [poolId]: { ...cur, lastRefreshedAt: Date.now() } },
      }
    }),

  clearAll: () => set({ byPool: {} }),
}))
