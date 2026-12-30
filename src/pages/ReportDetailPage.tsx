import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { fetchReport } from '../api'
import { EquityChart } from '../components/EquityChart'
import { PriceChart } from '../components/PriceChart'
import { RsiChart } from '../components/RsiChart'
import { formatDate, formatNumber, formatPct, signedClass } from '../format'
import type { BacktestReport } from '../types'

function reportSubtitle(report: BacktestReport | null): string {
  if (!report) {
    return '加载报告详情'
  }
  const parts = [report.symbol, report.period].filter(Boolean)
  const buy = report.params?.rsiBuy
  const sell = report.params?.rsiSell
  if (buy != null && sell != null) {
    parts.push(`RSI ${formatNumber(buy, 0)}/${formatNumber(sell, 0)}`)
  } else if (report.strategy) {
    parts.push(report.strategy)
  }
  parts.push(`${formatDate(report.startDate)} ~ ${formatDate(report.endDate)}`)
  return parts.join(' · ')
}

export function ReportDetailPage() {
  const { id } = useParams()
  const [report, setReport] = useState<BacktestReport | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!id) {
      return
    }
    let cancelled = false
    setLoading(true)
    fetchReport(id)
      .then((payload) => {
        if (!cancelled) {
          setReport(payload)
          setError(null)
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : '无法加载报告')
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
  }, [id])

  const rsi = report?.indicators.find((item) => item.name === 'RSI')
  const summary = report?.summary
  const equity = report?.equity ?? []
  const buyHoldEquity = report?.buyHoldEquity ?? []

  return (
    <div className="page">
      <div className="topbar">
        <div>
          <h1>{report?.title || 'Nethuns 回测报告'}</h1>
          <div className="sub">{reportSubtitle(report)}</div>
        </div>
        <Link to="/">返回列表</Link>
      </div>

      {!id ? <div className="status">缺少报告 id</div> : null}
      {id && loading ? <div className="status">正在加载报告...</div> : null}
      {error ? <div className="status">{error}</div> : null}

      {report && summary ? (
        <>
          <div className="cards">
            <SummaryCard label="初始资金" value={formatNumber(summary.initialBalance)} />
            <SummaryCard label="期末资金" value={formatNumber(summary.finalBalance)} />
            <SummaryCard
              label="收益率"
              value={formatPct(summary.returnPct)}
              className={signedClass(summary.returnPct)}
            />
            {summary.buyHoldReturnPct != null ? (
              <SummaryCard
                label="买入持有"
                value={formatPct(summary.buyHoldReturnPct)}
                className={signedClass(summary.buyHoldReturnPct)}
              />
            ) : null}
            {summary.maxDrawdownPct != null ? (
              <SummaryCard label="最大回撤" value={formatPct(summary.maxDrawdownPct)} />
            ) : null}
            {summary.winRate != null ? (
              <SummaryCard
                label="胜率"
                value={`${formatPct(summary.winRate)} · ${summary.winCount ?? 0}/${summary.tradeCount ?? 0}`}
              />
            ) : null}
            <SummaryCard label="手续费" value={formatNumber(summary.fees)} />
            <SummaryCard label="订单数" value={String(summary.orderCount ?? 0)} />
            <SummaryCard label="完整交易" value={String(summary.tradeCount ?? 0)} />
          </div>

          {equity.length > 0 ? (
            <section className="panel">
              <h2>资金曲线</h2>
              <EquityChart equity={equity} buyHoldEquity={buyHoldEquity} />
              <div className="hint">蓝线是策略资金，灰线是同期买入持有。</div>
            </section>
          ) : null}

          <section className="panel">
            <h2>K 线与成交</h2>
            <PriceChart candles={report.candles} orders={report.orders} />
            <div className="hint">滚轮缩放，拖动平移。绿色标记买入，橙色标记卖出。</div>
          </section>

          {rsi ? (
            <section className="panel">
              <h2>RSI</h2>
              <RsiChart candles={report.candles} indicator={rsi} />
            </section>
          ) : null}

          <section className="panel">
            <h2>订单</h2>
            {report.orders.length === 0 ? (
              <div className="empty">无数据</div>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>时间</th>
                    <th>方向</th>
                    <th>价格</th>
                    <th>数量</th>
                  </tr>
                </thead>
                <tbody>
                  {report.orders.map((order) => (
                    <tr key={`${order.t}-${order.side}-${order.price}`}>
                      <td>{formatDate(order.date)}</td>
                      <td className={order.side === 'BUY' ? 'buy' : 'sell'}>{order.side}</td>
                      <td>{formatNumber(order.price)}</td>
                      <td>{formatNumber(order.quantity, 4)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          <section className="panel">
            <h2>成交记录</h2>
            {report.trades.length === 0 ? (
              <div className="empty">无数据</div>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>买入</th>
                    <th>卖出</th>
                    <th>买价</th>
                    <th>卖价</th>
                    <th>数量</th>
                    <th>盈亏</th>
                    <th>收益率</th>
                    <th>持有天数</th>
                  </tr>
                </thead>
                <tbody>
                  {report.trades.map((trade) => (
                    <tr key={`${trade.buyDate}-${trade.sellDate}-${trade.buyPrice}`}>
                      <td>{formatDate(trade.buyDate)}</td>
                      <td>{formatDate(trade.sellDate)}</td>
                      <td>{formatNumber(trade.buyPrice)}</td>
                      <td>{formatNumber(trade.sellPrice)}</td>
                      <td>{formatNumber(trade.quantity, 4)}</td>
                      <td className={signedClass(trade.profit)}>{formatNumber(trade.profit)}</td>
                      <td className={signedClass(trade.profitRate)}>{formatPct(trade.profitRate)}</td>
                      <td>{trade.holdDays ?? '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </>
      ) : null}
    </div>
  )
}

function SummaryCard({
  label,
  value,
  className,
}: {
  label: string
  value: string
  className?: string
}) {
  return (
    <div className="card">
      <div className="label">{label}</div>
      <div className={`value ${className ?? ''}`.trim()}>{value}</div>
    </div>
  )
}
