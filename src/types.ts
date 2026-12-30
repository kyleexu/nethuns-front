export type ReportSummary = {
  id: string
  fileName: string
  relativePath: string
  symbol: string | null
  startDate: string | null
  endDate: string | null
  initialBalance: number | null
  finalBalance: number | null
  returnPct: number | null
  tradeCount: number | null
  orderCount: number | null
  exportedAt: string | null
  modifiedAt: number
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
}

export type TradeRow = {
  buyDate: string
  sellDate: string
  buyPrice: number
  sellPrice: number
  quantity: number
  profit: number
  profitRate: number
}

export type IndicatorPoint = {
  t: number
  v: number
}

export type IndicatorSeries = {
  name: string
  values: IndicatorPoint[]
}

export type ReportSummaryStats = {
  initialBalance: number
  finalBalance: number
  returnPct: number
  fees: number
  orderCount: number
  tradeCount: number
}

export type BacktestReport = {
  title?: string
  symbol: string
  startDate: string
  endDate: string
  summary: ReportSummaryStats
  candles: Candle[]
  orders: OrderRow[]
  trades: TradeRow[]
  indicators: IndicatorSeries[]
}
