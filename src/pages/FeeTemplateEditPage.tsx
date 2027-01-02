import { useLang, t } from '../i18n'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { createFeeTemplate, fetchFeeTemplates, updateFeeTemplate } from '../api'
import { Select } from '../components/Select'
import { EmptyState, ErrorNotice, Loading } from '../components/ui'
import { percentToRate, rateToPercent } from '../fee'
import { useCrumbs } from '../sideMenu'
import type { FeeTemplate } from '../types'

type Draft = { name: string; market: string; feeMode: string; feeValue: string }

const EMPTY: Draft = { name: '', market: 'US', feeMode: 'RATE', feeValue: '0.1' }

export function FeeTemplateEditPage() {
  useLang()
  const { id } = useParams()
  const [template, setTemplate] = useState<FeeTemplate | null>(null)
  const [loading, setLoading] = useState(Boolean(id))
  const [loadError, setLoadError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useCrumbs(id ? [{ label: t('编辑') }] : [{ label: t('新建模板') }], [id])

  useEffect(() => {
    if (!id) {
      setTemplate(null)
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    fetchFeeTemplates()
      .then((items) => {
        if (cancelled) {
          return
        }
        const found = items.find((item) => item.id === id) ?? null
        setTemplate(found)
        setLoadError(found ? null : t('找不到这份模板'))
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : t('无法加载手续费模板'))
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
  }, [id, attempt])

  return (
    <div className="page full">
      {loading ? <Loading /> : null}
      {loadError ? (
        <ErrorNotice
          message={loadError}
          onRetry={() => {
            setAttempt((value) => value + 1)
          }}
        />
      ) : null}
      {!id && !loading ? <EditForm template={null} /> : null}
      {id && template ? <EditForm key={id} template={template} /> : null}
      {id && !loading && !template && !loadError ? <EmptyState>{t('找不到这份模板')}</EmptyState> : null}
    </div>
  )
}

function EditForm({ template }: { template: FeeTemplate | null }) {
  const navigate = useNavigate()
  const [draft, setDraft] = useState<Draft>(() =>
    template
      ? {
          name: template.name,
          market: template.market,
          feeMode: template.feeMode,
          feeValue: template.feeMode === 'FIXED' ? String(template.feeValue) : String(rateToPercent(template.feeValue)),
        }
      : EMPTY,
  )
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const value = Number(draft.feeValue)
    if (!draft.name.trim()) {
      setFormError(t('请填写模板名称'))
      return
    }
    if (!Number.isFinite(value) || value < 0) {
      setFormError(t('手续费数值无效'))
      return
    }
    setSaving(true)
    setFormError(null)
    const body = {
      name: draft.name.trim(),
      market: draft.market,
      feeMode: draft.feeMode,
      feeValue: draft.feeMode === 'FIXED' ? value : percentToRate(value),
    }
    try {
      if (template) {
        await updateFeeTemplate(template.id, body)
      } else {
        await createFeeTemplate(body)
      }
      navigate('/fees', { replace: true })
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : t('保存手续费模板失败'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <div className="page-head">
        <h1>{template ? t('编辑模板') : t('新建模板')}</h1>
        <Link className="btn" to="/fees">
          {t('返回列表')}
        </Link>
      </div>
      <form onSubmit={onSubmit}>
        <div className="backtest-form">
          <div className="field">
            <span>{t('名称')}</span>
            <input
              aria-label={t('名称')}
              value={draft.name}
              onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))}
            />
          </div>
          <div className="field">
            <span>{t('市场')}</span>
            <Select
              label={t('市场')}
              value={draft.market}
              options={[
                { value: 'US', label: t('美股') },
                { value: 'HK', label: t('港股') },
                { value: 'CRYPTO', label: t('加密货币') },
              ]}
              onChange={(market) => setDraft((current) => ({ ...current, market }))}
            />
          </div>
          <div className="field">
            <span>{t('计费方式')}</span>
            <Select
              label={t('计费方式')}
              value={draft.feeMode}
              options={[
                { value: 'RATE', label: t('按比例') },
                { value: 'FIXED', label: t('按笔') },
              ]}
              onChange={(feeMode) =>
                setDraft((current) => ({
                  ...current,
                  feeMode,
                  feeValue: feeMode === 'FIXED' ? '1' : '0.1',
                }))
              }
            />
          </div>
          <div className="field">
            <span>{draft.feeMode === 'FIXED' ? t('每笔金额') : t('比例 %')}</span>
            <input
              className="num"
              type="number"
              min="0"
              step="0.01"
              aria-label={draft.feeMode === 'FIXED' ? t('每笔金额') : t('比例 %')}
              value={draft.feeValue}
              onChange={(event) => setDraft((current) => ({ ...current, feeValue: event.target.value }))}
            />
          </div>
          <button type="submit" className="btn primary" disabled={saving}>
            {saving ? t('保存中…') : t('保存')}
          </button>
          <Link className="btn" to="/fees">
            {t('取消')}
          </Link>
        </div>
        {formError ? <ErrorNotice message={formError} /> : null}
      </form>
    </>
  )
}