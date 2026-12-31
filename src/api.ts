import type {
  BacktestJob,
  BacktestReport,
  BacktestSubmit,
  Candle,
  KlineResponse,
  Quote,
  ReportSummary,
  SavedStrategy,
  StrategyWrite,
  SymbolInfo,
} from './types'

async function readError(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: string }
    if (body.error) {
      return body.error
    }
  } catch {
    // Fall through to status text.
  }
  if (response.status === 404) {
    return '找不到这份报告'
  }
  if (response.status === 400) {
    return '请求无效'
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

export async function fetchSymbols(): Promise<SymbolInfo[]> {
  const response = await fetch('/api/symbols')
  if (!response.ok) {
    throw new Error(await readError(response))
  }
  return (await response.json()) as SymbolInfo[]
}

export async function fetchQuote(symbol: string): Promise<Quote> {
  const response = await fetch(`/api/quote?symbol=${encodeURIComponent(symbol)}`)
  if (!response.ok) {
    throw new Error(await readError(response))
  }
  return (await response.json()) as Quote
}

export function openMarketStream(
  symbol: string,
  period: string,
  handlers: {
    onQuote: (quote: Quote) => void
    onKline: (candle: Candle) => void
    onOpen?: () => void
    onError?: () => void
  },
): () => void {
  const query = new URLSearchParams({ symbol, period })
  const source = new EventSource(`/api/stream?${query.toString()}`)
  source.addEventListener('quote', (event) => {
    handlers.onQuote(JSON.parse((event as MessageEvent<string>).data) as Quote)
  })
  source.addEventListener('kline', (event) => {
    handlers.onKline(JSON.parse((event as MessageEvent<string>).data) as Candle)
  })
  source.onopen = () => {
    handlers.onOpen?.()
  }
  source.onerror = () => {
    handlers.onError?.()
  }
  return () => {
    source.close()
  }
}

export async function fetchKlines(
  symbol: string,
  period: string,
  start: string,
  end: string,
): Promise<KlineResponse> {
  const query = new URLSearchParams({ symbol, period, start, end })
  const response = await fetch(`/api/klines?${query.toString()}`)
  if (!response.ok) {
    throw new Error(await readError(response))
  }
  return (await response.json()) as KlineResponse
}

export async function fetchBacktests(): Promise<BacktestJob[]> {
  const response = await fetch('/api/backtests')
  if (!response.ok) {
    throw new Error(await readError(response))
  }
  return (await response.json()) as BacktestJob[]
}

export async function fetchBacktest(id: string): Promise<BacktestJob> {
  const response = await fetch(`/api/backtests/${encodeURIComponent(id)}`)
  if (!response.ok) {
    throw new Error(await readError(response))
  }
  return (await response.json()) as BacktestJob
}

export async function fetchStrategies(): Promise<SavedStrategy[]> {
  const response = await fetch('/api/strategies')
  if (!response.ok) {
    throw new Error(await readError(response))
  }
  return (await response.json()) as SavedStrategy[]
}

export async function createStrategy(body: StrategyWrite): Promise<SavedStrategy> {
  const response = await fetch('/api/strategies', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!response.ok) {
    throw new Error(await readError(response))
  }
  return (await response.json()) as SavedStrategy
}

export async function updateStrategy(id: string, body: StrategyWrite): Promise<SavedStrategy> {
  const response = await fetch(`/api/strategies/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!response.ok) {
    throw new Error(await readError(response))
  }
  return (await response.json()) as SavedStrategy
}

export async function deleteStrategy(id: string): Promise<void> {
  const response = await fetch(`/api/strategies/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  })
  if (!response.ok) {
    throw new Error(await readError(response))
  }
}

export async function submitBacktest(body: BacktestSubmit): Promise<BacktestJob> {
  const response = await fetch('/api/backtests', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!response.ok) {
    throw new Error(await readError(response))
  }
  return (await response.json()) as BacktestJob
}
