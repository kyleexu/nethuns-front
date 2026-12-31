import { t } from './i18n'
import { useCallback, useEffect, useState } from 'react'
import { deleteReport, fetchReports } from './api'
import { displaySymbol, formatRange } from './format'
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
    fetchReports()
      .then((items) => {
        if (cancelled) {
          return
        }
        setReports(
          items.map((item) => ({
            ...item,
            strategyKey: item.strategyId || item.strategy || 'unknown',
          })),
        )
        setError(null)
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : t('无法加载报告列表'))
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

  const remove = useCallback(async (report: Pick<ReportSummary, 'id' | 'strategy' | 'symbol' | 'startDate' | 'endDate'>) => {
    const name = [report.strategy, displaySymbol(report.symbol), formatRange(report.startDate, report.endDate)]
      .filter(Boolean)
      .join(' · ')
    if (!window.confirm(t('确定删除这份报告吗？\n{0}', name))) {
      return false
    }
    await deleteReport(report.id)
    setReports((current) => current.filter((item) => item.id !== report.id))
    return true
  }, [])

  return { reports, error, loading, retry, remove }
}
