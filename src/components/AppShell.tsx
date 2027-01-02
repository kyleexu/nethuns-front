import { fetchSymbols, logout } from '../api'
import { replaceSymbolCatalog } from '../symbolCatalog'
import { takeLoginNotice } from '../auth'
import { setLang, t, useLang, type MessageKey } from '../i18n'
import { Fragment, useEffect, useRef, useState } from 'react'
import { Breadcrumbs } from './Breadcrumbs'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { readPref, writePref } from '../prefs'
import { SideMenuProvider, useSideMenuState, type SideMenuItem, type SideMenuModel } from '../sideMenu'

const CONFIG_PATHS = ['/config', '/symbols', '/fees']

const tabs: { to: string; label: MessageKey; end: boolean; activePrefix?: string[] }[] = [
  { to: '/', label: '行情', end: true },
  { to: '/indicators', label: '指标', end: false },
  { to: '/strategies', label: '策略列表', end: false },
  { to: '/backtests', label: '回测', end: false },
  { to: '/paper', label: '仿真盘', end: false },
  { to: '/live', label: '实盘', end: false },
  { to: '/config', label: '配置管理', end: true, activePrefix: CONFIG_PATHS },
]

function tabActive(pathname: string, tab: (typeof tabs)[number]) {
  if (tab.activePrefix) {
    return tab.activePrefix.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))
  }
  return tab.end ? pathname === tab.to : pathname === tab.to || pathname.startsWith(`${tab.to}/`)
}

function TabLinks() {
  const { pathname } = useLocation()
  return (
    <>
      {tabs.map((tab) => {
        const isActive = tabActive(pathname, tab)
        return (
          <NavLink key={tab.to} to={tab.to} end={tab.end} className={isActive ? 'tab active' : 'tab'}>
            {t(tab.label)}
          </NavLink>
        )
      })}
    </>
  )
}

function SideItem({ item }: { item: SideMenuItem }) {
  const ref = useRef<HTMLElement | null>(null)
  useEffect(() => {
    if (item.active) {
      ref.current?.scrollIntoView({ block: 'nearest' })
    }
  }, [item.active])
  const className = `sider-item${item.active ? ' active' : ''}`
  const body = (
    <>
      <span className="sider-text">
        <span className="sider-label">
          {item.label}
          {item.code ? (
            <small className={item.code.startsWith('/') ? undefined : 'joined'}>
              {item.code.startsWith('/') ? item.code : `·${item.code}`}
            </small>
          ) : null}
        </span>
        {item.hint ? <span className="sider-hint">{item.hint}</span> : null}
      </span>
      {item.value ? <span className={`sider-value ${item.valueClass ?? ''}`.trim()}>{item.value}</span> : null}
    </>
  )
  if (item.to) {
    return (
      <Link
        ref={(node) => {
          ref.current = node
        }}
        to={item.to}
        className={className}
        aria-current={item.active ? 'page' : undefined}
      >
        {body}
      </Link>
    )
  }
  return (
    <button
      ref={(node) => {
        ref.current = node
      }}
      type="button"
      className={className}
      aria-pressed={item.active ?? false}
      onClick={item.onClick}
    >
      {body}
    </button>
  )
}

function matches(item: SideMenuItem, query: string): boolean {
  const text = `${item.label}${item.code ?? ''} ${item.key} ${item.hint ?? ''}`.toLowerCase()
  return text.includes(query)
}

type Filter = { search: string; group: string }

