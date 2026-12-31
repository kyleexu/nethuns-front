import { useLang, t } from '../i18n'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { deletePaperSession, fetchPaperSessions, fetchStrategies, stopPaperSession } from '../api'
import { Select, type SelectOption } from '../components/Select'
import { EmptyState, ErrorNotice, Loading } from '../components/ui'
import { displaySymbol, formatDateTime, formatNumber, formatSignedPct, signedClass } from '../format'
import { periodLabel } from '../marketTime'
import { strategyDescription } from '../strategyDraft'
import type { PaperSession, SavedStrategy } from '../types'

function equityOf(session: PaperSession): number | null {
  if (session.equity != null) {
    return session.equity
  }
  if (session.balance == null) {
    return null
  }
  return session.balance + (session.quantity ?? 0) * (session.lastPrice ?? 0)
}

function strategyKey(session: PaperSession): string {
  return session.strategyId || session.strategyName || 'unknown'
}

function shortDescription(text: string): string {
  const chars = Array.from(text)
  return chars.length > 15 ? `${chars.slice(0, 15).join('')}...` : text
}

function filterOptions(all: string, sessions: PaperSession[], pick: (item: PaperSession) => [string, string] | null) {
  const counts = new Map<string, { label: string; count: number }>()
  for (const item of sessions) {
    const picked = pick(item)
    if (picked) {
      const entry = counts.get(picked[0]) ?? { label: picked[1], count: 0 }
      entry.count += 1
      counts.set(picked[0], entry)
    }
  }
  const options: SelectOption[] = [{ value: '', label: all }]
  counts.forEach((entry, value) => options.push({ value, label: entry.label, hint: String(entry.count) }))
  return options
}

