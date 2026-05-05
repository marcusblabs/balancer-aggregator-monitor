import { CHAIN_LIST } from '../chains'

export function ChainFilter({
  active,
  poolsByChain,
  onChange,
}: {
  active: string | null
  poolsByChain: Record<string, number>
  onChange: (slug: string | null) => void
}) {
  const total = Object.values(poolsByChain).reduce((a, b) => a + b, 0)
  return (
    <div className="flex flex-wrap gap-1.5">
      <Chip
        label="All"
        count={total}
        active={active === null}
        onClick={() => onChange(null)}
      />
      {CHAIN_LIST.filter((c) => poolsByChain[c.slug]).map((c) => (
        <Chip
          key={c.slug}
          label={c.name}
          short={c.short}
          color={c.color}
          count={poolsByChain[c.slug] ?? 0}
          active={active === c.slug}
          onClick={() => onChange(c.slug)}
        />
      ))}
    </div>
  )
}

function Chip({
  label,
  short,
  count,
  active,
  color,
  onClick,
}: {
  label: string
  short?: string
  count: number
  active: boolean
  color?: string
  onClick: () => void
}) {
  return (
    <button
      onClick={onClick}
      className={`px-2.5 py-1 rounded-md text-xs font-medium ring-1 transition-colors flex items-center gap-1.5 ${
        active
          ? 'bg-white text-bal-bg ring-white/0'
          : 'bg-bal-surface text-bal-text ring-bal-border hover:bg-bal-surface-hi'
      }`}
    >
      {color && <span className="size-1.5 rounded-full" style={{ background: color }} />}
      <span>{short ?? label}</span>
      <span className={active ? 'text-bal-muted' : 'text-bal-muted'}>{count}</span>
    </button>
  )
}
