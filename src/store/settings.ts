import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'

interface SettingsState {
  apiKeys: { oneinch?: string; zerox?: string }
  /** Auto-refresh interval in seconds. 0 = off. */
  refreshIntervalSec: number
  setApiKey: (id: 'oneinch' | 'zerox', key: string) => void
  setRefreshInterval: (sec: number) => void
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      apiKeys: {},
      refreshIntervalSec: 0,
      setApiKey: (id, key) =>
        set((s) => ({ apiKeys: { ...s.apiKeys, [id]: key.trim() || undefined } })),
      setRefreshInterval: (sec) => set({ refreshIntervalSec: Math.max(0, Math.floor(sec)) }),
    }),
    {
      name: 'bal-monitor-settings/v1',
      storage: createJSONStorage(() => localStorage),
    },
  ),
)
