import { useLang, t } from '../i18n'
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { fetchStrategies } from '../api'
import { EllipsisCell, EmptyState, ErrorNotice, Loading } from '../components/ui'
import { matchesSearch, updateSearchParams } from '../listFilters'
import { formatDateTime } from '../format'
import { ruleSummary, stopSummary, strategySummary } from '../strategyDraft'
import type { SavedStrategy } from '../types'
import { confirmDeleteStrategy } from '../useStrategy'

export function StrategyListPage() {
  useLang()
  const [params, setParams] = useSearchParams()
  const query = params.get('q') ?? ''
  const [strategies, setStrategies] = useState<SavedStrategy[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    fetchStrategies()
      .then((items) => {
        if (!cancelled) {
          setStrategies(items)
          setLoadError(null)
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : t('无法加载策略'))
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

  async function remove(strategy: SavedStrategy) {
    setError(null)
    setDeleting(strategy.id)
    try {
      if (await confirmDeleteStrategy(strategy)) {
        setStrategies((current) => current.filter((item) => item.id !== strategy.id))
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t('删除策略失败'))
    } finally {
      setDeleting(null)
    }
  }

  const visible = strategies.filter((item) =>
    matchesSearch(query, [
      item.name,
      strategySummary(item),
      ruleSummary(item.entry, item.indicators),
      ruleSummary(item.exit, item.indicators),
    ]),
  )

  function setFilter(key: string, value: string) {
    setParams(updateSearchParams(params, key, value), { replace: true })
  }

  const create = (
    <Link className="btn primary" to="/strategies/new">
      {t('+ 新建策略')}
    </Link>
  )

  return (
    <div className="page full">
      <div className="page-head list-toolbar">
        <h1>{t('策略列表')}</h1>
        <div className="actions">
          {strategies.length > 0 ? (
            <>
              {create}
              <input
                className="list-search"
                type="search"
                value={query}
                placeholder={t('搜索策略')}
                aria-label={t('搜索策略')}
                onChange={(event) => setFilter('q', event.target.value)}
              />
            </>
          ) : (
            create
          )}
        </div>
      </div>

      {loading ? <Loading /> : null}
      {!loading && loadError ? (
        <ErrorNotice
          message={loadError}
          onRetry={() => {
            setLoading(true)
            setAttempt((value) => value + 1)
          }}
        />
      ) : null}
      {error ? <ErrorNotice message={error} /> : null}
      {!loading && !loadError && strategies.length === 0 ? <EmptyState action={create}>{t('还没有策略')}</EmptyState> : null}
      {strategies.length > 0 && visible.length === 0 ? (
        <EmptyState
          action={
            <button type="button" className="btn" onClick={() => setParams({}, { replace: true })}>
              {t('清除筛选')}
            </button>
          }
        >
          {t('没有匹配的结果')}
        </EmptyState>
      ) : null}

      {visible.length > 0 ? (
        <div className="table-scroll">
          <table className="strategy-table">
            <thead>
              <tr>
                <th>{t('名称')}</th>
                <th>{t('指标')}</th>
                <th>{t('买入条件')}</th>
                <th>{t('卖出条件')}</th>
                <th>{t('风控')}</th>
                <th>{t('更新时间')}</th>
                <th>{t('操作')}</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((item) => (
                <tr key={item.id}>
                  <EllipsisCell className="strong" text={item.name}>
                    <Link className="plain-link" to={`/strategies/${item.id}`}>
                      {item.name}
                    </Link>
                  </EllipsisCell>
                  <EllipsisCell text={strategySummary(item)} />
                  <EllipsisCell label={t('买入')} text={ruleSummary(item.entry, item.indicators)} />
                  <EllipsisCell label={t('卖出')} text={ruleSummary(item.exit, item.indicators)} />
                  <td className="muted" data-label={t('风控')}>{stopSummary(item)}</td>
                  <td className="muted">{formatDateTime(item.updatedAt)}</td>
                  <td className="row-actions">
                    <Link to={`/backtests/new?strategy=${encodeURIComponent(item.id)}`}>{t('去回测')}</Link>
                    <Link to={`/paper/new?strategy=${encodeURIComponent(item.id)}`}>{t('去仿真盘')}</Link>
                    <Link to={`/strategies/${item.id}`}>{t('查看')}</Link>
                    <button
                      type="button"
                      className="link-btn danger"
                      disabled={deleting === item.id}
                      onClick={() => remove(item)}
                    >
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
