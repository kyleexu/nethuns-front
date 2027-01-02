import { useLang, t } from '../i18n'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { deleteFeeTemplate, fetchFeeTemplates } from '../api'
import { EmptyState, ErrorNotice, Loading } from '../components/ui'
import { feeModeLabel, feeValueLabel, marketLabel } from '../fee'
import type { FeeTemplate } from '../types'

export function FeeTemplatesPage() {
  useLang()
  const [templates, setTemplates] = useState<FeeTemplate[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    fetchFeeTemplates()
      .then((items) => {
        if (!cancelled) {
          setTemplates(items)
          setError(null)
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : t('无法加载手续费模板'))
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

  async function remove(template: FeeTemplate) {
    if (!window.confirm(t('确定删除手续费模板「{0}」吗？', template.name))) {
      return
    }
    try {
      await deleteFeeTemplate(template.id)
      setTemplates((current) => current.filter((item) => item.id !== template.id))
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t('删除手续费模板失败'))
    }
  }

  const create = (
    <Link className="btn primary" to="/fees/new">
      {t('+ 新建模板')}
    </Link>
  )

  return (
    <div className="page full">
      <div className="page-head list-toolbar">
        <h1>{t('手续费模板')}</h1>
        <div className="actions">{templates.length > 0 ? create : null}</div>
      </div>

      {loading ? <Loading /> : null}
      {!loading && error ? (
        <ErrorNotice
          message={error}
          onRetry={() => {
            setLoading(true)
            setAttempt((value) => value + 1)
          }}
        />
      ) : null}

      {!loading && !error && templates.length === 0 ? <EmptyState action={create}>{t('还没有手续费模板')}</EmptyState> : null}

      {templates.length > 0 ? (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>{t('名称')}</th>
                <th>{t('市场')}</th>
                <th>{t('计费方式')}</th>
                <th className="right">{t('手续费')}</th>
                <th>{t('操作')}</th>
              </tr>
            </thead>
            <tbody>
              {templates.map((item) => (
                <tr key={item.id}>
                  <td className="strong">{item.name}</td>
                  <td>{marketLabel(item.market)}</td>
                  <td>{feeModeLabel(item.feeMode)}</td>
                  <td className="right">{feeValueLabel(item.feeMode, item.feeValue)}</td>
                  <td className="row-actions">
                    <Link className="link-btn" to={`/fees/${encodeURIComponent(item.id)}/edit`}>
                      {t('编辑')}
                    </Link>
                    <button type="button" className="link-btn danger" onClick={() => void remove(item)}>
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