import { NavLink, Outlet } from 'react-router-dom'

const tabs = [
  { to: '/', label: '行情', end: true },
  { to: '/reports', label: '报告', end: false },
  { to: '/backtest', label: '回测', end: true },
]

export function AppShell() {
  return (
    <div className="shell">
      <header className="shell-header">
        <div className="shell-header-inner">
          <div className="brand">Nethuns</div>
          <nav className="tabs">
            {tabs.map((tab) => (
              <NavLink
                key={tab.to}
                to={tab.to}
                end={tab.end}
                className={({ isActive }) => (isActive ? 'tab active' : 'tab')}
              >
                {tab.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>
      <Outlet />
    </div>
  )
}
