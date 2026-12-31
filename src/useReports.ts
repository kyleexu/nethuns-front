import { useCallback, useEffect, useState } from 'react'
import { fetchReports, fetchStrategies } from './api'
import type { ReportSummary } from './types'

/** `strategyKey` groups reports of one saved strategy even after it is renamed. */
export type ReportItem = ReportSummary & { strategyKey: string }

export function useReports() {
  const [reports, setReports] = useState<ReportItem[]>([])
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    Promise.all([fetchReports(), fetchStrategies().catch(() => [])])
      .then(([items, strategies]) => {
        if (cancelled) {
          return
        }
        const names = new Map(strategies.map((item) => [item.id, item.name]))
        setReports(
          items.map((item) => ({
            ...item,
            strategy: (item.strategyId && names.get(item.strategyId)) || item.strategy,
            strategyKey: item.strategyId || item.strategy || 'unknown',
          })),
        )
        setError(null)
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : '无法加载报告列表')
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

  const retry = useCallback(() => {
    setLoading(true)
    setAttempt((value) => value + 1)
  }, [])

  return { reports, error, loading, retry }
}
