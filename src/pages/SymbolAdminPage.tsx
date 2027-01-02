import { useLang, t, type MessageKey } from '../i18n'
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { fetchSymbols, updateSymbol } from '../api'
import { Select } from '../components/Select'
import { EmptyState, ErrorNotice, Loading } from '../components/ui'
import { marketOf } from '../format'
import { replaceSymbolCatalog } from '../symbolCatalog'
import { filterOptions, matchesSearch, updateSearchParams } from '../listFilters'
import { SYMBOL_PERIOD_OPTIONS, periodLabel } from '../marketTime'
import type { SymbolInfo } from '../types'

function symbolError(message: string) {
  if (message.startsWith('symbol already exists')) {
    return t('这个标的代码已经存在')
  }
  if (message.startsWith('symbol not found:')) {
    return t('这个标的不存在')
  }
  if (message.startsWith('unsupported period:')) {
    return t('有不支持的 K 线周期')
  }
  if (message.startsWith('unsupported source:')) {
    return t('数据源只支持 FUTU 或 BINANCE')
  }
  return message
}

function sortSymbols(rows: SymbolInfo[]) {
  return [...rows].sort((a, b) => a.symbol.localeCompare(b.symbol))
}

function sortPeriods(periods: string[]) {
  return SYMBOL_PERIOD_OPTIONS.filter((item) => periods.includes(item))
}

export function SymbolAdminPage() {
  useLang()
  const [params, setParams] = useSearchParams()
  const query = params.get('q') ?? ''
  const sourceFilter = params.get('source') ?? ''
  const marketFilter = params.get('market') ?? ''
  const enabledFilter = params.get('enabled') ?? ''
  const [items, setItems] = useState<SymbolInfo[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [toggling, setToggling] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    fetchSymbols({ all: true })
      .then((rows) => {
        if (!cancelled) {
          const sorted = sortSymbols(rows)
          setItems(sorted)
          replaceSymbolCatalog(sorted)
          setError(null)
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : t('无法加载标的列表'))
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false)
        }
      })
    return () => {
      cancelled = true
    }
  }, [attempt])

  const sourceOptions = filterOptions(t('全部数据源'), items, (item) => [item.source, item.source])
  const marketOptions = filterOptions(t('全部市场'), items, (item) => {
    const market = marketOf(item)
    return [market, t(market as MessageKey)]
  })
  const visible = items.filter(
    (item) =>
      (!sourceFilter || item.source === sourceFilter) &&
      (!marketFilter || marketOf(item) === marketFilter) &&
      (enabledFilter === '' ||
        (enabledFilter === '1' && item.enabled) ||
        (enabledFilter === '0' && !item.enabled)) &&
      matchesSearch(query, [item.symbol, item.displayName, item.base, item.quote]),
  )

  function setFilter(key: string, value: string) {
    setParams(updateSearchParams(params, key, value), { replace: true })
  }

  async function onToggleEnabled(item: SymbolInfo) {
    const next = !item.enabled
    setToggling(item.symbol)
    setError(null)
    try {
      const saved = await updateSymbol(item.symbol, {
        base: item.base,
        quote: item.quote,
        source: item.source,
        periods: item.periods,
        enabled: next,
        displayName: item.displayName,
      })
      setItems((current) => {
        const nextItems = sortSymbols(current.map((row) => (row.symbol === saved.symbol ? saved : row)))
        replaceSymbolCatalog(nextItems)
        return nextItems
      })
    } catch (err: unknown) {
      setError(err instanceof Error ? symbolError(err.message) : t('保存标的失败'))
    } finally {
      setToggling(null)
    }
  }

  const create = (
    <Link className="btn primary" to="/symbols/new">
      {t('+ 新建标的')}
    </Link>
  )

  return (
    <div className="page full">
      <div className="page-head list-toolbar">
        <h1>{t('标的管理')}</h1>
        <div className="actions">
          {items.length > 0 ? (
            <>
              <input
                className="list-search"
                type="search"
                value={query}
                placeholder={t('搜索代码或名称')}
                aria-label={t('搜索标的')}
                onChange={(event) => setFilter('q', event.target.value)}
              />
              <Select
                label={t('按数据源筛选')}
                placeholder={t('全部数据源')}
                value={sourceFilter}
                options={sourceOptions}
                onChange={(value) => setFilter('source', value)}
              />
              <Select
                label={t('按市场筛选')}
                placeholder={t('全部市场')}
                value={marketFilter}
                options={marketOptions}
                onChange={(value) => setFilter('market', value)}
              />
              <Select
                label={t('按启用状态筛选')}
                placeholder={t('全部状态')}
                value={enabledFilter}
                options={[
                  { value: '', label: t('全部状态') },
                  { value: '1', label: t('仅启用') },
                  { value: '0', label: t('仅停用') },
                ]}
                onChange={(value) => setFilter('enabled', value)}
              />
              {create}
            </>
          ) : (
            create
          )}
        </div>
      </div>

      {loading ? <Loading /> : null}
      {!loading && error ? (
        <ErrorNotice
          message={error}
          onRetry={() => {
            setLoading(true)
            setAttempt((value) => value + 1)
          }}
        />
      ) : null}

      {!loading && !error && items.length === 0 ? <EmptyState action={create}>{t('还没有标的')}</EmptyState> : null}

      {items.length > 0 && visible.length === 0 ? (
        <EmptyState
          action={
            <button type="button" className="btn" onClick={() => setParams({}, { replace: true })}>
              {t('清除筛选')}
            </button>
          }
        >
          {t('没有匹配的结果')}
        </EmptyState>
      ) : null}

      {visible.length > 0 ? (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>{t('标的代码')}</th>
                <th>{t('标的名称')}</th>
                <th>{t('Base')}</th>
                <th>{t('Quote')}</th>
                <th>{t('数据源')}</th>
                <th>{t('K 线周期')}</th>
                <th>{t('启用')}</th>
                <th>{t('操作')}</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((item) => (
                <tr key={item.symbol} className={item.enabled ? undefined : 'row-muted'}>
                  <td className="strong">{item.symbol}</td>
                  <td>{item.displayName || '—'}</td>
                  <td>{item.base}</td>
                  <td>{item.quote}</td>
                  <td>{item.source}</td>
                  <td>{sortPeriods(item.periods).map((p) => periodLabel(p)).join(', ')}</td>
                  <td>
                    <button
                      type="button"
                      className="switch-btn compact"
                      role="switch"
                      aria-checked={item.enabled}
                      aria-label={item.enabled ? t('已启用') : t('已停用')}
                      disabled={toggling === item.symbol}
                      onClick={() => void onToggleEnabled(item)}
                    >
                      <span className="switch-track" aria-hidden>
                        <span className="switch-thumb" />
                      </span>
                    </button>
                  </td>
                  <td className="row-actions">
                    <Link className="link-btn" to={`/symbols/${encodeURIComponent(item.symbol)}/edit`}>
                      {t('编辑')}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  )
}