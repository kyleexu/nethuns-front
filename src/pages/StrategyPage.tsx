import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { createStrategy, deleteStrategy, fetchStrategies, updateStrategy } from '../api'
import { StrategyEditor } from '../components/StrategyEditor'
import { ErrorNotice, Loading } from '../components/ui'
import { useMobileContent, useSideMenu } from '../sideMenu'
import {
  applyPreset,
  draftFromStrategy,
  draftKey,
  strategySummary,
  toStrategyWrite,
  validateDraft,
  type StrategyDraft,
} from '../strategyDraft'
import type { SavedStrategy } from '../types'

export function StrategyPage() {
  const navigate = useNavigate()
  const [strategies, setStrategies] = useState<SavedStrategy[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [draft, setDraft] = useState<StrategyDraft>(() => applyPreset('rsi'))
  const [savedKey, setSavedKey] = useState(() => draftKey(applyPreset('rsi')))
  const [mobileEditor, setMobileEditor] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [justSaved, setJustSaved] = useState(false)
  const dirty = useMemo(() => draftKey(draft) !== savedKey, [draft, savedKey])

  useMobileContent(mobileEditor || (!loading && strategies.length === 0))

  useEffect(() => {
    let cancelled = false
    fetchStrategies()
      .then((items) => {
        if (cancelled) {
          return
        }
        setStrategies(items)
        setLoadError(null)
        if (items[0]) {
          const next = draftFromStrategy(items[0])
          setSelectedId(items[0].id)
          setDraft(next)
          setSavedKey(draftKey(next))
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
      if (link && !window.confirm('当前策略还没有保存，确定离开吗？')) {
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

  function confirmDiscard(): boolean {
    return !dirty || window.confirm('当前策略还没有保存，确定离开吗？')
  }

  function load(id: string | null, next: StrategyDraft) {
    setSelectedId(id)
    setDraft(next)
    setSavedKey(draftKey(next))
    setError(null)
    setJustSaved(false)
  }

  function openStrategy(strategy: SavedStrategy) {
    if (strategy.id === selectedId) {
      setMobileEditor(true)
      return
    }
    if (confirmDiscard()) {
      load(strategy.id, draftFromStrategy(strategy))
      setMobileEditor(true)
    }
  }

  function startNew() {
    if (confirmDiscard()) {
      load(null, applyPreset('rsi'))
      setMobileEditor(true)
    }
  }

  async function save(asNew: boolean): Promise<string | null> {
    const invalid = validateDraft(draft)
    if (invalid) {
      setError(invalid)
      return null
    }
    setSaving(true)
    setError(null)
    try {
      const body = toStrategyWrite(draft)
      const original = strategies.find((item) => item.id === selectedId)
      if (asNew && original && body.name === original.name) {
        body.name = `${body.name} 副本`
      }
      const saved = asNew || !selectedId ? await createStrategy(body) : await updateStrategy(selectedId, body)
      load(saved.id, draftFromStrategy(saved))
      setJustSaved(true)
      setMobileEditor(true)
      setStrategies((current) => [saved, ...current.filter((item) => item.id !== saved.id)])
      return saved.id
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : '保存策略失败')
      return null
    } finally {
      setSaving(false)
    }
  }

  async function goBacktest() {
    const id = selectedId && !dirty ? selectedId : await save(false)
    if (id) {
      navigate(`/backtest?strategy=${encodeURIComponent(id)}`)
    }
  }

  async function remove() {
    if (!selectedId || !window.confirm('确定删除这条策略吗？')) {
      return
    }
    setError(null)
    try {
      await deleteStrategy(selectedId)
      const remaining = strategies.filter((item) => item.id !== selectedId)
      setStrategies(remaining)
      if (remaining[0]) {
        load(remaining[0].id, draftFromStrategy(remaining[0]))
      } else {
        load(null, applyPreset('rsi'))
        setMobileEditor(false)
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : '删除策略失败')
    }
  }

  useSideMenu(
    {
      title: '策略库',
      actionLabel: '+ 新建',
      onAction: startNew,
      empty: loading ? '加载中…' : '还没有策略',
      items: strategies.map((item) => ({
        key: item.id,
        label: item.name,
        hint: strategySummary(item),
        active: item.id === selectedId,
        onClick: () => openStrategy(item),
      })),
    },
    [strategies, selectedId, dirty, loading],
  )

  if (loading) {
    return (
      <div className="page">
        <Loading />
      </div>
    )
  }
  if (loadError) {
    return (
      <div className="page">
        <ErrorNotice
          message={loadError}
          onRetry={() => {
            setLoading(true)
            setAttempt((value) => value + 1)
          }}
        />
      </div>
    )
  }

  const needsSave = dirty || !selectedId

  return (
    <div className="page narrow">
      {strategies.length > 0 ? (
        <button type="button" className="back-link mobile-only" onClick={() => setMobileEditor(false)}>
          ‹ 策略库
        </button>
      ) : null}
      <div className="page-head sticky">
        <div className="title-edit">
          <input
            className="title-input"
            aria-label="策略名称"
            value={draft.name}
            maxLength={80}
            size={Math.max(8, Math.min(40, [...draft.name].reduce((n, c) => n + (c.charCodeAt(0) > 255 ? 2 : 1), 2)))}
            placeholder="给策略起个名字"
            onChange={(event) => setDraft({ ...draft, name: event.target.value })}
          />
          <span className="save-state" role="status">
            {dirty ? '未保存' : justSaved ? '已保存' : !selectedId ? '新策略' : ''}
          </span>
        </div>
        <div className="actions">
          {selectedId ? (
            <>
              <button type="button" className="btn quiet danger" onClick={remove}>
                删除
              </button>
              <button type="button" className="btn quiet" onClick={() => save(true)} disabled={saving}>
                另存为
              </button>
            </>
          ) : null}
          <button type="button" className="btn" onClick={() => save(false)} disabled={saving || !needsSave}>
            {saving ? '保存中…' : '保存'}
          </button>
          <button type="button" className="btn primary" onClick={goBacktest} disabled={saving}>
            {needsSave ? '保存并回测' : '去回测'}
          </button>
        </div>
      </div>

      {error ? <ErrorNotice message={error} /> : null}

      <StrategyEditor
        key={selectedId ?? 'new'}
        draft={draft}
        onChange={setDraft}
        confirmPreset={dirty || selectedId != null}
      />
    </div>
  )
}
