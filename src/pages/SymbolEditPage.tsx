import { useLang, t } from '../i18n'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { createSymbol, fetchSymbols, updateSymbol } from '../api'
import { Select } from '../components/Select'
import { EmptyState, ErrorNotice, Loading } from '../components/ui'
import { SYMBOL_PERIOD_OPTIONS, periodLabel } from '../marketTime'
import { isListedStock, normalizeStockSymbol, stockQuoteForSymbol } from '../symbolFormat'
import { useCrumbs } from '../sideMenu'
import type { SymbolInfo, SymbolWrite } from '../types'

const DEFAULT_PERIODS = ['1m', '15m', '30m', '1h', '4h', '1d'] as const

type Draft = {
  symbol: string
  displayName: string
  base: string
  quote: string
  source: string
  periods: string[]
  enabled: boolean
}

const EMPTY: Draft = {
  symbol: '',
  displayName: '',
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

export function SymbolEditPage() {
  useLang()
  const { symbol: symbolParam } = useParams()
  const symbolId = symbolParam ? decodeURIComponent(symbolParam) : undefined
  const [item, setItem] = useState<SymbolInfo | null>(null)
  const [loading, setLoading] = useState(Boolean(symbolId))
  const [loadError, setLoadError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useCrumbs(symbolId ? [{ label: t('编辑') }] : [{ label: t('新建') }], [symbolId])

  useEffect(() => {
    if (!symbolId) {
      setItem(null)
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    fetchSymbols({ all: true })
      .then((rows) => {
        if (cancelled) {
          return
        }
        const found = rows.find((row) => row.symbol === symbolId) ?? null
        setItem(found)
        setLoadError(found ? null : t('这个标的不存在'))
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : t('无法加载标的列表'))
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
  }, [symbolId, attempt])

  return (
    <div className="page full">
      {loading ? <Loading /> : null}
      {loadError ? (
        <ErrorNotice
          message={loadError}
          onRetry={() => {
            setAttempt((value) => value + 1)
          }}
        />
      ) : null}
      {!symbolId && !loading ? <EditForm item={null} /> : null}
      {symbolId && item ? <EditForm key={symbolId} item={item} /> : null}
      {symbolId && !loading && !item && !loadError ? <EmptyState>{t('这个标的不存在')}</EmptyState> : null}
    </div>
  )
}

function EditForm({ item }: { item: SymbolInfo | null }) {
  const navigate = useNavigate()
  const [draft, setDraft] = useState<Draft>(() =>
    item
      ? {
          symbol: item.symbol,
          displayName: item.displayName ?? '',
          base: item.base,
          quote: item.quote,
          source: item.source,
          periods: sortPeriods(item.periods),
          enabled: item.enabled,
        }
      : EMPTY,
  )
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const stock = isListedStock(draft.source)

  function patchSymbolFields(symbol: string, source: string) {
    if (!isListedStock(source)) {
      return { symbol }
    }
    const normalized = normalizeStockSymbol(symbol, source)
    return {
      symbol: normalized,
      base: normalized,
      quote: stockQuoteForSymbol(normalized),
    }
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
      const normalized = stock
        ? patchSymbolFields(draft.symbol, draft.source)
        : {
            symbol: draft.symbol.trim().toUpperCase(),
            base: draft.base.trim().toUpperCase(),
            quote: draft.quote.trim().toUpperCase(),
          }
      const body: SymbolWrite = {
        symbol: normalized.symbol,
        base: normalized.base ?? draft.base.trim().toUpperCase(),
        quote: normalized.quote ?? draft.quote.trim().toUpperCase(),
        source: draft.source,
        periods,
        enabled: draft.enabled,
        displayName: draft.displayName.trim(),
      }
      if (item) {
        await updateSymbol(item.symbol, {
          base: body.base,
          quote: body.quote,
          source: body.source,
          periods: body.periods,
          enabled: body.enabled,
          displayName: body.displayName,
        })
      } else {
        await createSymbol(body)
      }
      navigate('/symbols', { replace: true })
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : t('保存标的失败')
      setFormError(symbolError(message))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <div className="page-head">
        <h1>{item ? t('编辑标的') : t('新建标的')}</h1>
        <Link className="btn" to="/symbols">
          {t('返回列表')}
        </Link>
      </div>
      <form onSubmit={onSubmit}>
        <div className="backtest-form">
          <div className="field">
            <span>{t('标的代码')}</span>
            <input
              aria-label={t('标的代码')}
              value={draft.symbol}
              disabled={Boolean(item)}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  ...patchSymbolFields(event.target.value, current.source),
                }))
              }
              placeholder={stock ? 'TSLA / 700.HK' : 'BTCUSDT'}
            />
          </div>
          <div className="field">
            <span>{t('标的名称')}</span>
            <input
              aria-label={t('标的名称')}
              value={draft.displayName}
              onChange={(event) => setDraft((current) => ({ ...current, displayName: event.target.value }))}
              placeholder={t('例如：苹果')}
            />
          </div>
          <div className="field">
            <span>{t('Base')}</span>
            <input
              aria-label={t('Base')}
              value={draft.base}
              disabled={stock}
              onChange={(event) => setDraft((current) => ({ ...current, base: event.target.value }))}
            />
          </div>
          <div className="field">
            <span>{t('Quote')}</span>
            <input
              aria-label={t('Quote')}
              value={draft.quote}
              disabled={stock}
              onChange={(event) => setDraft((current) => ({ ...current, quote: event.target.value }))}
            />
          </div>
          <div className="field">
            <span>{t('数据源')}</span>
            <Select
              label={t('数据源')}
              value={draft.source}
              onChange={(value) =>
                setDraft((current) => {
                  if (isListedStock(value)) {
                    const fields = patchSymbolFields(current.symbol, value)
                    return { ...current, source: value, ...fields }
                  }
                  return { ...current, source: value }
                })
              }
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
          <Link className="btn" to="/symbols">
            {t('取消')}
          </Link>
        </div>
        <p className="form-hint">{t('修改后会刷新服务端标的目录；行情 WebSocket 订阅也会按需要重载。')}</p>
        <p className="form-hint">{t('停用后不会出现在行情与回测等处的标的列表中。')}</p>
        {formError ? <ErrorNotice message={formError} /> : null}
      </form>
    </>
  )
}