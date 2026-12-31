import { t } from './i18n'
import { useCallback, useEffect, useState } from 'react'
import { deleteIndicator, fetchIndicator, fetchIndicatorUsage, type IndicatorUsage } from './api'
import type { SavedIndicator } from './types'

type Loaded = { id: string; indicator?: SavedIndicator; error?: string }

export function useIndicator(id: string | undefined) {
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!id) {
      return
    }
    let cancelled = false
    fetchIndicator(id)
      .then((indicator) => {
        if (!cancelled) {
          setLoaded({ id, indicator })
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setLoaded({ id, error: err instanceof Error ? err.message : t('无法加载指标') })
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
  return { indicator: current?.indicator ?? null, error: current?.error ?? null, loading: !!id && !current, retry }
}

export async function indicatorUsageBlock(indicator: SavedIndicator): Promise<IndicatorUsage | null> {
  const usage = await fetchIndicatorUsage(indicator.id)
  if (usage.strategies.length > 0 || usage.indicators.length > 0) {
    return usage
  }
  return null
}

export async function confirmDeleteIndicator(indicator: SavedIndicator): Promise<boolean> {
  if (!window.confirm(t('确定删除指标「{0}」吗？', indicator.name))) {
    return false
  }
  await deleteIndicator(indicator.id)
  return true
}
