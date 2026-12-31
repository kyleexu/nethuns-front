import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchReports } from '../api'
import { displaySymbol, formatDate, formatPct, signedClass } from '../format'
import { useSideMenu } from '../sideMenu'
import type { ReportSummary } from '../types'

export function ReportListPage() {
  const [reports, setReports] = useState<ReportSummary[]>([])
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    fetchReports()
      .then((items) => {
        if (!cancelled) {
          setReports(items)
          setError(null)
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : '无法加载报告列表')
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
  }, [])

  useSideMenu(
    {
      title: '报告列表',
      empty: '还没有报告',
      items: reports.map((report) => ({
        key: report.id,
        label: `${displaySymbol(report.symbol) || '未知标的'} ${formatPct(report.returnPct)}`,
        hint: report.exportedAt || `${formatDate(report.startDate)} ~ ${formatDate(report.endDate)}`,
        to: `/reports/${report.id}`,
      })),
    },
    [reports],
  )

  return (
    <div className="page">
      <div className="topbar">
        <div>
          <h1>报告</h1>
          <div className="sub">读取后端已导出的回测报告，按导出时间倒序排列。</div>
        </div>
      </div>

      {loading ? <div className="status">正在加载报告...</div> : null}
      {error ? (
        <div className="status">
          无法连接 nethuns 后端。请先在 nethuns 目录启动 Spring Boot（端口 8080），再刷新本页。
          <div className="hint">{error}</div>
        </div>
      ) : null}
      {!loading && !error && reports.length === 0 ? (
        <div className="status">还没有导出报告。先运行回测，结果会写到 alpha/export。</div>
      ) : null}

      <div className="report-list">
        {reports.map((report) => (
          <Link className="report-row" key={report.id} to={`/reports/${report.id}`}>
            <div>
              <div className="symbol">{displaySymbol(report.symbol) || '未知标的'}</div>
              <div className="muted">{report.exportedAt || '-'}</div>
            </div>
            <div>
              {formatDate(report.startDate)} ~ {formatDate(report.endDate)}
            </div>
            <div className={signedClass(report.returnPct)}>{formatPct(report.returnPct)}</div>
            <div className="muted">{report.tradeCount ?? 0} 笔完整交易</div>
            <div>查看</div>
          </Link>
        ))}
      </div>
    </div>
  )
}
