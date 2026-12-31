import { Link, useLocation } from 'react-router-dom'

/** `group` filters the side menu to that group when clicked. */
export type Crumb = { label: string; to?: string; onClick?: () => void; group?: string }

const SECTIONS: Record<string, Crumb> = {
  '': { label: '行情' },
  strategies: { label: '策略', to: '/strategies' },
  backtest: { label: '回测', to: '/backtest' },
  reports: { label: '报告', to: '/reports' },
}

export function Breadcrumbs({ trail = [], onSection }: { trail?: Crumb[]; onSection?: () => void }) {
  const { pathname } = useLocation()
  const key = pathname.split('/')[1] ?? ''
  const section = SECTIONS[key] ?? SECTIONS['']
  const crumbs: Crumb[] = [
    ...(key ? [{ label: '首页', to: '/' }] : []),
    onSection ? { label: section.label, onClick: onSection } : section,
    ...trail.filter((crumb) => crumb.label),
  ]

  return (
    <nav className="breadcrumbs" aria-label="面包屑">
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
