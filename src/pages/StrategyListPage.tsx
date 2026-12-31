import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchStrategies } from '../api'
import { EmptyState, ErrorNotice, Loading } from '../components/ui'
import { formatDateTime } from '../format'
import { riskSummary, ruleSummary, strategySummary } from '../strategyDraft'
import type { SavedStrategy } from '../types'
import { confirmDeleteStrategy } from '../useStrategy'

export function StrategyListPage() {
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
          setLoadError(err instanceof Error ? err.message : '无法加载策略')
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
      setError(err instanceof Error ? err.message : '删除策略失败')
    } finally {
      setDeleting(null)
    }
  }

  const create = (
    <Link className="btn primary" to="/strategies/new">
      + 新建策略
    </Link>
  )

  return (
    <div className="page">
      <div className="page-head">
        <h1>策略</h1>
        {strategies.length > 0 ? create : null}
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
      {!loading && !loadError && strategies.length === 0 ? <EmptyState action={create}>还没有策略</EmptyState> : null}

      <div className="item-list">
        {strategies.map((item) => (
          <article className="item" key={item.id}>
            <div className="item-body">
              <div className="item-head">
                <Link className="item-title" to={`/strategies/${item.id}`}>
                  {item.name}
                </Link>
                <span className="item-meta">
                  {strategySummary(item)} · 更新于 {formatDateTime(item.updatedAt)}
                </span>
              </div>
              <dl className="rules">
                <div>
                  <dt><i className="dot buy" />买入</dt>
                  <dd>{ruleSummary(item.entry, item.indicators)}</dd>
                </div>
                <div>
                  <dt><i className="dot sell" />卖出</dt>
                  <dd>{ruleSummary(item.exit, item.indicators)}</dd>
                </div>
                <div>
                  <dt><i className="dot" />风控</dt>
                  <dd>{riskSummary(item)}</dd>
                </div>
              </dl>
            </div>
            <div className="actions">
              <Link className="btn" to={`/strategies/${item.id}`}>
                查看
              </Link>
              <Link className="btn" to={`/strategies/${item.id}/edit`}>
                编辑
              </Link>
              <button type="button" className="btn danger" disabled={deleting === item.id} onClick={() => remove(item)}>
                删除
              </button>
            </div>
          </article>
        ))}
      </div>
    </div>
  )
}
