import { t, type MessageKey } from '../i18n'
import { Link, useLocation } from 'react-router-dom'

/** `group` filters the side menu to that group when clicked. */
export type Crumb = { label: string; to?: string; onClick?: () => void; group?: string }

/** Primary tabs: breadcrumb shows section only (no 「首页」 prefix), same as 行情. */
const TOP_LEVEL_SECTIONS = new Set([
  'strategies',
  'backtests',
  'paper',
  'live',
  'config',
])

/** Pages opened from a main area (not a top tab); show parent link before section. */
const SECTION_PARENT: Record<string, Crumb> = {
  fees: { label: '配置', to: '/config' },
  symbols: { label: '配置', to: '/config' },
  indicators: { label: '配置', to: '/config' },
}

const SECTIONS: Record<string, Crumb> = {
  '': { label: '行情' },
  indicators: { label: '指标', to: '/indicators' },
  strategies: { label: '策略列表', to: '/strategies' },
  backtests: { label: '回测', to: '/backtests' },
  paper: { label: '仿真盘', to: '/paper' },
  live: { label: '实盘', to: '/live' },
  config: { label: '配置', to: '/config' },
  fees: { label: '手续费', to: '/fees' },
  symbols: { label: '标的', to: '/symbols' },
}

export function Breadcrumbs({ trail = [], onSection }: { trail?: Crumb[]; onSection?: () => void }) {
  const { pathname } = useLocation()
  const key = pathname.split('/')[1] ?? ''
  const found = SECTIONS[key] ?? SECTIONS['']
  const section = { ...found, label: t(found.label as MessageKey) }
  const parent = SECTION_PARENT[key]
  const crumbs: Crumb[] = []
  if (key && !TOP_LEVEL_SECTIONS.has(key) && !parent) {
    crumbs.push({ label: t('首页'), to: '/' })
  }
  if (parent) {
    crumbs.push({ ...parent, label: t(parent.label as MessageKey) })
  }
  crumbs.push(onSection ? { label: section.label, onClick: onSection } : section)
  crumbs.push(...trail.filter((crumb) => crumb.label))

  return (
    <nav className="breadcrumbs" aria-label={t('面包屑')}>
      <ol>
        {crumbs.map((crumb, index) => (
          <li key={index}>
            {index === crumbs.length - 1 ? (
              <span aria-current="page">{crumb.label}</span>
            ) : crumb.onClick ? (
              <button type="button" onClick={crumb.onClick}>
                {crumb.label}
              </button>
            ) : crumb.to ? (
              <Link to={crumb.to}>{crumb.label}</Link>
            ) : (
              <span>{crumb.label}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  )
}
