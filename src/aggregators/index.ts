import type { AggregatorAdapter } from './types'
import { kyberswap } from './kyberswap'
import { openocean } from './openocean'
import { odos } from './odos'
import { paraswap } from './paraswap'
import { balancerSor } from './balancerSor'
import { oneinch } from './oneinch'
import { zerox } from './zerox'

export const ADAPTERS: AggregatorAdapter[] = [
  balancerSor,
  kyberswap,
  paraswap,
  odos,
  openocean,
  oneinch,
  zerox,
]

export const ADAPTERS_BY_ID: Record<string, AggregatorAdapter> = Object.fromEntries(
  ADAPTERS.map((a) => [a.id, a]),
)

export type { AggregatorAdapter }
export * from './types'