function SideMenu({
  menu,
  filter,
  setFilter,
  collapsed,
  onToggle,
}: {
  menu: SideMenuModel
  filter: Filter
  setFilter: (f: Filter) => void
  collapsed: boolean
  onToggle: () => void
}) {
  const { search, group } = filter
  const setSearch = (value: string) => setFilter({ search: value, group })
  const setGroup = (value: string) => setFilter({ search, group: value })
  const groups = [...new Set(menu.items.map((item) => item.group).filter((item): item is string => !!item))]
  const query = menu.searchable ? search.trim().toLowerCase() : ''
  const activeGroup = groups.includes(group) ? group : ''
  const items = menu.items.filter((item) => (!activeGroup || item.group === activeGroup) && (!query || matches(item, query)))

  return (
    <aside className={collapsed ? 'shell-sider collapsed' : 'shell-sider'} aria-label={menu.title}>
      <button
        type="button"
        className="sider-toggle"
        aria-expanded={!collapsed}
        aria-label={collapsed ? t('展开侧栏') : t('收起侧栏')}
        onClick={onToggle}
      >
        {collapsed ? '›' : '‹'}
      </button>
      {collapsed ? null : (
        <>
          {menu.searchable ? (
            <div className="sider-tools">
              <input
                type="search"
                value={search}
                placeholder={t('搜索代码或名称')}
                aria-label={t('搜索标的')}
                onChange={(event) => setSearch(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && items[0]) {
                    items[0].onClick?.()
                  }
                  if (event.key === 'Escape') {
                    setSearch('')
                  }
                }}
              />
              {groups.length > 1 ? (
                <div className="segmented" role="group" aria-label={t('市场')}>
                  {['', ...groups].map((item) => (
                    <button
                      key={item}
                      type="button"
                      className={group === item ? 'active' : ''}
                      aria-pressed={group === item}
                      onClick={() => setGroup(item)}
                    >
                      {item === '美股' ? t('美股简称') : item === '港股' ? t('港股简称') : item === '加密货币' ? t('加密') : item ? t(item as MessageKey) : t('全部')}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ) : (
            <div className="sider-head">
              <span>{menu.title}</span>
              {menu.actionLabel && menu.actionTo ? <Link to={menu.actionTo}>{menu.actionLabel}</Link> : null}
              {menu.actionLabel && menu.onAction ? (
                <button type="button" className="btn small" onClick={menu.onAction}>
                  {menu.actionLabel}
                </button>
              ) : null}
            </div>
          )}
          {items.length === 0 ? (
            <div className="sider-empty">{menu.items.length > 0 ? t('没有匹配的结果') : (menu.empty ?? '')}</div>
          ) : (
            <div className="sider-list">
              {items.map((item, index) => (
                <Fragment key={item.key}>
                  {item.group && !group && item.group !== items[index - 1]?.group ? (
                    <div className="sider-group">{t(item.group as MessageKey)}</div>
                  ) : null}
                  <SideItem item={item} />
                </Fragment>
              ))}
            </div>
          )}
        </>
      )}
    </aside>
  )
}

function LangSwitch() {
  const lang = useLang()
  return (
    <div className="lang-switch" role="group" aria-label="Language">
      <button type="button" lang="zh-CN" aria-pressed={lang === 'zh'} onClick={() => setLang('zh')}>
        中文
      </button>
      <button type="button" lang="en" aria-pressed={lang === 'en'} onClick={() => setLang('en')}>
        EN
      </button>
    </div>
  )
}

function ShellFrame() {
  useLang()
  const { menu, trail } = useSideMenuState()
  const { pathname } = useLocation()
  const section = pathname.split('/')[1] ?? ''
  const [filter, setFilter] = useState<Filter>({ search: '', group: '' })
  const [collapsed, setCollapsed] = useState(() => readPref('sider.collapsed', false))
  const openSider = () => {
    setCollapsed(false)
    writePref('sider.collapsed', false)
  }
  const crumbs = trail.map((crumb) =>
    crumb.group
      ? {
          ...crumb,
          onClick: () => {
            openSider()
            setFilter({ search: '', group: crumb.group ?? '' })
          },
        }
      : crumb,
  )
  const mainRef = useRef<HTMLElement | null>(null)
  const [loginNotice, setLoginNotice] = useState('')

  useEffect(() => {
    const notice = takeLoginNotice()
    if (notice) {
      setLoginNotice(notice)
    }
  }, [])

  useEffect(() => {
    mainRef.current?.scrollTo(0, 0)
    window.scrollTo(0, 0)
  }, [pathname])

  useEffect(() => {
    setFilter({ search: '', group: '' })
  }, [section])

  useEffect(() => {
    let cancelled = false
    fetchSymbols({ all: true })
      .then((items) => {
        if (!cancelled) {
          replaceSymbolCatalog(items)
        }
      })
      .catch(() => {
        // Pages fall back to symbol codes when the catalog is empty.
      })
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <div className="shell">
      <header className="shell-header">
        <div className="shell-header-inner">
          <div className="brand">
            <img className="brand-mark" src="/logo.png" alt="" />
            Nethuns
          </div>
          <nav className="tabs tabs-desktop" aria-label={t('主导航')}>
            <TabLinks />
          </nav>
          <div className="header-actions">
            <LangSwitch />
            <button type="button" className="btn quiet logout-btn" onClick={() => void logout()}>
              {t('退出')}
            </button>
          </div>
        </div>
      </header>
      <div className={menu ? (collapsed ? 'shell-body sider-collapsed' : 'shell-body') : 'shell-body no-sider'}>
        {menu ? (
          <SideMenu
            key={pathname.split('/')[1]}
            menu={menu}
            filter={filter}
            setFilter={setFilter}
            collapsed={collapsed}
            onToggle={() => {
              setCollapsed((current) => {
                writePref('sider.collapsed', !current)
                return !current
              })
            }}
          />
        ) : null}
        <div className="shell-content">
          <Breadcrumbs
            trail={crumbs}
            onSection={
              pathname === '/'
                ? () => {
                    openSider()
                    setFilter({ search: '', group: '' })
                  }
                : undefined
            }
          />
          <main className="shell-main" ref={mainRef}>
            {loginNotice ? <div className="auth-banner">{loginNotice}</div> : null}
            <Outlet />
          </main>
        </div>
      </div>
      <nav className="tabs tabs-mobile" aria-label={t('手机导航')}>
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
