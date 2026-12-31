import { useLang, t } from '../i18n'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { fetchPaperSession, fetchStrategies, fetchSymbols, startPaperSession, stopPaperSession } from '../api'
import { Select } from '../components/Select'
import { EmptyState, ErrorNotice, Loading, SymbolSelect } from '../components/ui'
import { displaySymbol, formatDateTime, formatNumber, priceDigits } from '../format'
import { readPref, writePref } from '../prefs'
import type { PaperSession, SavedStrategy, SymbolInfo } from '../types'

type FormState = { strategyId: string; symbol: string }

function errorText(err: unknown, fallback: string) {
  return err instanceof Error ? paperError(err.message) : fallback
}

function paperError(message: string) {
  if (message === 'paper session is already running') {
    return t('仿真盘已经在运行')
  }
  if (message === 'strategyId is required') {
    return t('请选择策略')
  }
  if (message === 'strategy not found') {
    return t('这条策略不存在或已被删除')
  }
  if (message.includes('No completed daily bars')) {
    return t('还没有可用的日线数据')
  }
  if (message.startsWith('unsupported period')) {
    return t('该标的没有日线数据')
  }
  return message
}

function hasSnapshot(session: PaperSession | null): session is PaperSession {
  return !!session && (session.balance != null || (session.orders?.length ?? 0) > 0 || !!session.startedAt)
}

function equity(session: PaperSession): number | null {
  if (session.balance == null) {
    return null
  }
  const quantity = session.quantity ?? 0
  const price = session.lastPrice ?? 0
  return session.balance + quantity * price
}

