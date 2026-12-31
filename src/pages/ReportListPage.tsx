import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Select, type SelectOption } from '../components/Select'
import { EmptyState, ErrorNotice, Loading } from '../components/ui'
import { displaySymbol, formatRange, formatSignedPct, signedClass } from '../format'
import { periodLabel } from '../marketTime'
import { useReports, type ReportItem } from '../useReports'

function filterOptions(all: string, reports: ReportItem[], pick: (item: ReportItem) => [string, string] | null) {
  const counts = new Map<string, { label: string; count: number }>()
  for (const item of reports) {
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

export function ReportListPage() {
  const { reports, error, loading, retry, remove } = useReports()
  const navigate = useNavigate()
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [params, setParams] = useSearchParams()
  const [byReturn, setByReturn] = useState(false)
  const strategy = params.get('strategy') ?? ''
  const symbol = params.get('symbol') ?? ''

  const strategyOptions = filterOptions('全部策略', reports, (item) => [item.strategyKey, item.strategy || '未知策略'])
  const symbolOptions = filterOptions('全部标的', reports, (item) =>
    item.symbol ? [item.symbol, displaySymbol(item.symbol)] : null,
  )
  const visible = reports.filter(
    (item) => (!strategy || item.strategyKey === strategy) && (!symbol || item.symbol === symbol),
  )
  if (byReturn) {
    visible.sort((left, right) => (right.returnPct ?? -Infinity) - (left.returnPct ?? -Infinity))
  }

  function setFilter(key: string, value: string) {
    const next = new URLSearchParams(params)
    if (value) {
      next.set(key, value)
    } else {
      next.delete(key)
    }
    setParams(next, { replace: true })
  }

  async function onDelete(report: ReportItem) {
    setDeleteError(null)
    try {
      await remove(report)
    } catch (err: unknown) {
      setDeleteError(err instanceof Error ? err.message : '删除报告失败')
    }
  }

  return (
    <div className="page wide">
      <div className="page-head">
        <h1>报告</h1>
        {reports.length > 0 ? (
          <div className="actions">
            <Select
              label="按策略筛选"
              placeholder="全部策略"
              value={strategy}
              options={strategyOptions}
              onChange={(value) => setFilter('strategy', value)}
            />
            <Select
              label="按标的筛选"
              placeholder="全部标的"
              value={symbol}
              options={symbolOptions}
              onChange={(value) => setFilter('symbol', value)}
            />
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
      {deleteError ? <ErrorNotice message={deleteError} /> : null}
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
      {reports.length > 0 && visible.length === 0 ? (
        <EmptyState
          action={
            <button type="button" className="btn" onClick={() => setParams({}, { replace: true })}>
              清除筛选
            </button>
          }
        >
          没有符合条件的报告
        </EmptyState>
      ) : null}

      {visible.length > 0 ? (
        <div className="table-scroll">
          <table className="report-table">
            <thead>
              <tr>
                <th>策略</th>
                <th>标的</th>
                <th>周期</th>
                <th>时间范围</th>
                <th className="right">交易</th>
                <th className="right" title="同期从开始一直持有到结束的收益率">持有收益率</th>
                <th className="right">回测收益率</th>
                <th className="right">生成时间</th>
                <th className="right" aria-label="操作" />
              </tr>
            </thead>
            <tbody>
              {visible.map((report) => (
                <tr
                  key={report.id}
                  onClick={(event) => {
                    if (!(event.target as Element).closest('a, button')) {
                      navigate(`/reports/${report.id}`)
                    }
                  }}
                >
                  <td className="strong wrap">
                    <Link className="plain-link" to={`/reports/${report.id}`}>
                      {report.strategy || '未知策略'}
                    </Link>
                  </td>
                  <td>{displaySymbol(report.symbol) || '未知标的'}</td>
                  <td>{periodLabel(report.period) || '-'}</td>
                  <td className="muted">{formatRange(report.startDate, report.endDate)}</td>
                  <td className="right" data-label="交易">{report.tradeCount ?? 0} 笔</td>
                  <td className={`right ${signedClass(report.buyHoldReturnPct)}`} data-label="持有收益率">
                    {formatSignedPct(report.buyHoldReturnPct)}
                  </td>
                  <td className={`right strong ${signedClass(report.returnPct)}`} data-label="回测收益率">
                    {formatSignedPct(report.returnPct)}
                  </td>
                  <td className="right muted">{report.exportedAt || '-'}</td>
                  <td className="right row-actions">
                    <Link to={`/reports/${report.id}`}>查看</Link>
                    <button type="button" className="link-btn danger" onClick={() => onDelete(report)}>
                      删除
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
