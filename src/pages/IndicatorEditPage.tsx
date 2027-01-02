import { useLang, t } from '../i18n'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { checkIndicator, createIndicator, fetchIndicators, updateIndicator } from '../api'
import { FormulaEditor } from '../components/FormulaEditor'
import { Select } from '../components/Select'
import { ErrorNotice, Loading } from '../components/ui'
import {
  bindLibraryFormula,
  formulaValid,
  libraryFormulaRefs,
  tokensFromLibraryFormula,
  type FormulaToken,
} from '../formulaExpr'
import {
  draftFromIndicator,
  emptyIndicatorDraft,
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
  const [draft, setDraft] = useState<IndicatorDraft>(() =>
    indicator ? draftFromIndicator(indicator) : emptyIndicatorDraft('COMBO'),
  )
  const [tokens, setTokens] = useState<FormulaToken[]>(() =>
    indicator?.kind === 'COMBO' ? tokensFromLibraryFormula(indicator.formula ?? '', indicator.inputs ?? []) : [],
  )
  const [library, setLibrary] = useState<SavedIndicator[]>([])
  const [error, setError] = useState<string | null>(null)
  const [checkOk, setCheckOk] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [checking, setChecking] = useState(false)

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
    setCheckOk(null)
  }

  const refs = libraryFormulaRefs(library)

  function changeTokens(next: FormulaToken[]) {
    setTokens(next)
    patch(bindLibraryFormula(next))
  }

  function boundDraft() {
    const bound = draft.kind === 'COMBO' ? bindLibraryFormula(tokens) : null
    const next = bound ? { ...draft, ...bound } : draft
    const invalid =
      next.kind === 'COMBO'
        ? !next.name.trim()
          ? t('请填写指标名称')
          : !bound?.formula
            ? t('请填写组合公式')
            : !formulaValid(tokens, refs)
              ? t('计算式不合法')
              : bound.inputs.length === 0
                ? t('请在公式里选择指标')
                : null
        : validateIndicatorDraft(next, indicator?.id, refs)
    return { next, invalid }
  }

  async function check() {
    const { next, invalid } = boundDraft()
    if (invalid) {
      setError(invalid)
      setCheckOk(null)
      return
    }
    setChecking(true)
    setError(null)
    setCheckOk(null)
    try {
      const result = await checkIndicator(toIndicatorWrite(next), indicator?.id)
      const names = result.raw.map((item) => item.name).filter(Boolean)
      setCheckOk(names.length ? t('检查通过，由这些原始指标承接：{0}', names.join('、')) : t('检查通过'))
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t('检查指标失败'))
    } finally {
      setChecking(false)
    }
  }

  async function save() {
    if (!checkOk) {
      return
    }
    const { next, invalid } = boundDraft()
    if (invalid) {
      setError(invalid)
      setCheckOk(null)
      return
    }
    setSaving(true)
    setError(null)
    try {
      const body = toIndicatorWrite(next)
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
          <button type="button" className="btn" onClick={check} disabled={checking || saving}>
            {checking ? t('检查中…') : t('检查')}
          </button>
          <button type="button" className="btn primary" onClick={save} disabled={saving || checking || !checkOk}>
            {saving ? t('保存中…') : t('保存')}
          </button>
        </div>
      </div>

      {error ? <ErrorNotice message={error} /> : null}
      {checkOk ? <p className="form-hint ok">{checkOk}</p> : null}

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
                  fast: type === 'KDJ' ? '3' : draft.fast,
                  slow: type === 'KDJ' ? '3' : draft.slow,
                  line: lineOptions(type)[0]?.value ?? '',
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
            ) : draft.type === 'OBV' ? null : draft.type === 'KDJ' ? (
              <>
                <label className="inline-field">
                  <span>{t('指标周期')}</span>
                  <input className="num" value={draft.period} onChange={(event) => patch({ period: event.target.value })} />
                </label>
                <label className="inline-field">
                  <span>{t('K 平滑')}</span>
                  <input className="num" value={draft.fast} onChange={(event) => patch({ fast: event.target.value })} />
                </label>
                <label className="inline-field">
                  <span>{t('D 平滑')}</span>
                  <input className="num" value={draft.slow} onChange={(event) => patch({ slow: event.target.value })} />
                </label>
              </>
            ) : (
              <label className="inline-field">
                <span>{t('指标周期')}</span>
                <input className="num" value={draft.period} onChange={(event) => patch({ period: event.target.value })} />
              </label>
            )}
            {lineOptions(draft.type).length ? (
              <Select
                label={t('输出线')}
                value={draft.line}
                options={lineOptions(draft.type)}
                onChange={(line) => patch({ line })}
              />
            ) : null}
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
        <section className="section">
          <FormulaEditor tokens={tokens} refs={refs} onChange={changeTokens} />
          {library.length === 0 ? <p className="form-hint">{t('请先保存至少一个原始指标或组合指标')}</p> : null}
        </section>
      )}
    </>
  )
}

function lineOptions(type: string): { value: string; label: string }[] {
  if (type === 'MACD') {
    return [
      { value: 'macd', label: 'MACD' },
      { value: 'signal', label: t('信号线') },
      { value: 'hist', label: t('柱') },
    ]
  }
  if (type === 'BOLL') {
    return [
      { value: 'middle', label: t('中轨') },
      { value: 'upper', label: t('上轨') },
      { value: 'lower', label: t('下轨') },
    ]
  }
  if (type === 'DONCHIAN') {
    return [
      { value: 'high', label: t('最高') },
      { value: 'low', label: t('最低') },
    ]
  }
  if (type === 'KDJ') {
    return [
      { value: 'k', label: 'K' },
      { value: 'd', label: 'D' },
      { value: 'j', label: 'J' },
    ]
  }
  if (type === 'ADX') {
    return [
      { value: 'adx', label: 'ADX' },
      { value: 'plus', label: t('+DI') },
      { value: 'minus', label: t('-DI') },
    ]
  }
  return []
}
