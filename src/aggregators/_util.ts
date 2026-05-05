import type { QuoteRequest, QuoteResult, RouteHop } from './types'
import { routeUsesPool, trimRaw } from './types'

export function ok(
  amountOut: bigint,
  hops: RouteHop[],
  poolAddress: string,
  raw: unknown,
  extras: Partial<QuoteResult> = {},
): QuoteResult {
  const usesPool = hops.length === 0 ? null : routeUsesPool(hops, poolAddress)
  return {
    amountOut,
    usesPool,
    routeHops: hops,
    status: usesPool === true ? 'integrated' : usesPool === false ? 'routed-around' : 'unknown',
    message: usesPool === true ? 'Routed through pool' : usesPool === false ? 'Routed around pool' : 'Route not parseable',
    raw: trimRaw(raw),
    fetchedAt: Date.now(),
    ...extras,
  }
}

export function err(message: string, raw?: unknown, status: QuoteResult['status'] = 'error'): QuoteResult {
  return {
    amountOut: null,
    usesPool: null,
    routeHops: [],
    status,
    message,
    raw: trimRaw(raw),
    fetchedAt: Date.now(),
  }
}

export function withTimeout<T>(p: Promise<T>, ms: number, signal?: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`timeout after ${ms}ms`)), ms)
    signal?.addEventListener('abort', () => {
      clearTimeout(t)
      reject(new Error('aborted'))
    })
    p.then(
      (v) => {
        clearTimeout(t)
        resolve(v)
      },
      (e) => {
        clearTimeout(t)
        reject(e)
      },
    )
  })
}

export function lower(addr: string): string {
  return addr.toLowerCase()
}

export const DEFAULT_FETCH_TIMEOUT = 15000

export type Req = QuoteRequest
