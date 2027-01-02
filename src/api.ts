import { authToken, clearAuth, setLoginNotice, writeAuth } from './auth'
import { t } from './i18n'
import type {
  BacktestJob,
  BacktestReport,
  BacktestSubmit,
  Candle,
  FeeTemplate,
  FeeTemplateWrite,
  KlineResponse,
  PaperChart,
  PaperSession,
  PaperStart,
  Quote,
  ReportSummary,
  SavedIndicator,
  SavedStrategy,
  StrategyWrite,
  SymbolInfo,
  SymbolWrite,
  IndicatorChart,
  IndicatorSpec,
  IndicatorWrite,
} from './types'

async function readError(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: string }
    if (body.error) {
      return translateApiError(body.error)
    }
  } catch {
    // Fall through to status text.
  }
  if (response.status === 401) {
    return t('请先登录')
  }
  if (response.status === 404) {
    return t('找不到这份报告')
  }
  if (response.status === 400) {
    return t('请求无效')
  }
  if (response.status >= 500) {
    return t('服务暂时不可用（{0}），请稍后重试', response.status)
  }
  return t('请求失败（{0}）', response.status)
}

function translateApiError(message: string): string {
  if (message === 'indicator reference cycle' || message.startsWith('indicator reference cycle:')) {
    const path = message.slice('indicator reference cycle'.length).replace(/^:\s*/, '')
    return path ? t('指标循环引用：{0}', path) : t('指标存在循环引用')
  }
  if (message === 'indicator cannot reference itself') {
    return t('组合指标不能引用自己')
  }
  if (message === 'indicator is not grounded in raw indicators') {
    return t('指标最终没有落到原始指标上')
  }
  if (message === 'indicator not found') {
    return t('这条指标不存在或已被删除')
  }
  if (message === 'formula is required') {
    return t('请填写组合公式')
  }
  if (message === 'indicator name is required') {
    return t('请填写指标名称')
  }
  if (message === 'combo indicator needs at least one input') {
    return t('组合指标至少需要一个输入')
  }
  if (message.startsWith('invalid formula:')) {
    return t('计算式不合法')
  }
  if (message === 'invalid username or password') {
    return t('账号或密码不正确')
  }
  if (message === 'unauthorized') {
    return t('登录已失效，请重新登录')
  }
  if (message === 'auth is not configured') {
    return t('登录尚未配置')
  }
  return message
}

function authHeaders(headers?: HeadersInit): Headers {
  const next = new Headers(headers)
  const token = authToken()
  if (token) {
    next.set('Authorization', `Bearer ${token}`)
  }
  return next
}

async function apiFetch(url: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(url, { ...init, headers: authHeaders(init?.headers) })
  if (response.status === 401 && !url.startsWith('/api/auth/login')) {
    clearAuth('session_invalid')
  }
  return response
}

export type LoginResult = {
  displacedOtherSessions: boolean
}

export async function login(username: string, password: string): Promise<LoginResult> {
  const response = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  })
  if (!response.ok) {
    throw new Error(await readError(response))
  }
  const body = (await response.json()) as {
    token: string
    expiresAt: number
    displacedOtherSessions?: boolean
  }
  writeAuth({ token: body.token, expiresAt: body.expiresAt })
  const displacedOtherSessions = Boolean(body.displacedOtherSessions)
  if (displacedOtherSessions) {
    setLoginNotice(
      t('已登录。当前账号最早的一个会话已被自动登出（每账号最多保留 3 个会话）。'),
    )
  }
  return { displacedOtherSessions }
}

export async function logout(): Promise<void> {
  try {
    await apiFetch('/api/auth/logout', { method: 'POST' })
  } finally {
    clearAuth()
  }
}

export async function checkSession(): Promise<boolean> {
  if (!authToken()) {
    return false
  }
  try {
    const response = await apiFetch('/api/auth/session')
    if (!response.ok) {
      clearAuth('session_invalid')
      return false
    }
    return true
  } catch {
    return true
  }
}

// Reads are safe to repeat, so retry brief gateway failures.
async function get(url: string): Promise<Response> {
  for (let attempt = 0; ; attempt += 1) {
    const last = attempt >= 3
    try {
      const response = await apiFetch(url)
      if (last || ![502, 503, 504].includes(response.status)) {
        return response
      }
    } catch {
      if (last) {
        throw new Error(t('无法连接服务器，请检查网络后重试'))
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)))
  }
}

export async function fetchReports(): Promise<ReportSummary[]> {
  const response = await get('/api/backtests')
  if (!response.ok) {
    throw new Error(await readError(response))
  }
  return (await response.json()) as ReportSummary[]
}

export async function fetchReport(id: string): Promise<BacktestReport> {
  const response = await get(`/api/backtests/${encodeURIComponent(id)}`)
  if (!response.ok) {
    throw new Error(await readError(response))
  }
  return (await response.json()) as BacktestReport
}

