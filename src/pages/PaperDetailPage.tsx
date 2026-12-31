import { useLang, t } from '../i18n'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { deletePaperSession, fetchPaperChart, fetchPaperSession, fetchStrategy, openMarketStream, stopPaperSession } from '../api'
import { LinkedReportCharts } from '../components/LinkedReportCharts'
import { EmptyState, ErrorNotice, Loading } from '../components/ui'
import { feeModeLabel, feeValueLabel } from '../fee'
import { displaySymbol, formatDate, formatDateTime, formatNumber, formatSigned, formatSignedPct, priceDigits, signedClass } from '../format'
import { periodLabel } from '../marketTime'
import { useCrumbs } from '../sideMenu'
import { riskSummary, ruleSummary, strategySummary } from '../strategyDraft'
import type { Candle, PaperChart, PaperSession, SavedStrategy } from '../types'

function mergeLiveCandle(candles: Candle[], live: Candle): Candle[] {
  if (candles.length === 0) {
    return candles
  }
  const last = candles[candles.length - 1]
  if (live.t === last.t) {
    return [...candles.slice(0, -1), live]
  }
  if (live.t > last.t) {
    return [...candles, live]
  }
  return candles
}

function endedAtLabel(session: PaperSession): string {
  if (session.status === 'RUNNING') {
    return t('未结束')
  }
  return formatDateTime(session.endedAt ?? session.updatedAt)
}

function equity(session: PaperSession): number | null {
  if (session.equity != null) {
    return session.equity
  }
  if (session.balance == null) {
    return null
  }
  return session.balance + (session.quantity ?? 0) * (session.lastPrice ?? 0)
}

