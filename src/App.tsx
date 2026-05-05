import { useEffect } from 'react'
import { HashRouter, Routes, Route, NavLink } from 'react-router-dom'
import { MonitorView } from './views/MonitorView'
import { CompareView } from './views/CompareView'

export default function App() {
  useEffect(() => {
    document.documentElement.classList.add('dark')
  }, [])

  return (
    <HashRouter>
      <div className="min-h-screen flex flex-col">
        <header className="border-b border-bal-border bg-bal-surface/80 backdrop-blur sticky top-0 z-30">
          <div className="max-w-[1400px] mx-auto px-6 py-4 flex items-center gap-6">
            <div className="flex items-center gap-3">
              <div className="size-8 rounded-md bg-gradient-to-br from-bal-blue to-bal-violet" />
              <div>
                <div className="text-sm font-semibold text-white leading-none">
                  Balancer Aggregator Monitor
                </div>
                <div className="text-xs text-bal-muted mt-0.5">
                  Solver / aggregator integration check
                </div>
              </div>
            </div>
            <nav className="ml-auto flex items-center gap-1 text-sm">
              <NavTab to="/">Monitor</NavTab>
              <NavTab to="/compare">Compare vs go-monitoring</NavTab>
            </nav>
          </div>
        </header>

        <main className="flex-1 max-w-[1400px] w-full mx-auto px-6 py-6">
          <Routes>
            <Route path="/" element={<MonitorView />} />
            <Route path="/compare" element={<CompareView />} />
          </Routes>
        </main>

        <footer className="text-center text-xs text-bal-muted py-6 border-t border-bal-border">
          Static · live quotes from each aggregator's public API · no backend
        </footer>
      </div>
    </HashRouter>
  )
}

function NavTab({ to, children }: { to: string; children: React.ReactNode }) {
  return (
    <NavLink
      to={to}
      end
      className={({ isActive }) =>
        `px-3 py-1.5 rounded-md transition-colors ${
          isActive
            ? 'bg-bal-surface-hi text-white'
            : 'text-bal-muted hover:text-white hover:bg-bal-surface-hi/60'
        }`
      }
    >
      {children}
    </NavLink>
  )
}
