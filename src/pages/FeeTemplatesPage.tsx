import { useLang, t } from '../i18n'
import { useEffect, useState, type FormEvent } from 'react'
import { createFeeTemplate, deleteFeeTemplate, fetchFeeTemplates, updateFeeTemplate } from '../api'
import { Select } from '../components/Select'
import { EmptyState, ErrorNotice, Loading } from '../components/ui'
import { feeModeLabel, feeValueLabel, marketLabel, percentToRate, rateToPercent } from '../fee'
import { useCrumbs } from '../sideMenu'
import type { FeeTemplate } from '../types'

type Draft = { name: string; market: string; feeMode: string; feeValue: string }

const EMPTY: Draft = { name: '', market: 'US', feeMode: 'RATE', feeValue: '0.1' }

export function FeeTemplatesPage() {
  useLang()
  const [templates, setTemplates] = useState<FeeTemplate[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [editing, setEditing] = useState<string | null>(null)
  const [draft, setDraft] = useState<Draft>(EMPTY)
  const [saving, setSaving] = useState(false)

  useCrumbs(editing != null ? [{ label: editing === '' ? t('新建模板') : t('编辑') }] : [], [editing])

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

  function startCreate() {
    setEditing('')
    setDraft(EMPTY)
    setFormError(null)
  }

  function startEdit(template: FeeTemplate) {
    setEditing(template.id)
    setDraft({
      name: template.name,
      market: template.market,
      feeMode: template.feeMode,
      feeValue: template.feeMode === 'FIXED' ? String(template.feeValue) : String(rateToPercent(template.feeValue)),
    })
    setFormError(null)
  }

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
      const saved = editing ? await updateFeeTemplate(editing, body) : await createFeeTemplate(body)
      setTemplates((current) => {
        const next = current.filter((item) => item.id !== saved.id)
        return [...next, saved].sort((a, b) => `${a.market}${a.name}`.localeCompare(`${b.market}${b.name}`))
      })
      setEditing(null)
      setDraft(EMPTY)
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : t('保存手续费模板失败'))
    } finally {
      setSaving(false)
    }
  }

  async function remove(template: FeeTemplate) {
    if (!window.confirm(t('确定删除手续费模板「{0}」吗？', template.name))) {
      return
    }
    try {
      await deleteFeeTemplate(template.id)
      setTemplates((current) => current.filter((item) => item.id !== template.id))
      if (editing === template.id) {
        setEditing(null)
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t('删除手续费模板失败'))
    }
  }

  return (
    <div className="page full">
      <div className="page-head">
        <h1>{t('手续费模板')}</h1>
        <button type="button" className="btn primary" onClick={startCreate}>
          {t('+ 新建模板')}
        </button>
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

      {!loading && !error && templates.length === 0 ? <EmptyState>{t('还没有手续费模板')}</EmptyState> : null}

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
                    <button type="button" className="link-btn" onClick={() => startEdit(item)}>
                      {t('编辑')}
                    </button>
                    <button type="button" className="link-btn danger" onClick={() => remove(item)}>
                      {t('删除')}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {editing != null ? (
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
            <button type="button" className="btn" onClick={() => setEditing(null)}>
              {t('取消')}
            </button>
          </div>
          {formError ? <ErrorNotice message={formError} /> : null}
        </form>
      ) : null}
    </div>
  )
}
