import { t, type MessageKey } from '../i18n'
import { Link, useLocation } from 'react-router-dom'

/** `group` filters the side menu to that group when clicked. */
export type Crumb = { label: string; to?: string; onClick?: () => void; group?: string }

const SECTIONS: Record<string, Crumb> = {
  '': { label: '行情' },
  indicators: { label: '指标', to: '/indicators' },
  strategies: { label: '策略列表', to: '/strategies' },
  backtests: { label: '回测', to: '/backtests' },
  paper: { label: '仿真盘', to: '/paper' },
  live: { label: '实盘', to: '/live' },
  fees: { label: '手续费模板', to: '/fees' },
  symbols: { label: '标的管理', to: '/symbols' },
}

export function Breadcrumbs({ trail = [], onSection }: { trail?: Crumb[]; onSection?: () => void }) {
  const { pathname } = useLocation()
  const key = pathname.split('/')[1] ?? ''
  const found = SECTIONS[key] ?? SECTIONS['']
  const section = { ...found, label: t(found.label as MessageKey) }
  const crumbs: Crumb[] = [
    ...(key ? [{ label: t('首页'), to: '/' }] : []),
    onSection ? { label: section.label, onClick: onSection } : section,
    ...trail.filter((crumb) => crumb.label),
  ]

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
