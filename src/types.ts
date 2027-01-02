export type SymbolInfo = {
  symbol: string
  base: string
  quote: string
  source: string
  periods: string[]
  enabled: boolean
  displayName: string
}

export type SymbolWrite = {
  symbol: string
  base: string
  quote: string
  source: string
  periods: string[]
  enabled?: boolean
  displayName?: string
}

export type Quote = {
  symbol: string
  source: string
  last: number
  open: number | null
  high: number | null
  low: number | null
  prevClose: number | null
  change: number | null
  changePct: number | null
  ts: number
  stale: boolean
}

export type KlineResponse = {
  symbol: string
  period: string
  candles: Candle[]
}

export type BacktestJob = {
  id: string
  status: string
  symbol: string
  period: string
  startDate: string
  endDate: string
  strategy: string
  error: string | null
  createdAt: number
  updatedAt: number
}

export type IndicatorSpec = {
  id: string
  type: string
  source?: string
  period?: number
  fast?: number
  slow?: number
  signal?: number
  multiplier?: number
  line?: string
  formula?: string
  name?: string
  libraryId?: string
}

export type IndicatorKind = 'RAW' | 'COMBO'

export type IndicatorInput = {
  alias: string
  indicatorId: string
}

export type IndicatorWrite = {
  name: string
  kind: IndicatorKind | string
  type?: string
  source?: string
  period?: number
  fast?: number
  slow?: number
  signal?: number
  multiplier?: number
  line?: string
  formula?: string
  inputs?: IndicatorInput[]
}

export type SavedIndicator = IndicatorWrite & {
  id: string
  builtin?: boolean
  createdAt: number
  updatedAt: number
}

export type IndicatorChart = {
  id: string
  name: string
  overlay: boolean
  lines: IndicatorSeries[]
}

export type RuleSpec = {
  op?: string
  rules?: RuleSpec[]
  rule?: RuleSpec
  type?: string
  left?: string | number
  right?: string | number
}

export type StrategyWrite = {
  name: string
  indicators: IndicatorSpec[]
  entry: RuleSpec
  exit: RuleSpec
  stopLossPct?: number
  takeProfitPct?: number
  buyPct?: number
  addPct?: number
  sellPct?: number
  maxPositionPct?: number
  trailStopPct?: number
}

export type SavedStrategy = StrategyWrite & {
  id: string
  createdAt: number
  updatedAt: number
}

export type BacktestSubmit = {
  strategyId: string
  symbol: string
  startDate: string
  endDate: string
  period: string
  initialBalance?: number
  feeTemplateId?: string
  feeMode?: string
  feeValue?: number
}

export type FeeMode = 'RATE' | 'FIXED'

export type FeeMarket = 'US' | 'HK' | 'CRYPTO'

export type FeeTemplate = {
  id: string
  name: string
  market: FeeMarket | string
  feeMode: FeeMode | string
  feeValue: number
  createdAt?: number
  updatedAt?: number
}

export type FeeTemplateWrite = {
  name: string
  market: string
  feeMode: string
  feeValue: number
}

export type PaperOrder = {
  orderId: number
  t: number
  side: 'BUY' | 'SELL' | string
  price: number
  quantity: number
  fee?: number | null
}

export type PaperPosition = {
  orderId: number
  price: number
  quantity: number
  buyFee: number
  t: number
}

export type PaperSession = {
  id?: string
  status: string
  symbol?: string | null
  strategyId?: string | null
  strategyName?: string | null
  period?: string | null
  pollSeconds?: number | null
  balance?: number | null
  quantity?: number | null
  lastPrice?: number | null
  lastTimestamp?: number | null
  startedAt?: number | null
  updatedAt?: number | null
  endedAt?: number | null
  initialBalance?: number | null
  equity?: number | null
  returnPct?: number | null
  feeTemplateId?: string | null
  feeTemplateName?: string | null
  feeMode?: string | null
  feeValue?: number | null
  addPct?: number | null
  fees?: number | null
  orders: PaperOrder[]
  trades: TradeRow[]
  positions: PaperPosition[]
}

export type PaperChart = {
  symbol: string
  period: string
  startedAt: number
  candles: Candle[]
  indicators: IndicatorSeries[]
  orders: OrderRow[]
}

export type PaperStart = {
  strategyId: string
  symbol: string
  period?: string
  pollSeconds?: number
  initialBalance?: number
  feeTemplateId?: string
  feeMode?: string
  feeValue?: number
}

export type ReportSummary = {
  id: string
  symbol: string | null
  startDate: string | null
  endDate: string | null
  initialBalance: number | null
  finalBalance: number | null
  returnPct: number | null
  buyHoldReturnPct?: number | null
  tradeCount: number | null
  orderCount: number | null
  exportedAt: string | null
  modifiedAt: number
  strategy?: string | null
  strategyId?: string | null
  period?: string | null
}

export type Candle = {
  t: number
  date: string
  open: number
  high: number
  low: number
  close: number
  volume: number
}

export type OrderRow = {
  t: number
  date: string
  side: 'BUY' | 'SELL' | string
  price: number
  quantity: number
  fee?: number | null
}

export type TradeRow = {
  buyDate: string
  sellDate: string
  buyPrice: number
  sellPrice: number
  quantity: number
  profit: number
  profitRate: number
  holdDays?: number
}

export type IndicatorPoint = {
  t: number
  v: number
}

export type IndicatorSeries = {
  name: string
  values: IndicatorPoint[]
}

export type SeriesPoint = {
  t: number
  date?: string
  v: number
}

export type ReportSummaryStats = {
  initialBalance: number
  finalBalance: number
  returnPct: number
  fees: number
  orderCount: number
  tradeCount: number
  winCount?: number
  lossCount?: number
  winRate?: number
  buyHoldReturnPct?: number
  maxDrawdownPct?: number
}

export type BacktestReport = {
  id?: string
  status?: string
  title?: string
  symbol: string
  startDate: string
  endDate: string
  period?: string | null
  strategy?: string | null
  strategyId?: string | null
  params?: Record<string, unknown> | null
  summary: ReportSummaryStats
  candles: Candle[]
  orders: OrderRow[]
  trades: TradeRow[]
  indicators: IndicatorSeries[]
  equity?: SeriesPoint[]
  buyHoldEquity?: SeriesPoint[]
}
