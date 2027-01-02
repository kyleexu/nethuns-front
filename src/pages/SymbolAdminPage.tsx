import { useLang, t } from '../i18n'
import { useEffect, useState, type FormEvent } from 'react'
import { createSymbol, deleteSymbol, fetchSymbols, updateSymbol } from '../api'
import { Select } from '../components/Select'
import { EmptyState, ErrorNotice, Loading } from '../components/ui'
import { useCrumbs } from '../sideMenu'
import type { SymbolInfo, SymbolWrite } from '../types'

const DEFAULT_PERIODS = ['1m', '15m', '30m', '1h', '4h', '1d'] as const

type Draft = {
  symbol: string
  base: string
  quote: string
  source: string
  periods: string
  sortOrder: string
}

const EMPTY: Draft = {
  symbol: '',
  base: '',
  quote: 'USD',
  source: 'FUTU',
  periods: DEFAULT_PERIODS.join(', '),
  sortOrder: '0',
}

function parsePeriods(raw: string) {
  const periods = raw
    .split(/[,\s]+/)
    .map((item) => item.trim())
    .filter(Boolean)
  if (periods.length === 0) {
    throw new Error(t('请填写至少一个 K 线周期'))
  }
  return periods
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

export function SymbolAdminPage() {
  useLang()
  useCrumbs([], [])
  const [items, setItems] = useState<SymbolInfo[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [editing, setEditing] = useState<string | null>(null)
  const [draft, setDraft] = useState<Draft>(EMPTY)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let cancelled = false
    fetchSymbols()
      .then((rows) => {
        if (!cancelled) {
          setItems(rows)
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
      periods: item.periods.join(', '),
      sortOrder: String(item.sortOrder ?? 0),
    })
    setFormError(null)
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!draft.symbol.trim() || !draft.base.trim() || !draft.quote.trim()) {
      setFormError(t('请填写标的代码、基础资产和报价资产'))
      return
    }
    const sortOrder = Number(draft.sortOrder)
    if (!Number.isFinite(sortOrder)) {
      setFormError(t('排序值无效'))
      return
    }
    let periods: string[]
    try {
      periods = parsePeriods(draft.periods)
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : t('周期格式无效'))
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
        sortOrder,
      }
      const saved = editing
        ? await updateSymbol(editing, {
            base: body.base,
            quote: body.quote,
            source: body.source,
            periods: body.periods,
            sortOrder: body.sortOrder,
          })
        : await createSymbol(body)
      setItems((current) => {
        const next = current.filter((item) => item.symbol !== saved.symbol)
        return [...next, saved].sort((a, b) => {
          const order = (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
          return order !== 0 ? order : a.symbol.localeCompare(b.symbol)
        })
      })
      setEditing(null)
      setDraft(EMPTY)
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : t('保存标的失败')
      setFormError(symbolError(message))
    } finally {
      setSaving(false)
    }
  }

  async function onDelete(item: SymbolInfo) {
    if (!window.confirm(t('确定删除标的「{0}」吗？', item.symbol))) {
      return
    }
    try {
      await deleteSymbol(item.symbol)
      setItems((current) => current.filter((row) => row.symbol !== item.symbol))
      if (editing === item.symbol) {
        setEditing(null)
        setDraft(EMPTY)
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? symbolError(err.message) : t('删除标的失败'))
    }
  }

  return (
    <div className="page">
      <div className="page-head split">
        <div>
          <h1>{t('标的管理')}</h1>
          <p className="page-note">{t('修改后会刷新服务端标的目录；行情 WebSocket 订阅也会按需要重载。')}</p>
        </div>
        <button className="btn" type="button" onClick={startCreate}>
          {t('新建标的')}
        </button>
      </div>

      {loading ? <Loading /> : null}
      {error ? <ErrorNotice message={error} onRetry={() => setAttempt((value) => value + 1)} /> : null}

      {editing !== null ? (
        <form className="card form-grid" onSubmit={onSubmit}>
          <h2>{editing === '' ? t('新建标的') : t('编辑标的')}</h2>
          <label className="field">
            <span>{t('标的代码')}</span>
            <input
              value={draft.symbol}
              disabled={Boolean(editing)}
              onChange={(event) => setDraft((current) => ({ ...current, symbol: event.target.value }))}
              placeholder="QQQUSD"
            />
          </label>
          <label className="field">
            <span>{t('基础资产')}</span>
            <input
              value={draft.base}
              onChange={(event) => setDraft((current) => ({ ...current, base: event.target.value }))}
            />
          </label>
          <label className="field">
            <span>{t('报价资产')}</span>
            <input
              value={draft.quote}
              onChange={(event) => setDraft((current) => ({ ...current, quote: event.target.value }))}
            />
          </label>
          <label className="field">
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
          </label>
          <label className="field span-2">
            <span>{t('K 线周期')}</span>
            <input
              value={draft.periods}
              onChange={(event) => setDraft((current) => ({ ...current, periods: event.target.value }))}
              placeholder={DEFAULT_PERIODS.join(', ')}
            />
          </label>
          <label className="field">
            <span>{t('排序值')}</span>
            <input
              value={draft.sortOrder}
              onChange={(event) => setDraft((current) => ({ ...current, sortOrder: event.target.value }))}
            />
          </label>
          {formError ? <ErrorNotice message={formError} /> : null}
          <div className="form-actions">
            <button className="btn primary" type="submit" disabled={saving}>
              {saving ? t('保存中…') : t('保存')}
            </button>
            <button
              className="btn"
              type="button"
              onClick={() => {
                setEditing(null)
                setDraft(EMPTY)
                setFormError(null)
              }}
            >
              {t('取消')}
            </button>
          </div>
        </form>
      ) : null}

      {!loading && !error && items.length === 0 ? <EmptyState>{t('还没有标的')}</EmptyState> : null}

      {!loading && items.length > 0 ? (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>{t('标的代码')}</th>
                <th>{t('基础资产')}</th>
                <th>{t('报价资产')}</th>
                <th>{t('数据源')}</th>
                <th>{t('K 线周期')}</th>
                <th className="right">{t('排序值')}</th>
                <th>{t('操作')}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.symbol}>
                  <td className="strong">{item.symbol}</td>
                  <td>{item.base}</td>
                  <td>{item.quote}</td>
                  <td>{item.source}</td>
                  <td>{item.periods.join(', ')}</td>
                  <td className="right">{item.sortOrder ?? 0}</td>
                  <td className="row-actions">
                    <button type="button" className="link-btn" onClick={() => startEdit(item)}>
                      {t('编辑')}
                    </button>
                    <button type="button" className="link-btn danger" onClick={() => void onDelete(item)}>
                      {t('删除')}
                    </button>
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