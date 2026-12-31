import { useCallback, useEffect, useState } from 'react'
import { deleteStrategy, fetchStrategy } from './api'
import type { SavedStrategy } from './types'

type Loaded = { id: string; strategy?: SavedStrategy; error?: string }

export function useStrategy(id: string | undefined) {
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!id) {
      return
    }
    let cancelled = false
    fetchStrategy(id)
      .then((strategy) => {
        if (!cancelled) {
          setLoaded({ id, strategy })
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setLoaded({ id, error: err instanceof Error ? err.message : '无法加载策略' })
        }
      })
    return () => {
      cancelled = true
    }
  }, [id, attempt])

  const retry = useCallback(() => {
    setLoaded(null)
    setAttempt((value) => value + 1)
  }, [])

  const current = id && loaded?.id === id ? loaded : null
  return { strategy: current?.strategy ?? null, error: current?.error ?? null, loading: !!id && !current, retry }
}

/** Asks for confirmation, then deletes. Resolves to false when the user cancels. */
export async function confirmDeleteStrategy(strategy: SavedStrategy): Promise<boolean> {
  if (!window.confirm(`确定删除策略「${strategy.name}」吗？`)) {
    return false
  }
  await deleteStrategy(strategy.id)
  return true
}
