import { useState } from 'react'
import { Link } from 'react-router-dom'
import { EmptyState, ErrorNotice, Loading } from '../components/ui'
import { displaySymbol, formatRange, formatSignedPct, signedClass } from '../format'
import { periodLabel } from '../marketTime'
import { useReports } from '../useReports'

export function ReportListPage() {
  const { reports, error, loading, retry } = useReports()
  const [filter, setFilter] = useState('')
  const [byReturn, setByReturn] = useState(false)
  const symbols = [...new Set(reports.map((item) => item.symbol).filter((item): item is string => !!item))]
  const visible = reports.filter((item) => !filter || item.symbol === filter)
  if (byReturn) {
    visible.sort((left, right) => (right.returnPct ?? -Infinity) - (left.returnPct ?? -Infinity))
  }

  return (
    <div className="page">
      <div className="page-head">
        <h1>报告</h1>
        {reports.length > 1 ? (
          <div className="actions">
            {symbols.length > 1 ? (
              <select aria-label="按标的筛选" value={filter} onChange={(event) => setFilter(event.target.value)}>
                <option value="">全部标的</option>
                {symbols.map((item) => (
                  <option key={item} value={item}>
                    {displaySymbol(item)}
                  </option>
                ))}
              </select>
            ) : null}
            <div className="segmented" role="group" aria-label="排序">
              <button type="button" className={byReturn ? '' : 'active'} onClick={() => setByReturn(false)}>
                最新
              </button>
              <button type="button" className={byReturn ? 'active' : ''} onClick={() => setByReturn(true)}>
                收益最高
              </button>
            </div>
          </div>
        ) : null}
      </div>

      {loading ? <Loading /> : null}
      {!loading && error ? <ErrorNotice message={error} onRetry={retry} /> : null}
      {!loading && !error && reports.length === 0 ? (
        <EmptyState
          action={
            <Link className="btn primary" to="/backtest">
              去回测
            </Link>
          }
        >
          还没有报告
        </EmptyState>
      ) : null}

      {visible.length > 0 ? (
        <div className="report-list">
          <div className="report-row head" aria-hidden="true">
            <span>标的 / 策略</span>
            <span>时间范围</span>
            <span className="right">交易</span>
            <span className="right">收益率</span>
            <span className="right">生成时间</span>
          </div>
          {visible.map((report) => (
            <Link className="report-row" key={report.id} to={`/reports/${report.id}`}>
              <span>
                <span className="strong">{displaySymbol(report.symbol) || '未知标的'}</span>
                <span className="sub">
                  {[report.strategy, periodLabel(report.period)].filter(Boolean).join(' · ') || '-'}
                </span>
              </span>
              <span className="muted range">{formatRange(report.startDate, report.endDate)}</span>
              <span className="right trades">{report.tradeCount ?? 0} 笔</span>
              <span className={`right strong ret ${signedClass(report.returnPct)}`}>
                {formatSignedPct(report.returnPct)}
              </span>
              <span className="right muted created">{report.exportedAt || '-'}</span>
            </Link>
          ))}
        </div>
      ) : null}
    </div>
  )
}
