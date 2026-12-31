import { useLang, t } from '../i18n'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { createStrategy, updateStrategy } from '../api'
import { StrategyEditor } from '../components/StrategyEditor'
import { ErrorNotice, Loading } from '../components/ui'
import { useCrumbs } from '../sideMenu'
import { exprValid } from '../ruleExpr'
import { applyPreset, draftFromStrategy, draftKey, toStrategyWrite, validateDraft, type StrategyDraft } from '../strategyDraft'
import type { SavedStrategy } from '../types'
import { useStrategy } from '../useStrategy'

export function StrategyEditPage() {
  useLang()
  const { id } = useParams()
  const { strategy, error, loading, retry } = useStrategy(id)
  const name = strategy?.name ?? t('策略详情')
  useCrumbs(id ? [{ label: name, to: `/strategies/${id}` }, { label: t('编辑') }] : [{ label: t('新建策略') }], [id, name])

  return (
    <div className={id ? 'page narrow' : 'page full'}>
      {loading ? <Loading /> : null}
      {error ? <ErrorNotice message={error} onRetry={retry} /> : null}
      {!id || strategy ? <EditForm key={id ?? 'new'} strategy={strategy} /> : null}
    </div>
  )
}

function EditForm({ strategy }: { strategy: SavedStrategy | null }) {
  const navigate = useNavigate()
  const [draft, setDraft] = useState<StrategyDraft>(() => (strategy ? draftFromStrategy(strategy) : applyPreset('rsi')))
  const [savedKey] = useState(() => draftKey(draft))
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const dirty = useMemo(() => draftKey(draft) !== savedKey, [draft, savedKey])

  useEffect(() => {
    if (!dirty) {
      return
    }
    function onLeave(event: BeforeUnloadEvent) {
      event.preventDefault()
      event.returnValue = ''
    }
    // Router links bypass beforeunload, so guard them here.
    function onLinkClick(event: MouseEvent) {
      const link = (event.target as Element | null)?.closest?.('a[href]')
      if (link && !window.confirm(t('当前策略还没有保存，确定离开吗？'))) {
        event.preventDefault()
        event.stopPropagation()
      }
    }
    window.addEventListener('beforeunload', onLeave)
    document.addEventListener('click', onLinkClick, true)
    return () => {
      window.removeEventListener('beforeunload', onLeave)
      document.removeEventListener('click', onLinkClick, true)
    }
  }, [dirty])

  async function save(mode: 'save' | 'copy' | 'backtest') {
    if (mode === 'backtest' && strategy && !dirty) {
      navigate(`/backtests/new?strategy=${encodeURIComponent(strategy.id)}`)
      return
    }
    const invalid = validateDraft(draft)
    if (invalid) {
      setError(invalid)
      return
    }
    setSaving(true)
    setError(null)
    try {
      const body = toStrategyWrite(draft)
      if (mode === 'copy' && strategy && body.name === strategy.name) {
        body.name = t('{0} 副本', body.name)
      }
      const saved = strategy && mode !== 'copy' ? await updateStrategy(strategy.id, body) : await createStrategy(body)
      navigate(mode === 'backtest' ? `/backtests/new?strategy=${encodeURIComponent(saved.id)}` : `/strategies/${saved.id}`, {
        replace: true,
      })
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t('保存策略失败'))
      setSaving(false)
    }
  }

  const needsSave = dirty || !strategy
  const exprInvalid = !exprValid(draft.entry) || !exprValid(draft.exit)

  return (
    <>
      <div className="page-head sticky">
        <div className="title-edit">
          <input
            className="title-input"
            aria-label={t('策略名称')}
            value={draft.name}
            maxLength={80}
            size={Math.max(8, Math.min(40, [...draft.name].reduce((n, c) => n + (c.charCodeAt(0) > 255 ? 2 : 1), 2)))}
            placeholder={t('给策略起个名字')}
            onChange={(event) => setDraft({ ...draft, name: event.target.value })}
          />
          <span className="save-state" role="status">
            {dirty ? t('未保存') : ''}
          </span>
        </div>
        <div className="actions">
          <Link className="btn quiet" to={strategy ? `/strategies/${strategy.id}` : '/strategies'}>
            {t('取消')}
          </Link>
          {strategy ? (
            <>
              <button type="button" className="btn quiet" onClick={() => save('copy')} disabled={saving || exprInvalid}>
                {t('另存为')}
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => save('backtest')}
                disabled={saving || (needsSave && exprInvalid)}
              >
                {needsSave ? t('保存并回测') : t('去回测')}
              </button>
            </>
          ) : null}
          <button
            type="button"
            className="btn primary"
            onClick={() => save('save')}
            disabled={saving || !needsSave || exprInvalid}
          >
            {saving ? t('保存中…') : t('保存')}
          </button>
        </div>
      </div>

      {error ? <ErrorNotice message={error} /> : null}

      <StrategyEditor draft={draft} onChange={setDraft} confirmPreset={dirty || strategy != null} />
    </>
  )
}
