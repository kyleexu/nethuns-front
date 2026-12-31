import { useLang, t } from '../i18n'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchIndicators } from '../api'
import { EllipsisCell, EmptyState, ErrorNotice, IndicatorUsageNotice, Loading } from '../components/ui'
import { formatDateTime } from '../format'
import { indicatorKindLabel, savedIndicatorSummary } from '../indicatorDraft'
import type { IndicatorUsage } from '../api'
import type { SavedIndicator } from '../types'
import { confirmDeleteIndicator, indicatorUsageBlock } from '../useIndicator'

export function IndicatorListPage() {
  useLang()
  const [indicators, setIndicators] = useState<SavedIndicator[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [blocked, setBlocked] = useState<{ name: string; usage: IndicatorUsage } | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    fetchIndicators()
      .then((items) => {
        if (!cancelled) {
          setIndicators(items)
          setLoadError(null)
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : t('无法加载指标'))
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

  async function remove(indicator: SavedIndicator) {
    setError(null)
    setBlocked(null)
    setDeleting(indicator.id)
    try {
      const usage = await indicatorUsageBlock(indicator)
      if (usage) {
        setBlocked({ name: indicator.name, usage })
        return
      }
      if (await confirmDeleteIndicator(indicator)) {
        setIndicators((current) => current.filter((item) => item.id !== indicator.id))
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t('删除指标失败'))
    } finally {
      setDeleting(null)
    }
  }

  const create = (
    <Link className="btn primary" to="/indicators/new">
      {t('+ 新建指标')}
    </Link>
  )

  return (
    <div className="page full">
      <div className="page-head">
        <h1>{t('指标列表')}</h1>
        {indicators.length > 0 ? create : null}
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
      {blocked ? <IndicatorUsageNotice name={blocked.name} usage={blocked.usage} /> : null}
      {!loading && !loadError && indicators.length === 0 ? <EmptyState action={create}>{t('还没有指标')}</EmptyState> : null}

      {indicators.length > 0 ? (
        <div className="table-scroll">
          <table className="strategy-table">
            <thead>
              <tr>
                <th>{t('名称')}</th>
                <th>{t('类型')}</th>
                <th>{t('定义')}</th>
                <th>{t('更新时间')}</th>
                <th>{t('操作')}</th>
              </tr>
            </thead>
            <tbody>
              {indicators.map((item) => (
                <tr key={item.id}>
                  <EllipsisCell className="strong" text={item.name}>
                    <Link className="plain-link" to={`/indicators/${item.id}`}>
                      {item.name}
                    </Link>
                  </EllipsisCell>
                  <td className="muted">{indicatorKindLabel(item.kind)}</td>
                  <EllipsisCell text={savedIndicatorSummary(item)} />
                  <td className="muted">{formatDateTime(item.updatedAt)}</td>
                  <td className="row-actions">
                    <Link to={`/indicators/${item.id}`}>{t('查看')}</Link>
                    <Link to={`/indicators/${item.id}/edit`}>{t('编辑')}</Link>
                    {item.builtin ? null : (
                      <button
                        type="button"
                        className="link-btn danger"
                        disabled={deleting === item.id}
                        onClick={() => remove(item)}
                      >
                        {t('删除')}
                      </button>
                    )}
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
