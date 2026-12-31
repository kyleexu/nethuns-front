import { NavLink, Outlet } from 'react-router-dom'

const tabs = [
  { to: '/', label: '行情', end: true },
  { to: '/reports', label: '报告', end: false },
  { to: '/backtest', label: '回测', end: true },
]

function TabLinks() {
  return (
    <>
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
    </>
  )
}

export function AppShell() {
  return (
    <div className="shell">
      <header className="shell-header">
        <div className="shell-header-inner">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true" />
            Nethuns
          </div>
          <nav className="tabs tabs-desktop" aria-label="主导航">
            <TabLinks />
          </nav>
        </div>
      </header>
      <Outlet />
      <nav className="tabs tabs-mobile" aria-label="手机导航">
        <TabLinks />
      </nav>
    </div>
  )
}
