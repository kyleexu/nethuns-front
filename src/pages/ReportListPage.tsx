import { useLang, t } from '../i18n'
import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Select } from '../components/Select'
import { EmptyState, ErrorNotice, Loading } from '../components/ui'
import { displaySymbol, formatRange, formatSignedPct, signedClass } from '../format'
import { filterOptions, matchesSearch, updateSearchParams } from '../listFilters'
import { periodLabel } from '../marketTime'
import { useReports, type ReportItem } from '../useReports'

export function ReportListPage() {
  useLang()
  const { reports, error, loading, retry, remove } = useReports()
  const navigate = useNavigate()
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [params, setParams] = useSearchParams()
  const [byReturn, setByReturn] = useState(false)
  const strategy = params.get('strategy') ?? ''
  const symbol = params.get('symbol') ?? ''
  const period = params.get('period') ?? ''
  const query = params.get('q') ?? ''

  const strategyOptions = filterOptions(t('全部策略'), reports, (item) => [item.strategyKey, item.strategy || t('未知策略')])
  const symbolOptions = filterOptions(t('全部标的'), reports, (item) =>
    item.symbol ? [item.symbol, displaySymbol(item.symbol)] : null,
  )
  const periodOptions = filterOptions(t('全部周期'), reports, (item) =>
    item.period ? [item.period, periodLabel(item.period)] : null,
  )
  const visible = reports.filter(
    (item) =>
      (!strategy || item.strategyKey === strategy) &&
      (!symbol || item.symbol === symbol) &&
      (!period || item.period === period) &&
      matchesSearch(query, [item.id, item.strategy, item.symbol, displaySymbol(item.symbol)]),
  )
  if (byReturn) {
    visible.sort((left, right) => (right.returnPct ?? -Infinity) - (left.returnPct ?? -Infinity))
  }

  function setFilter(key: string, value: string) {
    setParams(updateSearchParams(params, key, value), { replace: true })
  }

  async function onDelete(report: ReportItem) {
    setDeleteError(null)
    try {
      await remove(report)
    } catch (err: unknown) {
      setDeleteError(err instanceof Error ? err.message : t('删除报告失败'))
    }
  }

  return (
    <div className="page full">
      <div className="page-head list-toolbar">
        <h1>{t('回测')}</h1>
        <div className="actions">
          <Link className="btn" to="/fees">
            {t('手续费管理')}
          </Link>
          <Link className="btn" to="/symbols">
            {t('标的管理')}
          </Link>
          {reports.length > 0 ? (
            <>
              <input
                className="list-search"
                type="search"
                value={query}
                placeholder={t('搜索回测')}
                aria-label={t('搜索回测')}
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
                label={t('按周期筛选')}
                placeholder={t('全部周期')}
                value={period}
                options={periodOptions}
                onChange={(value) => setFilter('period', value)}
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
          <Link className="btn primary" to="/backtests/new">
            {t('+ 新建回测')}
          </Link>
        </div>
      </div>

      {loading ? <Loading /> : null}
      {deleteError ? <ErrorNotice message={deleteError} /> : null}
      {!loading && error ? <ErrorNotice message={error} onRetry={retry} /> : null}
      {!loading && !error && reports.length === 0 ? (
        <EmptyState
          action={
            <Link className="btn primary" to="/backtests/new">
              {t('+ 新建回测')}
            </Link>
          }
        >
          {t('还没有回测')}
        </EmptyState>
      ) : null}
      {reports.length > 0 && visible.length === 0 ? (
        <EmptyState
          action={
            <button type="button" className="btn" onClick={() => setParams({}, { replace: true })}>
              {t('清除筛选')}
            </button>
          }
        >
          {t('没有符合条件的报告')}
        </EmptyState>
      ) : null}

      {visible.length > 0 ? (
        <div className="table-scroll">
          <table className="report-table backtest-table">
            <thead>
              <tr>
                <th>{t('ID')}</th>
                <th>{t('策略')}</th>
                <th>{t('标的')}</th>
                <th>{t('周期')}</th>
                <th>{t('时间范围')}</th>
                <th className="right">{t('交易')}</th>
                <th className="right" title={t('同期从开始一直持有到结束的收益率')}>{t('持有收益率')}</th>
                <th className="right">{t('回测收益率')}</th>
                <th className="right">{t('生成时间')}</th>
                <th>{t('操作')}</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((report) => (
                <tr
                  key={report.id}
                  onClick={(event) => {
                    if (!(event.target as Element).closest('a, button')) {
                      navigate(`/backtests/${report.id}`)
                    }
                  }}
                >
                  <td className="run-id muted" data-label={t('ID')}>{report.id}</td>
                  <td className="strong wrap">
                    <Link className="plain-link" to={`/backtests/${report.id}`}>
                      {report.strategy || t('未知策略')}
                    </Link>
                  </td>
                  <td>{displaySymbol(report.symbol) || t('未知标的')}</td>
                  <td>{periodLabel(report.period) || '-'}</td>
                  <td className="muted">{formatRange(report.startDate, report.endDate)}</td>
                  <td className="right" data-label={t('交易')}>{t('{0} 笔', report.tradeCount ?? 0)}</td>
                  <td className={`right ${signedClass(report.buyHoldReturnPct)}`} data-label={t('持有收益率')}>
                    {formatSignedPct(report.buyHoldReturnPct)}
                  </td>
                  <td className={`right strong ${signedClass(report.returnPct)}`} data-label={t('回测收益率')}>
                    {formatSignedPct(report.returnPct)}
                  </td>
                  <td className="right muted">{report.exportedAt || '-'}</td>
                  <td className="row-actions">
                    <Link to={`/backtests/${report.id}`}>{t('查看')}</Link>
                    <button type="button" className="link-btn danger" onClick={() => onDelete(report)}>
                      {t('删除')}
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
