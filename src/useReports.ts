import { useCallback, useEffect, useState } from 'react'
import { fetchBacktests, fetchReports } from './api'
import type { ReportSummary } from './types'

export type ReportItem = ReportSummary & { strategy?: string; period?: string }

export function useReports() {
  const [reports, setReports] = useState<ReportItem[]>([])
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    Promise.all([fetchReports(), fetchBacktests().catch(() => [])])
      .then(([items, jobs]) => {
        if (cancelled) {
          return
        }
        const byReport = new Map(jobs.filter((job) => job.reportId).map((job) => [job.reportId, job]))
        setReports(
          items.map((item) => ({
            ...item,
            strategy: byReport.get(item.id)?.strategy,
            period: byReport.get(item.id)?.period,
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
