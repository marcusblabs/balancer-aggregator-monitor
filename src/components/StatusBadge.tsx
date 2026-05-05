import type { IntegrationStatus } from '../aggregators/types'

const LABEL: Record<IntegrationStatus, string> = {
  integrated: 'Integrated',
  'routed-around': 'Routed around',
  error: 'Error',
  'needs-key': 'Needs key',
  unknown: 'Unparsed',
}

const TONE: Record<IntegrationStatus, string> = {
  integrated: 'bg-emerald-500/15 text-emerald-300 ring-emerald-400/30',
  'routed-around': 'bg-amber-500/15 text-amber-300 ring-amber-400/30',
  error: 'bg-rose-500/15 text-rose-300 ring-rose-400/30',
  'needs-key': 'bg-sky-500/15 text-sky-300 ring-sky-400/30',
  unknown: 'bg-slate-500/15 text-slate-300 ring-slate-400/30',
}

const DOT: Record<IntegrationStatus, string> = {
  integrated: 'bg-emerald-400',
  'routed-around': 'bg-amber-400',
  error: 'bg-rose-400',
  'needs-key': 'bg-sky-400',
  unknown: 'bg-slate-400',
}

export function StatusBadge({ status, compact = false }: { status: IntegrationStatus; compact?: boolean }) {
  if (compact) {
    return <span className={`inline-block size-2 rounded-full ${DOT[status]}`} aria-label={LABEL[status]} />
  }
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs font-medium ring-1 ${TONE[status]}`}
    >
      <span className={`inline-block size-1.5 rounded-full ${DOT[status]}`} />
      {LABEL[status]}
    </span>
  )
}
