import { useLang, t } from '../i18n'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { deletePaperSession, fetchPaperSessions, stopPaperSession } from '../api'
import { Select } from '../components/Select'
import { EmptyState, ErrorNotice, Loading } from '../components/ui'
import { displaySymbol, formatDateTime, formatNumber, formatSignedPct, signedClass } from '../format'
import { filterOptions, matchesSearch, updateSearchParams } from '../listFilters'
import { periodLabel } from '../marketTime'
import type { PaperSession } from '../types'

function endedAtLabel(session: PaperSession): string {
  if (session.status === 'RUNNING') {
    return t('未结束')
  }
  return formatDateTime(session.endedAt ?? session.updatedAt)
}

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

export function PaperListPage() {
  useLang()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [byReturn, setByReturn] = useState(false)
  const [sessions, setSessions] = useState<PaperSession[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const running = sessions.some((item) => item.status === 'RUNNING')
  const strategy = params.get('strategy') ?? ''
  const symbol = params.get('symbol') ?? ''
  const status = params.get('status') ?? ''
  const query = params.get('q') ?? ''
  const strategyOptions = filterOptions(t('全部策略'), sessions, (item) => [
    strategyKey(item),
    item.strategyName || t('未知策略'),
  ])
  const symbolOptions = filterOptions(t('全部标的'), sessions, (item) =>
    item.symbol ? [item.symbol, displaySymbol(item.symbol)] : null,
  )
  const visible = sessions.filter(
    (item) =>
      (!strategy || strategyKey(item) === strategy) &&
      (!symbol || item.symbol === symbol) &&
      (!status || item.status === status) &&
      matchesSearch(query, [item.id, item.strategyName, item.symbol, displaySymbol(item.symbol)]),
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
    setParams(updateSearchParams(params, key, value), { replace: true })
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

  const create = (
    <Link className="btn primary" to="/paper/new">
      {t('+ 新建仿真盘')}
    </Link>
  )

  return (
    <div className="page full">
      <div className="page-head list-toolbar">
        <h1>{t('仿真盘')}</h1>
        <div className="actions">
          <Link className="btn" to="/fees">
            {t('手续费模板')}
          </Link>
          {sessions.length > 0 ? (
            <>
              <input
                className="list-search"
                type="search"
                value={query}
                placeholder={t('搜索仿真盘')}
                aria-label={t('搜索仿真盘')}
                onChange={(event) => setFilter('q', event.target.value)}
              />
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
              <Select
                label={t('按状态筛选')}
                placeholder={t('全部状态')}
                value={status}
                options={[
                  { value: '', label: t('全部状态') },
                  { value: 'RUNNING', label: t('运行中') },
                  { value: 'STOPPED', label: t('已结束') },
                ]}
                onChange={(value) => setFilter('status', value)}
              />
              <div className="segmented" role="group" aria-label={t('排序')}>
                <button type="button" className={byReturn ? '' : 'active'} onClick={() => setByReturn(false)}>
                  {t('最新')}
                </button>
                <button type="button" className={byReturn ? 'active' : ''} onClick={() => setByReturn(true)}>
                  {t('收益最高')}
                </button>
              </div>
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
          <table className="report-table paper-table">
            <thead>
              <tr>
                <th>{t('ID')}</th>
                <th>{t('策略')}</th>
                <th>{t('标的')}</th>
                <th>{t('周期')}</th>
                <th>{t('状态')}</th>
                <th className="right">{t('账户权益')}</th>
                <th className="right">{t('收益率')}</th>
                <th>{t('开始时间')}</th>
                <th>{t('结束时间')}</th>
                <th>{t('操作')}</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((session) => {
                const equity = equityOf(session)
                return (
                  <tr
                    key={session.id}
                    onClick={(event) => {
                      if (session.id && !(event.target as Element).closest('a, button')) {
                        navigate(`/paper/${session.id}`)
                      }
                    }}
                  >
                    <td className="run-id muted" data-label={t('ID')}>{session.id || '-'}</td>
                    <td className="strong wrap">
                      {session.id ? (
                        <Link className="plain-link" to={`/paper/${session.id}`}>
                          {session.strategyName || t('未知策略')}
                        </Link>
                      ) : (
                        session.strategyName || t('未知策略')
                      )}
                    </td>
                    <td>{session.symbol ? displaySymbol(session.symbol) : t('未知标的')}</td>
                    <td>{periodLabel(session.period || '1d')}</td>
                    <td>{session.status === 'RUNNING' ? t('运行中') : t('已停止')}</td>
                    <td className="right">{formatNumber(equity)}</td>
                    <td className={`right ${signedClass(session.returnPct)}`}>{formatSignedPct(session.returnPct)}</td>
                    <td className="muted">{formatDateTime(session.startedAt)}</td>
                    <td className="muted">{endedAtLabel(session)}</td>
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
