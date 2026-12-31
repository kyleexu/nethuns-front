import { useLang, t } from '../i18n'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { createIndicator, fetchIndicators, updateIndicator } from '../api'
import { FormulaEditor } from '../components/FormulaEditor'
import { Select } from '../components/Select'
import { ErrorNotice, Loading } from '../components/ui'
import {
  formulaFromTokens,
  formulaRefs,
  renameFormulaRefs,
  tokensFromFormula,
  type FormulaToken,
} from '../formulaExpr'
import {
  draftFromIndicator,
  emptyIndicatorDraft,
  nextAlias,
  rawSourceOptions,
  toIndicatorWrite,
  validateIndicatorDraft,
  type IndicatorDraft,
} from '../indicatorDraft'
import { useCrumbs } from '../sideMenu'
import { INDICATOR_TYPES, defaultPeriod } from '../strategyDraft'
import type { SavedIndicator } from '../types'
import { useIndicator } from '../useIndicator'

export function IndicatorEditPage() {
  useLang()
  const { id } = useParams()
  const { indicator, error, loading, retry } = useIndicator(id)
  const name = indicator?.name ?? t('指标详情')
  useCrumbs(id ? [{ label: name, to: `/indicators/${id}` }, { label: t('编辑') }] : [{ label: t('新建指标') }], [id, name])

  return (
    <div className={id ? 'page narrow' : 'page full'}>
      {loading ? <Loading /> : null}
      {error ? <ErrorNotice message={error} onRetry={retry} /> : null}
      {!id || indicator ? <EditForm key={id ?? 'new'} indicator={indicator} /> : null}
    </div>
  )
}