export function PaperDetailPage() {
  useLang()
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const [session, setSession] = useState<PaperSession | null>(null)
  const [strategy, setStrategy] = useState<SavedStrategy | null>(null)
  const [strategyMissing, setStrategyMissing] = useState(false)
  const [chart, setChart] = useState<PaperChart | null>(null)
  const [chartError, setChartError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [stopping, setStopping] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const running = session?.status === 'RUNNING'
  const crumb = session
    ? [session.strategyName, session.symbol ? displaySymbol(session.symbol) : ''].filter(Boolean).join(' · ')
    : t('仿真盘详情')
  useCrumbs([{ label: crumb }], [crumb])

  useEffect(() => {
    let cancelled = false
    fetchPaperSession(id)
      .then((next) => {
        if (!cancelled) {
          setSession(next)
          setError(null)
        }
        if (!next.strategyId) {
          if (!cancelled) {
            setStrategy(null)
            setStrategyMissing(false)
          }
          return
        }
        return fetchStrategy(next.strategyId)
          .then((saved) => {
            if (!cancelled) {
              setStrategy(saved)
              setStrategyMissing(false)
            }
          })
          .catch(() => {
            if (!cancelled) {
              setStrategy(null)
              setStrategyMissing(true)
            }
          })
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
  }, [attempt, id])

  useEffect(() => {
    if (!running) {
      return
    }
    const timer = window.setInterval(() => {
      fetchPaperSession(id)
        .then((next) => setSession(next))
        .catch(() => {
          // Try again on the next tick.
        })
    }, 3000)
    return () => window.clearInterval(timer)
  }, [id, running])

  const chartSymbol = session?.symbol
  const chartPeriod = session?.period || '1d'

  useEffect(() => {
    if (!chartSymbol) {
      return
    }
    let cancelled = false
    let refreshTimer = 0
    const loadChart = () => {
      fetchPaperChart(id)
        .then((next) => {
          if (!cancelled) {
            setChart(next)
            setChartError(null)
          }
        })
        .catch((err: unknown) => {
          if (!cancelled) {
            setChartError(err instanceof Error ? err.message : t('无法加载仿真盘'))
          }
        })
    }
    loadChart()
    if (!running) {
      return () => {
        cancelled = true
      }
    }
    const closeStream = openMarketStream(chartSymbol, chartPeriod, {
      onQuote: () => {},
      onKline: (candle) => {
        setChart((current) => (current ? { ...current, candles: mergeLiveCandle(current.candles, candle) } : current))
        window.clearTimeout(refreshTimer)
        refreshTimer = window.setTimeout(loadChart, 800)
      },
    })
    const timer = window.setInterval(loadChart, 3000)
    return () => {
      cancelled = true
      closeStream()
      window.clearInterval(timer)
      window.clearTimeout(refreshTimer)
    }
  }, [chartPeriod, chartSymbol, id, running])

  async function onStop() {
    if (!running || stopping) {
      return
    }
    if (!window.confirm(t('确定停止当前仿真盘吗？'))) {
      return
    }
    setStopping(true)
    setActionError(null)
    try {
      setSession(await stopPaperSession(id))
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : t('停止仿真盘失败'))
    } finally {
      setStopping(false)
    }
  }

  async function onDelete() {
    if (!session || running) {
      return
    }
    const name = [session.strategyName, session.symbol ? displaySymbol(session.symbol) : ''].filter(Boolean).join(' · ')
    if (!window.confirm(t('确定删除仿真盘「{0}」吗？', name || id))) {
      return
    }
    setActionError(null)
    try {
      await deletePaperSession(id)
      navigate('/paper', { replace: true })
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : t('删除仿真盘失败'))
    }
  }

  if (loading) {
    return (
      <div className="page full">
        <Loading />
      </div>
    )
  }
  if (error || !session) {
    return (
      <div className="page full">
        <ErrorNotice
          message={error ?? t('无法加载仿真盘')}
          onRetry={() => {
            setLoading(true)
            setAttempt((value) => value + 1)
          }}
        />
      </div>
    )
  }

  const digits = priceDigits(session.lastPrice)
  const value = equity(session)

  return (
    <div className="page full">
      <div className="page-head">
        <div>
          <h1>{session.strategyName || t('仿真盘详情')}</h1>
          <div className="sub">
            {session.symbol ? displaySymbol(session.symbol) : t('未知标的')} · {periodLabel(session.period || '1d')} ·{' '}
            {running ? t('运行中') : t('已停止')}
          </div>
        </div>
        <div className="actions">
          {running ? (
            <button type="button" className="btn danger" disabled={stopping} onClick={onStop}>
              {stopping ? t('停止中…') : t('停止仿真盘')}
            </button>
          ) : (
            <button type="button" className="btn danger" onClick={onDelete}>
              {t('删除')}
            </button>
          )}
        </div>
      </div>
      {actionError ? <ErrorNotice message={actionError} /> : null}

      <div className="metrics">
        <div className="metric primary">
          <div className="metric-label">{t('账户权益')}</div>
          <div className="metric-value">{formatNumber(value)}</div>
          <div className={`metric-note ${signedClass(session.returnPct)}`}>{formatSignedPct(session.returnPct)}</div>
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
          <div className="metric-value">{formatNumber((session.quantity ?? 0) * (session.lastPrice ?? 0))}</div>
        </div>
      </div>

      <dl className="rules">
        <div>
          <dt>{t('策略')}</dt>
          <dd>
            {session.strategyId && session.strategyName ? (
              <Link className="plain-link" to={`/strategies/${session.strategyId}`}>
                {session.strategyName}
              </Link>
            ) : (
              session.strategyName || t('未知策略')
            )}
          </dd>
        </div>
        {strategy ? (
          <>
            <div>
              <dt>{t('指标')}</dt>
              <dd>{strategySummary(strategy)}</dd>
            </div>
            <div>
              <dt>
                <i className="dot buy" />
                {t('买入')}
              </dt>
              <dd>{ruleSummary(strategy.entry, strategy.indicators)}</dd>
            </div>
            <div>
              <dt>
                <i className="dot sell" />
                {t('卖出')}
              </dt>
              <dd>{ruleSummary(strategy.exit, strategy.indicators)}</dd>
            </div>
            <div>
              <dt>
                <i className="dot" />
                {t('风控')}
              </dt>
              <dd>{riskSummary(strategy)}</dd>
            </div>
          </>
        ) : strategyMissing ? (
          <div>
            <dt>{t('策略说明')}</dt>
            <dd>{t('这条策略不存在或已被删除')}</dd>
          </div>
        ) : null}
        <div>
          <dt>{t('初始金额')}</dt>
          <dd>{formatNumber(session.initialBalance, 0)}</dd>
        </div>
        <div>
          <dt>{t('手续费')}</dt>
          <dd>
            {feeModeLabel(session.feeMode ?? 'RATE')} {feeValueLabel(session.feeMode ?? 'RATE', session.feeValue)}
          </dd>
        </div>
        <div>
          <dt>{t('加仓比例')}</dt>
          <dd>{`${session.addPct ?? strategy?.addPct ?? strategy?.buyPct ?? 100}%`}</dd>
        </div>
        <div>
          <dt>{t('周期')}</dt>
          <dd>{periodLabel(session.period || '1d')}</dd>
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
          <dt>{t('结束时间')}</dt>
          <dd>{endedAtLabel(session)}</dd>
        </div>
      </dl>

      {chartError ? <ErrorNotice message={chartError} /> : null}
      {chart && chart.candles.length > 0 ? (
        <LinkedReportCharts
          candles={chart.candles}
          orders={chart.orders}
          equity={[]}
          buyHoldEquity={[]}
          indicators={chart.indicators}
          precision={digits}
          intraday={(session.period || '1d') !== '1d'}
        />
      ) : chart ? (
        <EmptyState>{t('这段时间没有 K 线数据')}</EmptyState>
      ) : (
        <Loading />
      )}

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
          <h2>{t('交易')}</h2>
        </div>
        {session.trades.length === 0 ? (
          <EmptyState>{t('没有完成的交易')}</EmptyState>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>{t('买入')}</th>
                  <th>{t('卖出')}</th>
                  <th className="right">{t('买价')}</th>
                  <th className="right">{t('卖价')}</th>
                  <th className="right">{t('数量')}</th>
                  <th className="right">{t('持有时长')}</th>
                  <th className="right">{t('盈亏')}</th>
                  <th className="right">{t('收益率')}</th>
                </tr>
              </thead>
              <tbody>
                {session.trades.map((trade, index) => (
                  <tr key={index}>
                    <td>{formatDate(trade.buyDate)}</td>
                    <td>{formatDate(trade.sellDate)}</td>
                    <td className="right">{formatNumber(trade.buyPrice, digits)}</td>
                    <td className="right">{formatNumber(trade.sellPrice, digits)}</td>
                    <td className="right">{formatNumber(trade.quantity, 4)}</td>
                    <td className="right">{trade.holdDays == null ? '-' : t('{0} 天', trade.holdDays)}</td>
                    <td className={`right ${signedClass(trade.profit)}`}>{formatSigned(trade.profit)}</td>
                    <td className={`right ${signedClass(trade.profitRate)}`}>{formatSignedPct(trade.profitRate)}</td>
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
                  <th className="right">{t('手续费')}</th>
                  <th className="right">{t('价格')}</th>
                  <th className="right">{t('数量')}</th>
                </tr>
              </thead>
              <tbody>
                {session.orders.map((order) => (
                  <tr key={order.orderId}>
                    <td>{formatDateTime(order.t)}</td>
                    <td className={order.side === 'BUY' ? 'buy' : 'sell'}>{order.side === 'BUY' ? t('买入') : t('卖出')}</td>
                    <td className="right">{formatNumber(order.fee)}</td>
                    <td className="right">{formatNumber(order.price, digits)}</td>
                    <td className="right">{formatNumber(order.quantity, 4)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
