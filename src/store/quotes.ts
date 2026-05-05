import { create } from 'zustand'
import type { QuoteResult } from '../aggregators/types'
import type { BalancerDirectQuote } from '../onchain/balancerDirect'

/** Per-adapter quote state. Holds two QuoteResults:
 *  - `restricted`: aggregator forced to route only via Balancer V3 (the
 *    integration check). If this errors, integration is broken.
 *  - `market`: aggregator's unrestricted optimal route (context).
 */
export interface AdapterState {
  restricted?: QuoteResult
  market?: QuoteResult
}

export interface PoolStatus {
  byAdapter: Record<string, AdapterState | undefined>
  /** Adapter ids whose either restricted or market call is currently in flight. */
  inflight: Set<string>
  balancerDirect?: BalancerDirectQuote
  balancerDirectInflight?: boolean
  lastRefreshedAt?: number
}

interface QuotesState {
  byPool: Record<string, PoolStatus>
  setQuote: (
    poolId: string,
    adapterId: string,
    kind: 'restricted' | 'market',
    q: QuoteResult,
  ) => void
  setInflight: (poolId: string, adapterId: string, on: boolean) => void
  setBalancerDirect: (poolId: string, q: BalancerDirectQuote) => void
  setBalancerDirectInflight: (poolId: string, on: boolean) => void
  markRefreshed: (poolId: string) => void
  clearAll: () => void
}

const empty = (): PoolStatus => ({ byAdapter: {}, inflight: new Set() })

export const useQuotesStore = create<QuotesState>((set) => ({
  byPool: {},

  setQuote: (poolId, adapterId, kind, q) =>
    set((s) => {
      const cur = s.byPool[poolId] ?? empty()
      const prev = cur.byAdapter[adapterId] ?? {}
      return {
        byPool: {
          ...s.byPool,
          [poolId]: {
            ...cur,
            byAdapter: {
              ...cur.byAdapter,
              [adapterId]: { ...prev, [kind]: q },
            },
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
