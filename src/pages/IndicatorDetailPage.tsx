import { useLang, t } from '../i18n'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { fetchIndicators, type IndicatorUsage } from '../api'
import { ErrorNotice, IndicatorUsageNotice, Loading } from '../components/ui'
import { formatDateTime } from '../format'
import { indicatorKindLabel, savedIndicatorSummary } from '../indicatorDraft'
import { useCrumbs } from '../sideMenu'
import { confirmDeleteIndicator, indicatorUsageBlock, useIndicator } from '../useIndicator'

export function IndicatorDetailPage() {
  useLang()
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { indicator, error, loading, retry } = useIndicator(id)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [blocked, setBlocked] = useState<IndicatorUsage | null>(null)
  const [names, setNames] = useState<Record<string, string>>({})
  const crumb = indicator?.name ?? t('指标详情')
  useCrumbs([{ label: crumb }], [crumb])

  useEffect(() => {
    let cancelled = false
    fetchIndicators()
      .then((items) => {
        if (!cancelled) {
          setNames(Object.fromEntries(items.map((item) => [item.id, item.name])))
        }
      })
      .catch(() => {
        if (!cancelled) {
          setNames({})
        }
      })
    return () => {
      cancelled = true
    }
  }, [])

  async function remove() {
    if (!indicator) {
      return
    }
    setDeleteError(null)
    setBlocked(null)
    try {
      const usage = await indicatorUsageBlock(indicator)
      if (usage) {
        setBlocked(usage)
        return
      }
      if (await confirmDeleteIndicator(indicator)) {
        navigate('/indicators', { replace: true })
      }
    } catch (err: unknown) {
      setDeleteError(err instanceof Error ? err.message : t('删除指标失败'))
    }
  }

  return (
    <div className="page narrow">
      {loading ? <Loading /> : null}
      {error ? <ErrorNotice message={error} onRetry={retry} /> : null}
      {indicator ? (
        <>
          <div className="page-head">
            <div>
              <h1>{indicator.name}</h1>
              <div className="sub">
                {t('创建于 {0}', formatDateTime(indicator.createdAt))} · {t('更新于 {0}', formatDateTime(indicator.updatedAt))}
              </div>
            </div>
            <div className="actions">
              {indicator.builtin ? null : (
                <button type="button" className="btn danger" onClick={remove}>
                  {t('删除')}
                </button>
              )}
              <Link className="btn primary" to={`/indicators/${indicator.id}/edit`}>
                {t('编辑')}
              </Link>
            </div>
          </div>
          {deleteError ? <ErrorNotice message={deleteError} /> : null}
          {blocked ? <IndicatorUsageNotice name={indicator.name} usage={blocked} /> : null}

          <section className="section">
            <div className="section-head">
              <h2>{t('定义')}</h2>
            </div>
            <dl className="rules">
              <div>
                <dt>{t('类型')}</dt>
                <dd>{indicatorKindLabel(indicator.kind)}</dd>
              </div>
              <div>
                <dt>{indicator.kind === 'COMBO' ? t('公式') : t('参数')}</dt>
                <dd>{savedIndicatorSummary(indicator)}</dd>
              </div>
              {indicator.kind === 'COMBO'
                ? (indicator.inputs ?? []).map((input) => (
                    <div key={input.alias}>
                      <dt>{input.alias}</dt>
                      <dd>
                        <Link className="plain-link" to={`/indicators/${input.indicatorId}`}>
                          {names[input.indicatorId] ?? input.indicatorId}
                        </Link>
                      </dd>
                    </div>
                  ))
                : null}
            </dl>
          </section>
        </>
      ) : null}
    </div>
  )
}