export function PaperPage() {
  useLang()
  const [params] = useSearchParams()
  const requestedStrategy = params.get('strategy') ?? ''
  const [strategies, setStrategies] = useState<SavedStrategy[]>([])
  const [symbols, setSymbols] = useState<SymbolInfo[]>([])
  const [session, setSession] = useState<PaperSession | null>(null)
  const [form, setForm] = useState<FormState>(() => ({
    strategyId: requestedStrategy,
    symbol: readPref<string>('paper.symbol', 'QQQUSD'),
  }))
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [starting, setStarting] = useState(false)
  const [stopping, setStopping] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const running = session?.status === 'RUNNING'
  const dailySymbols = symbols.filter((item) => item.periods.includes('1d'))

  useEffect(() => {
    let cancelled = false
    Promise.all([fetchStrategies(), fetchSymbols(), fetchPaperSession()])
      .then(([nextStrategies, nextSymbols, nextSession]) => {
        if (cancelled) {
          return
        }
        const daily = nextSymbols.filter((item) => item.periods.includes('1d'))
        setStrategies(nextStrategies)
        setSymbols(nextSymbols)
        setSession(nextSession)
        setLoadError(null)
        setForm((current) => {
          const strategyId =
            requestedStrategy && nextStrategies.some((item) => item.id === requestedStrategy)
              ? requestedStrategy
              : current.strategyId && nextStrategies.some((item) => item.id === current.strategyId)
                ? current.strategyId
                : nextSession.strategyId && nextStrategies.some((item) => item.id === nextSession.strategyId)
                  ? nextSession.strategyId
                  : (nextStrategies[0]?.id ?? '')
          const symbol =
            daily.some((item) => item.symbol === current.symbol)
              ? current.symbol
              : nextSession.symbol && daily.some((item) => item.symbol === nextSession.symbol)
                ? nextSession.symbol
                : (daily[0]?.symbol ?? current.symbol)
          return { strategyId, symbol }
        })
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setLoadError(errorText(err, t('无法加载仿真盘')))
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
  }, [attempt, requestedStrategy])

  useEffect(() => {
    if (!running) {
      return
    }
    let cancelled = false
    const timer = window.setInterval(() => {
      fetchPaperSession()
        .then((next) => {
          if (!cancelled) {
            setSession(next)
          }
        })
        .catch(() => {
          // Try again on the next tick.
        })
    }, 3000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [running])

  async function onStart(event: FormEvent) {
    event.preventDefault()
    if (!form.strategyId || running || starting) {
      return
    }
    setStarting(true)
    setError(null)
    try {
      const next = await startPaperSession({ strategyId: form.strategyId, symbol: form.symbol, pollSeconds: 60 })
      writePref('paper.symbol', form.symbol)
      setSession(next)
    } catch (err: unknown) {
      setError(errorText(err, t('启动仿真盘失败')))
    } finally {
      setStarting(false)
    }
  }

  async function onStop() {
    if (!running || stopping) {
      return
    }
    if (!window.confirm(t('确定停止当前仿真盘吗？'))) {
      return
    }
    setStopping(true)
    setError(null)
    try {
      setSession(await stopPaperSession())
    } catch (err: unknown) {
      setError(errorText(err, t('停止仿真盘失败')))
    } finally {
      setStopping(false)
    }
  }

  if (loading) {
    return (
      <div className="page narrow">
        <Loading />
      </div>
    )
  }
  if (loadError) {
    return (
      <div className="page narrow">
        <ErrorNotice
          message={loadError}
          onRetry={() => {
            setLoading(true)
            setAttempt((value) => value + 1)
          }}
        />
      </div>
    )
  }

  const digits = priceDigits(session?.lastPrice)
  const selected = strategies.find((item) => item.id === (running ? session?.strategyId : form.strategyId))
  const shownStrategyId = session?.strategyId || selected?.id
  const shownStrategyName = session?.strategyName || selected?.name
  const value = session ? equity(session) : null

  return (
    <div className="page narrow">
      <div className="page-head">
        <div>
          <h1>{t('仿真盘')}</h1>
          <div className="sub">{t('仿真盘按已收盘日线推进，规则和仓位与回测相同。')}</div>
        </div>
        {running ? (
          <button type="button" className="btn danger" disabled={stopping} onClick={onStop}>
            {stopping ? t('停止中…') : t('停止仿真盘')}
          </button>
        ) : null}
      </div>

      {strategies.length === 0 ? (
        <EmptyState
          action={
            <Link className="btn primary" to="/strategies/new">
              {t('+ 新建策略')}
            </Link>
          }
        >
          {t('先创建一条策略，再来跑仿真盘')}
        </EmptyState>
      ) : (
        <form onSubmit={onStart}>
          <div className="backtest-form">
            <div className="field strategy-field">
              <span>{t('策略')}</span>
              <Select
                label={t('策略')}
                value={form.strategyId}
                searchable
                options={strategies.map((item) => ({ value: item.id, label: item.name }))}
                onChange={(strategyId) => setForm((current) => ({ ...current, strategyId }))}
              />
            </div>
            <div className="field symbol-field">
              <span>{t('标的')}</span>
              <SymbolSelect
                symbols={dailySymbols}
                value={form.symbol}
                onChange={(symbol) => setForm((current) => ({ ...current, symbol }))}
              />
            </div>
            <button type="submit" className="btn primary" disabled={running || starting || !form.strategyId}>
              {starting ? t('启动中…') : t('启动仿真盘')}
            </button>
          </div>
        </form>
      )}

      {error ? <ErrorNotice message={error} /> : null}

      {hasSnapshot(session) ? (
        <>
          <div className="metrics">
            <div className="metric primary">
              <div className="metric-label">{t('账户权益')}</div>
              <div className="metric-value">{formatNumber(value)}</div>
              <div className="metric-note">{running ? t('运行中') : t('已停止')}</div>
            </div>
            <div className="metric">
              <div className="metric-label">{t('现金')}</div>
              <div className="metric-value">{formatNumber(session.balance)}</div>
            </div>
            <div className="metric">
              <div className="metric-label">{t('持仓数量')}</div>
              <div className="metric-value">{formatNumber(session.quantity, 4)}</div>
            </div>
            <div className="metric">
              <div className="metric-label">{t('最新价')}</div>
              <div className="metric-value">{formatNumber(session.lastPrice, digits)}</div>
            </div>
            <div className="metric">
              <div className="metric-label">{t('市值')}</div>
              <div className="metric-value">
                {formatNumber((session.quantity ?? 0) * (session.lastPrice ?? 0))}
              </div>
            </div>
          </div>

          <dl className="rules">
            <div>
              <dt>{t('策略')}</dt>
              <dd>
                {shownStrategyId && shownStrategyName ? (
                  <Link className="plain-link" to={`/strategies/${shownStrategyId}`}>
                    {shownStrategyName}
                  </Link>
                ) : (
                  shownStrategyName || t('未知策略')
                )}
              </dd>
            </div>
            <div>
              <dt>{t('标的')}</dt>
              <dd>{session.symbol ? displaySymbol(session.symbol) : t('未知标的')}</dd>
            </div>
            <div>
              <dt>{t('最近K线')}</dt>
              <dd>{formatDateTime(session.lastTimestamp)}</dd>
            </div>
            <div>
              <dt>{t('开始时间')}</dt>
              <dd>{formatDateTime(session.startedAt)}</dd>
            </div>
            <div>
              <dt>{t('更新时间')}</dt>
              <dd>{formatDateTime(session.updatedAt)}</dd>
            </div>
          </dl>

          <section className="section">
            <div className="section-head">
              <h2>{t('持仓')}</h2>
            </div>
            {session.positions.length === 0 ? (
              <EmptyState>{t('没有持仓')}</EmptyState>
            ) : (
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>{t('时间')}</th>
                      <th className="right">{t('买入成本')}</th>
                      <th className="right">{t('数量')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {session.positions.map((position) => (
                      <tr key={position.orderId}>
                        <td>{formatDateTime(position.t)}</td>
                        <td className="right">{formatNumber(position.price, digits)}</td>
                        <td className="right">{formatNumber(position.quantity, 4)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="section">
            <div className="section-head">
              <h2>{t('订单')}</h2>
            </div>
            {session.orders.length === 0 ? (
              <EmptyState>{t('没有订单')}</EmptyState>
            ) : (
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>{t('时间')}</th>
                      <th>{t('方向')}</th>
                      <th className="right">{t('价格')}</th>
                      <th className="right">{t('数量')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {session.orders.map((order) => (
                      <tr key={order.orderId}>
                        <td>{formatDateTime(order.t)}</td>
                        <td className={order.side === 'BUY' ? 'buy' : 'sell'}>
                          {order.side === 'BUY' ? t('买入') : t('卖出')}
                        </td>
                        <td className="right">{formatNumber(order.price, digits)}</td>
                        <td className="right">{formatNumber(order.quantity, 4)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : (
        <EmptyState>{t('还没有仿真盘记录')}</EmptyState>
      )}
    </div>
  )
}
