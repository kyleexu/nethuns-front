import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { fetchReport } from '../api'
import { PriceChart } from '../components/PriceChart'
import { formatDate, formatNumber, formatPct, signedClass } from '../format'
import type { BacktestReport } from '../types'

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

  const summary = report?.summary

  return (
    <div className="page">
      <div className="topbar">
        <div>
          <h1>{report?.title || 'Nethuns 回测报告'}</h1>
          <div className="sub">
            {report
              ? `${report.symbol} · ${formatDate(report.startDate)} ~ ${formatDate(report.endDate)}`
              : '加载报告详情'}
          </div>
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
            <SummaryCard label="手续费" value={formatNumber(summary.fees)} />
            <SummaryCard label="订单数" value={String(summary.orderCount ?? 0)} />
            <SummaryCard label="完整交易" value={String(summary.tradeCount ?? 0)} />
          </div>

          <section className="panel">
            <h2>K 线</h2>
            <PriceChart candles={report.candles} />
            <div className="hint">滚轮缩放，拖动平移。</div>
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