export async function deleteReport(id: string): Promise<void> {
  const response = await apiFetch(`/api/backtests/${encodeURIComponent(id)}`, { method: 'DELETE' })
  if (!response.ok) {
    throw new Error(await readError(response))
  }
}

export async function fetchSymbols(options?: { all?: boolean }): Promise<SymbolInfo[]> {
  const suffix = options?.all ? '?all=true' : ''
  const response = await get(`/api/symbols${suffix}`)
  if (!response.ok) {
    throw new Error(await readError(response))
  }
  return (await response.json()) as SymbolInfo[]
}

export async function createSymbol(body: SymbolWrite): Promise<SymbolInfo> {
  const response = await apiFetch('/api/symbols', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!response.ok) {
    throw new Error(await readError(response))
  }
  return (await response.json()) as SymbolInfo
}

export async function updateSymbol(symbol: string, body: Omit<SymbolWrite, 'symbol'>): Promise<SymbolInfo> {
  const response = await apiFetch(`/api/symbols/${encodeURIComponent(symbol)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!response.ok) {
    throw new Error(await readError(response))
  }
  return (await response.json()) as SymbolInfo
}

export async function deleteSymbol(symbol: string): Promise<void> {
  const response = await apiFetch(`/api/symbols/${encodeURIComponent(symbol)}`, { method: 'DELETE' })
  if (!response.ok) {
    throw new Error(await readError(response))
  }
}

export async function fetchQuote(symbol: string): Promise<Quote> {
  const response = await get(`/api/quote?symbol=${encodeURIComponent(symbol)}`)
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
  const token = authToken()
  if (token) {
    query.set('access_token', token)
  }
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
  const response = await get(`/api/klines?${query.toString()}`)
  if (!response.ok) {
    throw new Error(await readError(response))
  }
  return (await response.json()) as KlineResponse
}

export async function fetchBacktests(): Promise<BacktestJob[]> {
  const response = await get('/api/backtests')
  if (!response.ok) {
    throw new Error(await readError(response))
  }
  return (await response.json()) as BacktestJob[]
}

export async function fetchBacktest(id: string): Promise<BacktestJob> {
  const response = await get(`/api/backtests/${encodeURIComponent(id)}`)
  if (!response.ok) {
    throw new Error(await readError(response))
  }
  return (await response.json()) as BacktestJob
}

export async function fetchStrategies(): Promise<SavedStrategy[]> {
  const response = await get('/api/strategies')
  if (!response.ok) {
    throw new Error(await readError(response))
  }
  return (await response.json()) as SavedStrategy[]
}

export async function fetchStrategy(id: string): Promise<SavedStrategy> {
  const response = await get(`/api/strategies/${encodeURIComponent(id)}`)
  if (response.status === 404) {
    throw new Error(t('这条策略不存在或已被删除'))
  }
  if (!response.ok) {
    throw new Error(await readError(response))
  }
  return (await response.json()) as SavedStrategy
}

export async function createStrategy(body: StrategyWrite): Promise<SavedStrategy> {
  const response = await apiFetch('/api/strategies', {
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
  const response = await apiFetch(`/api/strategies/${encodeURIComponent(id)}`, {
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
  const response = await apiFetch(`/api/strategies/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  })
  if (!response.ok) {
    throw new Error(await readError(response))
  }
}

export async function fetchIndicatorSeries(
  symbol: string,
  period: string,
  start: string,
  end: string,
  ids: string[],
): Promise<IndicatorChart[]> {
  if (ids.length === 0) {
    return []
  }
  const query = new URLSearchParams({ symbol, period, start, end, ids: ids.join(',') })
  const response = await get(`/api/indicators/series?${query.toString()}`)
  if (!response.ok) {
    throw new Error(await readError(response))
  }
  return (await response.json()) as IndicatorChart[]
}

export async function fetchIndicators(): Promise<SavedIndicator[]> {
  const response = await get('/api/indicators')
  if (!response.ok) {
    throw new Error(await readError(response))
  }
  return (await response.json()) as SavedIndicator[]
}

export async function fetchIndicator(id: string): Promise<SavedIndicator> {
  const response = await get(`/api/indicators/${encodeURIComponent(id)}`)
  if (response.status === 404) {
    throw new Error(t('这条指标不存在或已被删除'))
  }
  if (!response.ok) {
    throw new Error(await readError(response))
  }
  return (await response.json()) as SavedIndicator
}

export type IndicatorUsage = {
  strategies: { id: string; name: string }[]
  indicators: { id: string; name: string }[]
}

export async function fetchIndicatorUsage(id: string): Promise<IndicatorUsage> {
  const response = await get(`/api/indicators/${encodeURIComponent(id)}/usage`)
  if (!response.ok) {
    throw new Error(await readError(response))
  }
  return (await response.json()) as IndicatorUsage
}

