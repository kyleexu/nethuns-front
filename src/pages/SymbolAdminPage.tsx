import { useLang, t, type MessageKey } from '../i18n'
import { useEffect, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { createSymbol, fetchSymbols, updateSymbol } from '../api'
import { Select } from '../components/Select'
import { EmptyState, ErrorNotice, Loading } from '../components/ui'
import { marketOf } from '../format'
import { filterOptions, matchesSearch, updateSearchParams } from '../listFilters'
import { SYMBOL_PERIOD_OPTIONS, periodLabel } from '../marketTime'
import { useCrumbs } from '../sideMenu'
import type { SymbolInfo, SymbolWrite } from '../types'

const DEFAULT_PERIODS = ['1m', '15m', '30m', '1h', '4h', '1d'] as const

type Draft = {
  symbol: string
  base: string
  quote: string
  source: string
  periods: string[]
  enabled: boolean
}

const EMPTY: Draft = {
  symbol: '',
  base: '',
  quote: 'USD',
  source: 'FUTU',
  periods: [...DEFAULT_PERIODS],
  enabled: true,
}

function sortPeriods(periods: string[]) {
  return SYMBOL_PERIOD_OPTIONS.filter((item) => periods.includes(item))
}

function togglePeriod(
  periods: string[],
  period: (typeof SYMBOL_PERIOD_OPTIONS)[number],
): string[] | null {
  const selected = sortPeriods(periods)
  if (selected.includes(period)) {
    if (selected.length === 1) {
      return null
    }
    return selected.filter((item) => item !== period)
  }
  return sortPeriods([...selected, period])
}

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
  const [formError, setFormError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [editing, setEditing] = useState<string | null>(null)
  const [draft, setDraft] = useState<Draft>(EMPTY)
  const [saving, setSaving] = useState(false)
  const [toggling, setToggling] = useState<string | null>(null)

  useCrumbs(editing != null ? [{ label: editing === '' ? t('新建标的') : t('编辑标的') }] : [], [editing])

  useEffect(() => {
    let cancelled = false
    fetchSymbols({ all: true })
      .then((rows) => {
        if (!cancelled) {
          setItems(sortSymbols(rows))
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

  function startCreate() {
    setEditing('')
    setDraft(EMPTY)
    setFormError(null)
  }

  function startEdit(item: SymbolInfo) {
    setEditing(item.symbol)
    setDraft({
      symbol: item.symbol,
      base: item.base,
      quote: item.quote,
      source: item.source,
      periods: sortPeriods(item.periods),
      enabled: item.enabled,
    })
    setFormError(null)
  }

  function cancelEdit() {
    setEditing(null)
    setDraft(EMPTY)
    setFormError(null)
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!draft.symbol.trim() || !draft.base.trim() || !draft.quote.trim()) {
      setFormError(t('请填写标的代码、基础资产和报价资产'))
      return
    }
    const periods = sortPeriods(draft.periods)
    if (periods.length === 0) {
      setFormError(t('请填写至少一个 K 线周期'))
      return
    }
    setSaving(true)
    setFormError(null)
    try {
      const body: SymbolWrite = {
        symbol: draft.symbol.trim().toUpperCase(),
        base: draft.base.trim().toUpperCase(),
        quote: draft.quote.trim().toUpperCase(),
        source: draft.source,
        periods,
        enabled: draft.enabled,
      }
      const saved = editing
        ? await updateSymbol(editing, {
            base: body.base,
            quote: body.quote,
            source: body.source,
            periods: body.periods,
            enabled: body.enabled,
          })
        : await createSymbol(body)
      setItems((current) => sortSymbols([...current.filter((item) => item.symbol !== saved.symbol), saved]))
      cancelEdit()
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : t('保存标的失败')
      setFormError(symbolError(message))
    } finally {
      setSaving(false)
    }
  }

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
      matchesSearch(query, [item.symbol, item.base, item.quote]),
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
      })
      setItems((current) => sortSymbols(current.map((row) => (row.symbol === saved.symbol ? saved : row))))
    } catch (err: unknown) {
      setError(err instanceof Error ? symbolError(err.message) : t('保存标的失败'))
    } finally {
      setToggling(null)
    }
  }

  return (
    <div className="page full">
      <div className="page-head">
        <h1>{t('标的')}</h1>
        {editing == null ? (
          <div className="actions">
            {items.length > 0 ? (
              <>
                <button type="button" className="btn primary" onClick={startCreate}>
                  {t('+ 新建标的')}
                </button>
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
              </>
            ) : (
              <button type="button" className="btn primary" onClick={startCreate}>
                {t('+ 新建标的')}
              </button>
            )}
          </div>
        ) : null}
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

      {!loading && !error && items.length === 0 && editing == null ? <EmptyState>{t('还没有标的')}</EmptyState> : null}

      {items.length > 0 && visible.length === 0 && editing == null ? (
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

      {!loading && visible.length > 0 && editing == null ? (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>{t('标的代码')}</th>
                <th>{t('基础资产')}</th>
                <th>{t('报价资产')}</th>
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
                    <button type="button" className="link-btn" onClick={() => startEdit(item)}>
                      {t('编辑')}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {editing != null ? (
        <form onSubmit={onSubmit}>
          <div className="backtest-form">
            <div className="field">
              <span>{t('标的代码')}</span>
              <input
                aria-label={t('标的代码')}
                value={draft.symbol}
                disabled={Boolean(editing)}
                onChange={(event) => setDraft((current) => ({ ...current, symbol: event.target.value }))}
                placeholder="QQQUSD"
              />
            </div>
            <div className="field">
              <span>{t('基础资产')}</span>
              <input
                aria-label={t('基础资产')}
                value={draft.base}
                onChange={(event) => setDraft((current) => ({ ...current, base: event.target.value }))}
              />
            </div>
            <div className="field">
              <span>{t('报价资产')}</span>
              <input
                aria-label={t('报价资产')}
                value={draft.quote}
                onChange={(event) => setDraft((current) => ({ ...current, quote: event.target.value }))}
              />
            </div>
            <div className="field">
              <span>{t('数据源')}</span>
              <Select
                label={t('数据源')}
                value={draft.source}
                onChange={(value) => setDraft((current) => ({ ...current, source: value }))}
                options={[
                  { value: 'FUTU', label: 'FUTU' },
                  { value: 'BINANCE', label: 'BINANCE' },
                ]}
              />
            </div>
            <div className="field symbol-form-enable">
              <span>{t('启用')}</span>
              <button
                type="button"
                className="switch-btn"
                role="switch"
                aria-checked={draft.enabled}
                aria-label={draft.enabled ? t('已启用') : t('已停用')}
                disabled={saving}
                onClick={() => setDraft((current) => ({ ...current, enabled: !current.enabled }))}
              >
                <span className="switch-track" aria-hidden>
                  <span className="switch-thumb" />
                </span>
              </button>
            </div>
            <div className="form-break" />
            <div className="field symbol-period-field">
              <span>{t('K 线周期')}</span>
              <div className="period-checks" role="group" aria-label={t('K 线周期')}>
                {SYMBOL_PERIOD_OPTIONS.map((period) => {
                  const active = draft.periods.includes(period)
                  return (
                    <label key={period} className="period-check">
                      <input
                        type="checkbox"
                        checked={active}
                        onChange={() => {
                          setFormError(null)
                          const next = togglePeriod(draft.periods, period)
                          if (next == null) {
                            setFormError(t('请填写至少一个 K 线周期'))
                            return
                          }
                          setDraft((current) => ({ ...current, periods: next }))
                        }}
                      />
                      <span>{periodLabel(period)}</span>
                    </label>
                  )
                })}
              </div>
            </div>
            <button type="submit" className="btn primary" disabled={saving}>
              {saving ? t('保存中…') : t('保存')}
            </button>
            <button type="button" className="btn" onClick={cancelEdit}>
              {t('取消')}
            </button>
          </div>
          <p className="form-hint">{t('修改后会刷新服务端标的目录；行情 WebSocket 订阅也会按需要重载。')}</p>
          <p className="form-hint">{t('停用后不会出现在行情与回测等处的标的列表中。')}</p>
          {formError ? <ErrorNotice message={formError} /> : null}
        </form>
      ) : null}
    </div>
  )
}