import { useLang, t } from '../i18n'
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { fetchReport } from '../api'
import { LinkedReportCharts } from '../components/LinkedReportCharts'
import { EmptyState, ErrorNotice, Loading } from '../components/ui'
import {
  displaySymbol,
  formatDate,
  formatDateTime,
  formatNumber,
  formatPct,
  formatRange,
  formatSigned,
  formatSignedPct,
  priceDigits,
  signedClass,
} from '../format'
import { feeModeLabel, feeValueLabel } from '../fee'
import { periodLabel } from '../marketTime'
import { useCrumbs } from '../sideMenu'
import type { BacktestReport } from '../types'
import { useReports } from '../useReports'

type Loaded = { id: string; report?: BacktestReport; error?: string }

export function ReportDetailPage() {
  useLang()
  const { id = '' } = useParams()
  const { reports, remove } = useReports()
  const navigate = useNavigate()
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    fetchReport(id)
      .then((report) => {
        if (!cancelled) {
          setLoaded({ id, report })
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setLoaded({ id, error: err instanceof Error ? err.message : t('无法加载报告') })
        }
      })
    return () => {
      cancelled = true
    }
  }, [id, attempt])

  const current = loaded?.id === id ? loaded : null
  const listed = reports.find((item) => item.id === id)
  const crumbSymbol = current?.report?.symbol ?? listed?.symbol
  const crumbStrategy = current?.report?.strategy ?? listed?.strategy
  const crumb =
    [crumbStrategy, crumbSymbol ? displaySymbol(crumbSymbol) : '', id].filter(Boolean).join(' · ') || t('报告详情')
  useCrumbs([{ label: crumb }], [crumb])

  async function onDelete() {
    if (!current?.report) {
      return
    }
    setDeleteError(null)
    try {
      if (await remove({ ...current.report, id })) {
        navigate('/backtests', { replace: true })
      }
    } catch (err: unknown) {
      setDeleteError(err instanceof Error ? err.message : t('删除报告失败'))
    }
  }

  return (
    <div className="page full">
      {deleteError ? <ErrorNotice message={deleteError} /> : null}
      {!current ? <Loading /> : null}
      {current?.error ? (
        <ErrorNotice
          message={current.error}
          onRetry={() => {
            setLoaded(null)
            setAttempt((value) => value + 1)
          }}
        />
      ) : null}
      {current?.report ? <ReportBody key={id} id={id} report={current.report} onDelete={onDelete} /> : null}
    </div>
  )
}

function feeNote(report: BacktestReport): string | null {
  const params = report.params ?? {}
  const mode = typeof params.feeMode === 'string' ? params.feeMode : ''
  const value = typeof params.feeValue === 'number' ? params.feeValue : null
  if (!mode || value == null) {
    return null
  }
  return `${feeModeLabel(mode)} ${feeValueLabel(mode, value)}`
}

function ReportBody({ id, report, onDelete }: { id: string; report: BacktestReport; onDelete: () => void }) {
  const [tab, setTab] = useState<'trades' | 'orders'>(report.trades.length > 0 ? 'trades' : 'orders')
  const summary = report.summary
  const digits = priceDigits(report.candles[report.candles.length - 1]?.close)
  const intraday = !!report.period && report.period !== '1d'
  const symbol = displaySymbol(report.symbol)
  const meta = [report.strategy ? symbol : '', periodLabel(report.period), formatRange(report.startDate, report.endDate)]

  return (
    <>
      <div className="page-head">
        <div>
          <h1>{report.strategy || symbol || report.title || t('回测报告')}</h1>
          <div className="sub">
            <span className="run-id">{report.id || id}</span>
            {meta.filter(Boolean).length > 0 ? ` · ${meta.filter(Boolean).join(' · ')}` : ''}
          </div>
        </div>
        <button type="button" className="btn quiet danger" onClick={onDelete}>
          {t('删除')}
        </button>
      </div>

      <div className="metrics">
        <Metric
          primary
          label={t('回测收益率')}
          value={formatSignedPct(summary.returnPct)}
          tone={signedClass(summary.returnPct)}
          note={`${formatNumber(summary.initialBalance, 0)} → ${formatNumber(summary.finalBalance)}`}
        />
        {summary.buyHoldReturnPct != null ? (
          <Metric
            label={t('持有收益率')}
            value={formatSignedPct(summary.buyHoldReturnPct)}
            tone={signedClass(summary.buyHoldReturnPct)}
            note={t('超额 {0}', formatSignedPct(summary.returnPct - summary.buyHoldReturnPct))}
          />
        ) : null}
        {summary.maxDrawdownPct != null ? <Metric label={t('最大回撤')} value={formatPct(summary.maxDrawdownPct)} /> : null}
        {summary.winRate != null ? (
          <Metric
            label={t('胜率')}
            value={formatPct(summary.winRate)}
            note={t('{0} / {1} 笔盈利', summary.winCount ?? 0, summary.tradeCount ?? 0)}
          />
        ) : (
          <Metric label={t('交易次数')} value={String(summary.tradeCount ?? 0)} />
        )}
        <Metric
          label={t('手续费')}
          value={formatNumber(summary.fees)}
          note={feeNote(report) ?? t('{0} 笔订单', summary.orderCount ?? 0)}
        />
      </div>

      <LinkedReportCharts
        candles={report.candles}
        orders={report.orders}
        equity={report.equity ?? []}
        buyHoldEquity={report.buyHoldEquity ?? []}
        indicators={report.indicators ?? []}
        precision={digits}
        intraday={intraday}
      />

      <section className="section">
        <div className="section-head">
          <div className="segmented" role="group" aria-label={t('记录类型')}>
            <button type="button" className={tab === 'trades' ? 'active' : ''} onClick={() => setTab('trades')}>
              {t('交易')} {report.trades.length}
            </button>
            <button type="button" className={tab === 'orders' ? 'active' : ''} onClick={() => setTab('orders')}>
              {t('订单')} {report.orders.length}
            </button>
          </div>
        </div>
        {tab === 'trades' ? (
          report.trades.length === 0 ? (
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
                  {report.trades.map((trade, index) => (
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
          )
        ) : report.orders.length === 0 ? (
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
                {report.orders.map((order, index) => (
                  <tr key={index}>
                    <td>{intraday ? formatDateTime(order.t) : formatDate(order.date)}</td>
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
    </>
  )
}

function Metric({
  label,
  value,
  note,
  tone = '',
  primary,
}: {
  label: string
  value: string
  note?: string
  tone?: string
  primary?: boolean
}) {
  return (
    <div className={primary ? 'metric primary' : 'metric'}>
      <div className="metric-label">{label}</div>
      <div className={`metric-value ${tone}`.trim()}>{value}</div>
      {note ? <div className="metric-note">{note}</div> : null}
    </div>
  )
}
