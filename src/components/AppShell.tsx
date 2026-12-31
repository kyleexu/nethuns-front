import { NavLink, Outlet } from 'react-router-dom'
import { SideMenuProvider, useSideMenuState, type SideMenuItem } from '../sideMenu'

const tabs = [
  { to: '/', label: '行情', end: true },
  { to: '/strategies', label: '策略', end: true },
  { to: '/backtest', label: '回测', end: true },
  { to: '/reports', label: '报告', end: false },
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

function SideItem({ item }: { item: SideMenuItem }) {
  const className = `sider-item${item.active ? ' active' : ''}`
  const body = (
    <>
      <strong>{item.label}</strong>
      {item.hint ? <span>{item.hint}</span> : null}
    </>
  )
  if (item.to) {
    return (
      <NavLink to={item.to} className={className} onClick={item.onClick}>
        {body}
      </NavLink>
    )
  }
  return (
    <button type="button" className={className} onClick={item.onClick}>
      {body}
    </button>
  )
}

function ShellFrame() {
  const { menu, mobileShowContent } = useSideMenuState()
  const items = menu?.items ?? []
  let lastGroup = ''

  return (
    <div className={`shell${mobileShowContent ? '' : ' show-sider'}`}>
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
      <div className="shell-body">
        <aside className="shell-sider" aria-label="左侧菜单">
          <div className="sider-head">
            <span>{menu?.title ?? '菜单'}</span>
            {menu?.actionLabel && menu.onAction ? (
              <button type="button" className="ghost" onClick={menu.onAction}>
                {menu.actionLabel}
              </button>
            ) : null}
          </div>
          {items.length === 0 ? (
            <div className="sider-empty">{menu?.empty ?? '暂无菜单'}</div>
          ) : (
            <div className="sider-list">
              {items.map((item) => {
                const group = item.group && item.group !== lastGroup ? item.group : null
                lastGroup = item.group ?? lastGroup
                return (
                  <div key={item.key}>
                    {group ? <div className="sider-group">{group}</div> : null}
                    <SideItem item={item} />
                  </div>
                )
              })}
            </div>
          )}
        </aside>
        <main className="shell-main">
          <Outlet />
        </main>
      </div>
      <nav className="tabs tabs-mobile" aria-label="手机导航">
        <TabLinks />
      </nav>
    </div>
  )
}

export function AppShell() {
  return (
    <SideMenuProvider>
      <ShellFrame />
    </SideMenuProvider>
  )
}