export function PaperListPage() {
  useLang()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [byReturn, setByReturn] = useState(false)
  const [sessions, setSessions] = useState<PaperSession[]>([])
  const [strategies, setStrategies] = useState<SavedStrategy[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const running = sessions.some((item) => item.status === 'RUNNING')
  const strategy = params.get('strategy') ?? ''
  const symbol = params.get('symbol') ?? ''
  const strategyOptions = filterOptions(t('全部策略'), sessions, (item) => [
    strategyKey(item),
    item.strategyName || t('未知策略'),
  ])
  const symbolOptions = filterOptions(t('全部标的'), sessions, (item) =>
    item.symbol ? [item.symbol, displaySymbol(item.symbol)] : null,
  )
  const visible = sessions.filter(
    (item) => (!strategy || strategyKey(item) === strategy) && (!symbol || item.symbol === symbol),
  )
  if (byReturn) {
    visible.sort((left, right) => (right.returnPct ?? -Infinity) - (left.returnPct ?? -Infinity))
  }

  useEffect(() => {
    let cancelled = false
    fetchPaperSessions()
      .then((items) => {
        if (!cancelled) {
          setSessions(items)
          setError(null)
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : t('无法加载仿真盘'))
        }
      })
    fetchStrategies()
      .then((saved) => {
        if (!cancelled) {
          setStrategies(saved)
        }
      })
      .catch(() => {
        if (!cancelled) {
          setStrategies([])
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

  useEffect(() => {
    if (!running) {
      return
    }
    const timer = window.setInterval(() => {
      fetchPaperSessions()
        .then((items) => setSessions(items))
        .catch(() => {
          // Try again on the next tick.
        })
    }, 3000)
    return () => window.clearInterval(timer)
  }, [running])

  function setFilter(key: string, value: string) {
    const next = new URLSearchParams(params)
    if (value) {
      next.set(key, value)
    } else {
      next.delete(key)
    }
    setParams(next, { replace: true })
  }

  async function stop(session: PaperSession) {
    if (!session.id || !window.confirm(t('确定停止当前仿真盘吗？'))) {
      return
    }
    setActionError(null)
    try {
      await stopPaperSession(session.id)
      setSessions(await fetchPaperSessions())
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : t('停止仿真盘失败'))
    }
  }

  async function remove(session: PaperSession) {
    if (!session.id) {
      return
    }
    const name = [session.strategyName, displaySymbol(session.symbol)].filter(Boolean).join(' · ')
    if (!window.confirm(t('确定删除仿真盘「{0}」吗？', name || session.id))) {
      return
    }
    setActionError(null)
    try {
      await deletePaperSession(session.id)
      setSessions((current) => current.filter((item) => item.id !== session.id))
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : t('删除仿真盘失败'))
    }
  }

  const strategyById = new Map(strategies.map((item) => [item.id, item]))
  const create = (
    <Link className="btn primary" to="/paper/new">
      {t('+ 新建仿真盘')}
    </Link>
  )

  return (
    <div className="page full">
      <div className="page-head">
        <h1>{t('仿真盘')}</h1>
        <div className="actions">
          {sessions.length > 0 ? create : null}
          <Link className="btn" to="/fees">
            {t('手续费模板')}
          </Link>
          {sessions.length > 0 ? (
            <>
              <Select
                label={t('按策略筛选')}
                placeholder={t('全部策略')}
                value={strategy}
                options={strategyOptions}
                onChange={(value) => setFilter('strategy', value)}
              />
              <Select
                label={t('按标的筛选')}
                placeholder={t('全部标的')}
                value={symbol}
                options={symbolOptions}
                onChange={(value) => setFilter('symbol', value)}
              />
              <div className="segmented" role="group" aria-label={t('排序')}>
                <button type="button" className={byReturn ? '' : 'active'} onClick={() => setByReturn(false)}>
                  {t('最新')}
                </button>
                <button type="button" className={byReturn ? 'active' : ''} onClick={() => setByReturn(true)}>
                  {t('收益最高')}
                </button>
              </div>
            </>
          ) : null}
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
      {actionError ? <ErrorNotice message={actionError} /> : null}
      {!loading && !error && sessions.length === 0 ? <EmptyState action={create}>{t('还没有仿真盘')}</EmptyState> : null}
      {sessions.length > 0 && visible.length === 0 ? (
        <EmptyState
          action={
            <button type="button" className="btn" onClick={() => setParams({}, { replace: true })}>
              {t('清除筛选')}
            </button>
          }
        >
          {t('没有符合条件的仿真盘')}
        </EmptyState>
      ) : null}

      {visible.length > 0 ? (
        <div className="table-scroll">
          <table className="report-table">
            <thead>
              <tr>
                <th>{t('策略')}</th>
                <th>{t('标的')}</th>
                <th>{t('周期')}</th>
                <th>{t('状态')}</th>
                <th className="right">{t('账户权益')}</th>
                <th className="right">{t('收益率')}</th>
                <th>{t('开始时间')}</th>
                <th>{t('操作')}</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((session) => {
                const equity = equityOf(session)
                const saved = session.strategyId ? strategyById.get(session.strategyId) : undefined
                const description = saved ? strategyDescription(saved) : session.strategyId ? t('这条策略不存在或已被删除') : ''
                return (
                  <tr
                    key={session.id}
                    onClick={(event) => {
                      if (session.id && !(event.target as Element).closest('a, button')) {
                        navigate(`/paper/${session.id}`)
                      }
                    }}
                  >
                    <td className="strong wrap paper-strategy">
                      {session.id ? (
                        <Link className="plain-link" to={`/paper/${session.id}`}>
                          {session.strategyName || t('未知策略')}
                        </Link>
                      ) : (
                        session.strategyName || t('未知策略')
                      )}
                      {description ? (
                        <div className="strategy-desc" title={description}>
                          {shortDescription(description)}
                        </div>
                      ) : null}
                    </td>
                    <td>{session.symbol ? displaySymbol(session.symbol) : t('未知标的')}</td>
                    <td>{periodLabel(session.period || '1d')}</td>
                    <td>{session.status === 'RUNNING' ? t('运行中') : t('已停止')}</td>
                    <td className="right">{formatNumber(equity)}</td>
                    <td className={`right ${signedClass(session.returnPct)}`}>{formatSignedPct(session.returnPct)}</td>
                    <td className="muted">{formatDateTime(session.startedAt)}</td>
                    <td className="row-actions">
                      {session.id ? <Link to={`/paper/${session.id}`}>{t('查看')}</Link> : null}
                      {session.status === 'RUNNING' ? (
                        <button type="button" className="link-btn" onClick={() => stop(session)}>
                          {t('停止')}
                        </button>
                      ) : (
                        <button type="button" className="link-btn danger" onClick={() => remove(session)}>
                          {t('删除')}
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  )
}
