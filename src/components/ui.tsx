import type { ReactNode } from 'react'
import { displaySymbol, groupSymbols } from '../format'
import type { SymbolInfo } from '../types'

export function SymbolOptions({ symbols }: { symbols: SymbolInfo[] }) {
  return (
    <>
      {groupSymbols(symbols).map((group) => (
        <optgroup key={group.market} label={group.market}>
          {group.items.map((item) => (
            <option key={item.symbol} value={item.symbol}>
              {displaySymbol(item.symbol)}
            </option>
          ))}
        </optgroup>
      ))}
    </>
  )
}

export function ErrorNotice({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="notice error" role="alert">
      <span>{message}</span>
      {onRetry ? (
        <button type="button" className="btn small" onClick={onRetry}>
          重试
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

export function Loading({ children = '加载中…' }: { children?: ReactNode }) {
  return (
    <div className="loading" role="status">
      {children}
    </div>
  )
}