function EditForm({ indicator }: { indicator: SavedIndicator | null }) {
  const navigate = useNavigate()
  const [draft, setDraft] = useState<IndicatorDraft>(() => (indicator ? draftFromIndicator(indicator) : emptyIndicatorDraft()))
  const [tokens, setTokens] = useState<FormulaToken[]>(() =>
    indicator?.kind === 'COMBO' ? tokensFromFormula(indicator.formula ?? '', []) : [],
  )
  const [library, setLibrary] = useState<SavedIndicator[]>([])
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let cancelled = false
    fetchIndicators()
      .then((items) => {
        if (!cancelled) {
          setLibrary(items.filter((item) => item.id !== indicator?.id))
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLibrary([])
        }
      })
    return () => {
      cancelled = true
    }
  }, [indicator?.id])

  function patch(next: Partial<IndicatorDraft>) {
    setDraft((current) => ({ ...current, ...next }))
  }

  const refs = formulaRefs(draft.inputs, library)

  function changeTokens(next: FormulaToken[]) {
    setTokens(next)
    patch({ formula: formulaFromTokens(next) })
  }

  async function save() {
    const invalid = validateIndicatorDraft(draft, indicator?.id, refs)
    if (invalid) {
      setError(invalid)
      return
    }
    setSaving(true)
    setError(null)
    try {
      const body = toIndicatorWrite(draft)
      const saved = indicator ? await updateIndicator(indicator.id, body) : await createIndicator(body)
      navigate(`/indicators/${saved.id}`, { replace: true })
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t('保存指标失败'))
      setSaving(false)
    }
  }

  return (
    <>
      <div className="page-head sticky">
        <div className="title-edit">
          <input
            className="title-input"
            aria-label={t('指标名称')}
            value={draft.name}
            maxLength={80}
            placeholder={t('给指标起个名字')}
            onChange={(event) => patch({ name: event.target.value })}
          />
        </div>
        <div className="actions">
          <Link className="btn quiet" to={indicator ? `/indicators/${indicator.id}` : '/indicators'}>
            {t('取消')}
          </Link>
          <button type="button" className="btn primary" onClick={save} disabled={saving}>
            {saving ? t('保存中…') : t('保存')}
          </button>
        </div>
      </div>

      {error ? <ErrorNotice message={error} /> : null}

      <section className="section">
        <div className="section-head">
          <h2>{t('类型')}</h2>
        </div>
        <div className="segmented" role="group" aria-label={t('类型')}>
          <button type="button" className={draft.kind === 'RAW' ? 'active' : ''} onClick={() => patch({ kind: 'RAW' })}>
            {t('原始指标')}
          </button>
          <button type="button" className={draft.kind === 'COMBO' ? 'active' : ''} onClick={() => patch({ kind: 'COMBO' })}>
            {t('组合指标')}
          </button>
        </div>
      </section>

      {draft.kind === 'RAW' ? (
        <section className="section">
          <div className="section-head">
            <h2>{t('参数')}</h2>
          </div>
          <div className="row">
            <Select
              label={t('指标类型')}
              value={draft.type}
              options={INDICATOR_TYPES.map((type) => ({ value: type.value, label: t(type.label) }))}
              onChange={(type) =>
                patch({
                  type,
                  period: String(defaultPeriod(type)),
                  source: type === 'PRICE' ? 'CLOSE' : 'close',
                })
              }
            />
            {draft.type === 'MACD' ? (
              <>
                <label className="inline-field">
                  <span>{t('快线')}</span>
                  <input className="num" value={draft.fast} onChange={(event) => patch({ fast: event.target.value })} />
                </label>
                <label className="inline-field">
                  <span>{t('慢线')}</span>
                  <input className="num" value={draft.slow} onChange={(event) => patch({ slow: event.target.value })} />
                </label>
                <label className="inline-field">
                  <span>{t('信号')}</span>
                  <input className="num" value={draft.signal} onChange={(event) => patch({ signal: event.target.value })} />
                </label>
              </>
            ) : draft.type === 'PRICE' ? (
              <Select
                label={t('价格类型')}
                value={draft.source.toUpperCase()}
                options={rawSourceOptions('PRICE')}
                onChange={(source) => patch({ source })}
              />
            ) : (
              <label className="inline-field">
                <span>{t('指标周期')}</span>
                <input className="num" value={draft.period} onChange={(event) => patch({ period: event.target.value })} />
              </label>
            )}
            {draft.type === 'BOLL' ? (
              <label className="inline-field">
                <span>{t('倍数')}</span>
                <input className="num" value={draft.multiplier} onChange={(event) => patch({ multiplier: event.target.value })} />
              </label>
            ) : null}
            {draft.type === 'SMA' || draft.type === 'EMA' ? (
              <Select
                label={t('计算来源')}
                value={draft.source || 'close'}
                options={rawSourceOptions(draft.type)}
                onChange={(source) => patch({ source })}
              />
            ) : null}
          </div>
        </section>
      ) : (
        <>
          <section className="section">
            <div className="section-head">
              <h2>{t('输入')}</h2>
            </div>
            <div className="rows">
              {draft.inputs.map((input, index) => (
                <div className="row" key={index}>
                  <label className="inline-field">
                    <span>{t('别名')}</span>
                    <input
                      value={input.alias}
                      onChange={(event) => {
                        const alias = event.target.value
                        const previous = input.alias
                        patch({
                          inputs: draft.inputs.map((item, row) => (row === index ? { ...item, alias } : item)),
                        })
                        changeTokens(renameFormulaRefs(tokens, previous.trim(), alias.trim()))
                      }}
                    />
                  </label>
                  <Select
                    label={t('输入指标')}
                    value={input.indicatorId}
                    options={[
                      { value: '', label: t('请选择') },
                      ...library.map((item) => ({ value: item.id, label: item.name })),
                    ]}
                    onChange={(indicatorId) =>
                      patch({
                        inputs: draft.inputs.map((item, row) => (row === index ? { ...item, indicatorId } : item)),
                      })
                    }
                  />
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={t('删除输入')}
                    onClick={() => patch({ inputs: draft.inputs.filter((_, row) => row !== index) })}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
            <button
              type="button"
              className="link-btn"
              onClick={() => patch({ inputs: [...draft.inputs, { alias: nextAlias(draft.inputs), indicatorId: '' }] })}
            >
              {t('+ 添加输入')}
            </button>
            {library.length === 0 ? <p className="form-hint">{t('请先保存至少一个原始指标或组合指标')}</p> : null}
          </section>
          <section className="section">
            <FormulaEditor tokens={tokens} refs={refs} onChange={changeTokens} />
            <p className="form-hint">{t('分数会把计算结果换成 0 到 100。窗口至少为 2。')}</p>
          </section>
        </>
      )}
    </>
  )
}