export async function fetchIndicatorSnapshot(id: string): Promise<IndicatorSpec[]> {
  const response = await get(`/api/indicators/${encodeURIComponent(id)}/snapshot`)
  if (!response.ok) {
    throw new Error(await readError(response))
  }
  return (await response.json()) as IndicatorSpec[]
}

export type IndicatorCheck = {
  ok: boolean
  raw: { id: string; name: string }[]
}

export async function checkIndicator(body: IndicatorWrite, id?: string): Promise<IndicatorCheck> {
  const query = id ? `?id=${encodeURIComponent(id)}` : ''
  const response = await apiFetch(`/api/indicators/check${query}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!response.ok) {
    throw new Error(await readError(response))
  }
  return (await response.json()) as IndicatorCheck
}

export async function createIndicator(body: IndicatorWrite): Promise<SavedIndicator> {
  const response = await apiFetch('/api/indicators', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!response.ok) {
    throw new Error(await readError(response))
  }
  return (await response.json()) as SavedIndicator
}

export async function updateIndicator(id: string, body: IndicatorWrite): Promise<SavedIndicator> {
  const response = await apiFetch(`/api/indicators/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!response.ok) {
    throw new Error(await readError(response))
  }
  return (await response.json()) as SavedIndicator
}

export async function deleteIndicator(id: string): Promise<void> {
  const response = await apiFetch(`/api/indicators/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  })
  if (!response.ok) {
    throw new Error(await readError(response))
  }
}

export async function submitBacktest(body: BacktestSubmit): Promise<BacktestJob> {
  const response = await apiFetch('/api/backtests', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!response.ok) {
    throw new Error(await readError(response))
  }
  return (await response.json()) as BacktestJob
}

function paperSession(body: PaperSession): PaperSession {
  return {
    ...body,
    orders: body.orders ?? [],
    trades: body.trades ?? [],
    positions: body.positions ?? [],
  }
}

export async function fetchPaperSessions(): Promise<PaperSession[]> {
  const response = await get('/api/papers')
  if (!response.ok) {
    throw new Error(await readError(response))
  }
  return ((await response.json()) as PaperSession[]).map(paperSession)
}

export async function fetchPaperSession(id: string): Promise<PaperSession> {
  const response = await get(`/api/papers/${encodeURIComponent(id)}`)
  if (response.status === 404) {
    throw new Error(t('这条仿真盘不存在或已被删除'))
  }
  if (!response.ok) {
    throw new Error(await readError(response))
  }
  return paperSession((await response.json()) as PaperSession)
}

export async function startPaperSession(body: PaperStart): Promise<PaperSession> {
  const response = await apiFetch('/api/papers', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (response.status === 404) {
    throw new Error(t('这条策略不存在或已被删除'))
  }
  if (!response.ok) {
    throw new Error(await readError(response))
  }
  return paperSession((await response.json()) as PaperSession)
}

export async function fetchPaperChart(id: string): Promise<PaperChart> {
  const response = await get(`/api/papers/${encodeURIComponent(id)}/chart`)
  if (response.status === 404) {
    throw new Error(t('这条仿真盘不存在或已被删除'))
  }
  if (!response.ok) {
    throw new Error(await readError(response))
  }
  const body = (await response.json()) as PaperChart
  return {
    ...body,
    candles: body.candles ?? [],
    indicators: body.indicators ?? [],
    orders: body.orders ?? [],
  }
}

export async function stopPaperSession(id: string): Promise<PaperSession> {
  const response = await apiFetch(`/api/papers/${encodeURIComponent(id)}/stop`, { method: 'POST' })
  if (!response.ok) {
    throw new Error(await readError(response))
  }
  return paperSession((await response.json()) as PaperSession)
}

export async function deletePaperSession(id: string): Promise<void> {
  const response = await apiFetch(`/api/papers/${encodeURIComponent(id)}`, { method: 'DELETE' })
  if (!response.ok) {
    throw new Error(await readError(response))
  }
}

export async function fetchFeeTemplates(): Promise<FeeTemplate[]> {
  const response = await get('/api/fee-templates')
  if (!response.ok) {
    throw new Error(await readError(response))
  }
  return (await response.json()) as FeeTemplate[]
}

export async function createFeeTemplate(body: FeeTemplateWrite): Promise<FeeTemplate> {
  const response = await apiFetch('/api/fee-templates', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!response.ok) {
    throw new Error(await readError(response))
  }
  return (await response.json()) as FeeTemplate
}

export async function updateFeeTemplate(id: string, body: FeeTemplateWrite): Promise<FeeTemplate> {
  const response = await apiFetch(`/api/fee-templates/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!response.ok) {
    throw new Error(await readError(response))
  }
  return (await response.json()) as FeeTemplate
}

export async function deleteFeeTemplate(id: string): Promise<void> {
  const response = await apiFetch(`/api/fee-templates/${encodeURIComponent(id)}`, { method: 'DELETE' })
  if (!response.ok) {
    throw new Error(await readError(response))
  }
}
