import type { BacktestReport, ReportSummary } from './types'

async function readError(response: Response): Promise<string> {
  if (response.status === 404) {
    return '找不到这份报告'
  }
  if (response.status === 400) {
    return '报告编号无效'
  }
  try {
    const body = (await response.json()) as { error?: string }
    if (body.error) {
      return body.error
    }
  } catch {
    // Fall through to status text.
  }
  return `${response.status} ${response.statusText}`
}

export async function fetchReports(): Promise<ReportSummary[]> {
  const response = await fetch('/api/reports')
  if (!response.ok) {
    throw new Error(await readError(response))
  }
  return (await response.json()) as ReportSummary[]
}

export async function fetchReport(id: string): Promise<BacktestReport> {
  const response = await fetch(`/api/reports/${encodeURIComponent(id)}`)
  if (!response.ok) {
    throw new Error(await readError(response))
  }
  return (await response.json()) as BacktestReport
}
