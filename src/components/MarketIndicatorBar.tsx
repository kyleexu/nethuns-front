import { t, useLang } from '../i18n'
import { useEffect, useRef, useState } from 'react'
import { MARKET_INDICATORS, type MarketIndicatorId } from '../marketIndicators'

export function MarketIndicatorBar({
  selected,
  onChange,
}: {
  selected: MarketIndicatorId[]
  onChange: (next: MarketIndicatorId[]) => void
}) {
  useLang()
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement | null>(null)
  const labels = MARKET_INDICATORS.filter((item) => selected.includes(item.id)).map((item) => item.label)

  useEffect(() => {
    if (!open) {
      return
    }
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
      }
    }
    window.addEventListener('pointerdown', onPointer)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', onPointer)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  function toggle(id: MarketIndicatorId) {
    onChange(selected.includes(id) ? selected.filter((item) => item !== id) : [...selected, id])
  }

  return (
    <div className="market-indicator-bar" ref={rootRef}>
      <button
        type="button"
        className={`indicator-icon${open || selected.length > 0 ? ' active' : ''}`}
        aria-label={t('选择指标')}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
          <path d="M2 12.5 6 7l3 3 5-7" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {labels.length > 0 ? <span className="market-indicator-labels">{labels.join(' · ')}</span> : null}
      {open ? (
        <div className="indicator-menu" role="menu" aria-label={t('选择指标')}>
          {MARKET_INDICATORS.map((item) => {
            const checked = selected.includes(item.id)
            return (
              <button
                key={item.id}
                type="button"
                role="menuitemcheckbox"
                aria-checked={checked}
                className={checked ? 'active' : ''}
                onClick={() => toggle(item.id)}
              >
                <span className="indicator-check" aria-hidden="true" />
                {item.label}
              </button>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}
