import { useState } from 'react'
import { useSettingsStore } from '../store/settings'
import { usePoolsStore } from '../store/pools'

export function SettingsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { apiKeys, setApiKey, refreshIntervalSec, setRefreshInterval } = useSettingsStore()
  const { pools, importPools, resetToSeed } = usePoolsStore()
  const [oneinchKey, setOneinchKey] = useState(apiKeys.oneinch ?? '')
  const [zeroxKey, setZeroxKey] = useState(apiKeys.zerox ?? '')
  const [importErr, setImportErr] = useState<string | null>(null)

  if (!open) return null

  function exportJson() {
    const blob = new Blob([JSON.stringify(pools, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `balancer-monitor-pools-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  function importJson(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    if (!f) return
    f.text().then((t) => {
      try {
        const parsed = JSON.parse(t)
        if (!Array.isArray(parsed)) throw new Error('not an array')
        importPools(parsed)
        setImportErr(null)
      } catch (err) {
        setImportErr((err as Error).message)
      }
    })
  }

  return (
    <div className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-bal-surface border border-bal-border rounded-xl p-5 w-full max-w-lg" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-white font-semibold">Settings</h2>
          <button onClick={onClose} className="text-bal-muted hover:text-white text-lg">×</button>
        </div>

        <div className="space-y-5 text-sm">
          <section>
            <h3 className="text-bal-muted text-xs uppercase tracking-wide mb-2">API keys</h3>
            <p className="text-xs text-bal-muted mb-3">
              Stored locally in your browser. Never sent anywhere except to the corresponding aggregator.
            </p>
            <Field label="1inch API key (dev.1inch.dev)">
              <input
                type="password"
                value={oneinchKey}
                onChange={(e) => setOneinchKey(e.target.value)}
                onBlur={() => setApiKey('oneinch', oneinchKey)}
                className="w-full bg-bal-surface-hi border border-bal-border rounded px-2 py-1.5 text-white font-mono"
              />
            </Field>
            <Field label="0x API key (0x.org/docs/api)">
              <input
                type="password"
                value={zeroxKey}
                onChange={(e) => setZeroxKey(e.target.value)}
                onBlur={() => setApiKey('zerox', zeroxKey)}
                className="w-full bg-bal-surface-hi border border-bal-border rounded px-2 py-1.5 text-white font-mono"
              />
            </Field>
          </section>

          <section>
            <h3 className="text-bal-muted text-xs uppercase tracking-wide mb-2">Auto-refresh</h3>
            <select
              value={refreshIntervalSec}
              onChange={(e) => setRefreshInterval(Number(e.target.value))}
              className="bg-bal-surface-hi border border-bal-border rounded px-2 py-1.5 text-white"
            >
              <option value="0">Off</option>
              <option value="30">Every 30s</option>
              <option value="60">Every minute</option>
              <option value="300">Every 5 minutes</option>
            </select>
          </section>

          <section>
            <h3 className="text-bal-muted text-xs uppercase tracking-wide mb-2">Pool list</h3>
            <div className="flex flex-wrap gap-2">
              <button onClick={exportJson} className="px-2.5 py-1 rounded text-xs bg-bal-surface-hi hover:bg-bal-border">Export JSON</button>
              <label className="px-2.5 py-1 rounded text-xs bg-bal-surface-hi hover:bg-bal-border cursor-pointer">
                Import JSON
                <input type="file" accept="application/json" className="hidden" onChange={importJson} />
              </label>
              <button
                onClick={() => {
                  if (confirm('Reset to the seeded 15 pools? This will replace your current list.')) resetToSeed()
                }}
                className="px-2.5 py-1 rounded text-xs bg-bal-surface-hi hover:bg-rose-500/20 hover:text-rose-300"
              >
                Reset to seed
              </button>
            </div>
            {importErr && <div className="text-rose-300 text-xs mt-2">{importErr}</div>}
          </section>
        </div>

        <div className="flex justify-end pt-4">
          <button onClick={onClose} className="px-3 py-1.5 rounded text-sm bg-bal-blue text-white hover:bg-bal-blue/80">Done</button>
        </div>
      </div>
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="mb-2">
      <div className="text-bal-muted text-xs mb-1">{label}</div>
      {children}
    </div>
  )
}
