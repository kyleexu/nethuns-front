import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { createStrategy, deleteStrategy, fetchStrategies, updateStrategy } from '../api'
import { StrategyEditor } from '../components/StrategyEditor'
import { useMobileContent, useSideMenu } from '../sideMenu'
import {
  applyPreset,
  draftFromStrategy,
  draftKey,
  emptyDraft,
  strategySummary,
  toStrategyWrite,
  type StrategyDraft,
} from '../strategyDraft'
import type { SavedStrategy } from '../types'

export function StrategyPage() {
  const [strategies, setStrategies] = useState<SavedStrategy[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [draft, setDraft] = useState<StrategyDraft>(applyPreset('rsi'))
  const [savedKey, setSavedKey] = useState(draftKey(applyPreset('rsi')))
  const [mobileEditor, setMobileEditor] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const dirty = useMemo(() => draftKey(draft) !== savedKey, [draft, savedKey])

  useMobileContent(mobileEditor)

  useEffect(() => {
    fetchStrategies()
      .then((items) => {
        setStrategies(items)
        if (items[0]) {
          const next = draftFromStrategy(items[0])
          setSelectedId(items[0].id)
          setDraft(next)
          setSavedKey(draftKey(next))
        }
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : '无法加载策略')
      })
  }, [])

  useEffect(() => {
    function onLeave(event: BeforeUnloadEvent) {
      if (!dirty) {
        return
      }
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', onLeave)
    return () => window.removeEventListener('beforeunload', onLeave)
  }, [dirty])

  function confirmDiscard(): boolean {
    return !dirty || window.confirm('当前策略还没有保存，确定离开吗？')
  }

  function openStrategy(strategy: SavedStrategy, checkDirty = true) {
    if (checkDirty && !confirmDiscard()) {
      return
    }
    const next = draftFromStrategy(strategy)
    setSelectedId(strategy.id)
    setDraft(next)
    setSavedKey(draftKey(next))
    setMobileEditor(true)
    setError(null)
  }

  function startNew() {
    if (!confirmDiscard()) {
      return
    }
    const next = emptyDraft()
    setSelectedId(null)
    setDraft(next)
    setSavedKey(draftKey(next))
    setMobileEditor(true)
    setError(null)
  }

  async function save(asNew: boolean) {
    setSaving(true)
    setError(null)
    try {
      const body = toStrategyWrite(draft)
      const saved = asNew || !selectedId ? await createStrategy(body) : await updateStrategy(selectedId, body)
      const next = draftFromStrategy(saved)
      setSelectedId(saved.id)
      setDraft(next)
      setSavedKey(draftKey(next))
      setStrategies((current) => [saved, ...current.filter((item) => item.id !== saved.id)])
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : '保存策略失败')
    } finally {
      setSaving(false)
    }
  }

  async function remove() {
    if (!selectedId) {
      return
    }
    if (!window.confirm('确定删除这条策略吗？')) {
      return
    }
    setError(null)
    try {
      await deleteStrategy(selectedId)
      const remaining = strategies.filter((item) => item.id !== selectedId)
      setStrategies(remaining)
      if (remaining[0]) {
        openStrategy(remaining[0], false)
      } else {
        const next = emptyDraft()
        setSelectedId(null)
        setDraft(next)
        setSavedKey(draftKey(next))
        setMobileEditor(false)
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : '删除策略失败')
    }
  }

  useSideMenu(
    {
      title: '策略库',
      actionLabel: '新建',
      onAction: startNew,
      empty: '还没有保存的策略',
      items: strategies.map((item) => ({
        key: item.id,
        label: item.name,
        hint: strategySummary(item),
        active: item.id === selectedId,
        onClick: () => openStrategy(item),
      })),
    },
    [strategies, selectedId, dirty],
  )

  return (
    <div className="page">
      <div className="topbar">
        <div>
          <h1>策略编辑</h1>
          <div className="sub">在这里编写并保存策略。回测时到回测页选择策略、交易对、时间范围和 K 线周期。</div>
        </div>
        <div className="builder-actions">
          {selectedId ? <Link to="/backtest">去回测</Link> : null}
        </div>
      </div>

      {error ? <div className="status">{error}</div> : null}

      <div className="strategy-editor">
        <div className="builder-head strategy-toolbar">
          <button type="button" className="ghost strategy-back" onClick={() => setMobileEditor(false)}>
            返回列表
          </button>
          <div className="builder-actions">
            <button type="button" className="ghost" onClick={() => save(false)} disabled={saving}>
              {saving ? '保存中...' : '保存'}
            </button>
            <button type="button" className="ghost" onClick={() => save(true)} disabled={saving}>
              另存为
            </button>
            <button type="button" className="ghost" onClick={remove} disabled={!selectedId}>
              删除
            </button>
          </div>
        </div>
        {dirty ? <div className="status">有未保存的修改</div> : null}
        <StrategyEditor draft={draft} onChange={setDraft} />
      </div>
    </div>
  )
}
