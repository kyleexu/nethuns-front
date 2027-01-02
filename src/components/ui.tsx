import { t, type MessageKey } from '../i18n'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import type { IndicatorUsage } from '../api'
import { displaySymbol, displaySymbolFromInfo, groupSymbols } from '../format'
import type { SymbolInfo } from '../types'
import { Select } from './Select'

export function SymbolSelect({
  symbols,
  value,
  onChange,
  className,
}: {
  symbols: SymbolInfo[]
  value: string
  onChange: (value: string) => void
  className?: string
}) {
  const options =
    symbols.length === 0
      ? [{ value, label: displaySymbol(value) }]
      : groupSymbols(symbols).flatMap((group) =>
          group.items.map((item) => ({
            value: item.symbol,
            label: displaySymbolFromInfo(item),
            group: t(group.market as MessageKey),
          })),
        )
  return <Select label={t('标的')} className={className} value={value} options={options} onChange={onChange} searchable />
}

/** Single-line table cell that truncates with an ellipsis and shows the full text on hover. */
export function EllipsisCell({
  text,
  className = '',
  label,
  children,
}: {
  text: string
  className?: string
  label?: string
  children?: ReactNode
}) {
  const ref = useRef<HTMLSpanElement | null>(null)
  const [tip, setTip] = useState<{ left: number; top: number } | null>(null)

  useEffect(() => {
    if (!tip) {
      return
    }
    const hide = () => setTip(null)
    window.addEventListener('scroll', hide, true)
    return () => window.removeEventListener('scroll', hide, true)
  }, [tip])

  function show() {
    const node = ref.current
    if (node && node.scrollWidth > node.clientWidth) {
      const rect = node.getBoundingClientRect()
      setTip({ left: Math.max(10, Math.min(rect.left, window.innerWidth - 460)), top: rect.bottom + 7.5 })
    }
  }

  return (
    <td className={`ellipsis ${className}`.trim()} data-label={label}>
      <span ref={ref} onMouseEnter={show} onMouseLeave={() => setTip(null)} onFocus={show} onBlur={() => setTip(null)}>
        {children ?? text}
      </span>
      {tip ? createPortal(<div className="tooltip" role="tooltip" style={tip}>{text}</div>, document.body) : null}
    </td>
  )
}

export function ErrorNotice({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="notice error" role="alert">
      <span>{message}</span>
      {onRetry ? (
        <button type="button" className="btn small" onClick={onRetry}>
          {t('重试')}
        </button>
      ) : null}
    </div>
  )
}

export function EmptyState({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      <div>{children}</div>
      {action}
    </div>
  )
}

export function Loading({ children = t('加载中…') }: { children?: ReactNode }) {
  return (
    <div className="loading" role="status">
      {children}
    </div>
  )
}

export function IndicatorUsageNotice({ name, usage }: { name: string; usage: IndicatorUsage }) {
  return (
    <div className="usage-block" role="alert">
      <div>{t('指标「{0}」正在被使用，不能删除。', name)}</div>
      {usage.strategies.length > 0 ? (
        <div>
          <div>{t('使用它的策略')}</div>
          <div className="usage-links">
            {usage.strategies.map((item) => (
              <Link key={item.id} className="btn" to={`/strategies/${item.id}`}>
                {item.name}
              </Link>
            ))}
          </div>
        </div>
      ) : null}
      {usage.indicators.length > 0 ? (
        <div>
          <div>{t('使用它的组合指标')}</div>
          <div className="usage-links">
            {usage.indicators.map((item) => (
              <Link key={item.id} className="btn" to={`/indicators/${item.id}`}>
                {item.name}
              </Link>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  )
}
