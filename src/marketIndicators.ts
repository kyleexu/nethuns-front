import type { Candle, IndicatorPoint, IndicatorSeries } from './types'

export const MARKET_INDICATORS = [
  { id: 'SMA', label: 'SMA(20)', overlay: true },
  { id: 'EMA', label: 'EMA(20)', overlay: true },
  { id: 'BOLL', label: 'BOLL(20,2)', overlay: true },
  { id: 'RSI', label: 'RSI(14)', overlay: false },
  { id: 'MACD', label: 'MACD(12,26,9)', overlay: false },
  { id: 'ATR', label: 'ATR(14)', overlay: false },
] as const

export type MarketIndicatorId = (typeof MARKET_INDICATORS)[number]['id']

export function isMarketIndicatorId(value: string): value is MarketIndicatorId {
  return MARKET_INDICATORS.some((item) => item.id === value)
}

export function marketIndicatorSeries(candles: Candle[], selected: MarketIndicatorId[]): IndicatorSeries[] {
  const series: IndicatorSeries[] = []
  for (const id of selected) {
    if (id === 'SMA') {
      series.push({ name: 'SMA(20)', values: sma(candles, 20) })
    } else if (id === 'EMA') {
      series.push({ name: 'EMA(20)', values: ema(candles, 20) })
    } else if (id === 'BOLL') {
      const bands = bollinger(candles, 20, 2)
      series.push({ name: 'BOLL(20,2) 中轨', values: bands.mid })
      series.push({ name: 'BOLL(20,2) 上轨', values: bands.upper })
      series.push({ name: 'BOLL(20,2) 下轨', values: bands.lower })
    } else if (id === 'RSI') {
      series.push({ name: 'RSI(14)', values: rsi(candles, 14) })
    } else if (id === 'MACD') {
      const macd = macdSeries(candles, 12, 26, 9)
      series.push({ name: 'MACD(12,26,9)', values: macd.macd })
      series.push({ name: 'MACD(12,26,9) 信号线', values: macd.signal })
      series.push({ name: 'MACD(12,26,9) 柱', values: macd.hist })
    } else if (id === 'ATR') {
      series.push({ name: 'ATR(14)', values: atr(candles, 14) })
    }
  }
  return series
}

function sma(candles: Candle[], period: number): IndicatorPoint[] {
  const points: IndicatorPoint[] = []
  let sum = 0
  for (let i = 0; i < candles.length; i += 1) {
    sum += candles[i].close
    if (i >= period) {
      sum -= candles[i - period].close
    }
    if (i >= period - 1) {
      points.push({ t: candles[i].t, v: sum / period })
    }
  }
  return points
}

function ema(candles: Candle[], period: number): IndicatorPoint[] {
  return emaValues(
    candles.map((candle) => candle.close),
    candles.map((candle) => candle.t),
    period,
  )
}

function emaValues(values: number[], times: number[], period: number): IndicatorPoint[] {
  if (values.length < period) {
    return []
  }
  const points: IndicatorPoint[] = []
  let sum = 0
  for (let i = 0; i < period; i += 1) {
    sum += values[i]
  }
  let previous = sum / period
  points.push({ t: times[period - 1], v: previous })
  const multiplier = 2 / (period + 1)
  for (let i = period; i < values.length; i += 1) {
    previous = (values[i] - previous) * multiplier + previous
    points.push({ t: times[i], v: previous })
  }
  return points
}

function rsi(candles: Candle[], period: number): IndicatorPoint[] {
  if (candles.length < period + 1) {
    return []
  }
  let avgGain = 0
  let avgLoss = 0
  for (let i = 1; i <= period; i += 1) {
    const change = candles[i].close - candles[i - 1].close
    if (change > 0) {
      avgGain += change
    } else {
      avgLoss -= change
    }
  }
  avgGain /= period
  avgLoss /= period
  const points: IndicatorPoint[] = [{ t: candles[period].t, v: toRsi(avgGain, avgLoss) }]
  for (let i = period + 1; i < candles.length; i += 1) {
    const change = candles[i].close - candles[i - 1].close
    const gain = Math.max(0, change)
    const loss = Math.max(0, -change)
    avgGain = (avgGain * (period - 1) + gain) / period
    avgLoss = (avgLoss * (period - 1) + loss) / period
    points.push({ t: candles[i].t, v: toRsi(avgGain, avgLoss) })
  }
  return points
}

function toRsi(avgGain: number, avgLoss: number): number {
  if (avgLoss === 0) {
    return avgGain === 0 ? 50 : 100
  }
  return Math.min(100, Math.max(0, 100 - 100 / (1 + avgGain / avgLoss)))
}

function bollinger(candles: Candle[], period: number, multiplier: number) {
  const mid: IndicatorPoint[] = []
  const upper: IndicatorPoint[] = []
  const lower: IndicatorPoint[] = []
  for (let i = period - 1; i < candles.length; i += 1) {
    let sum = 0
    for (let j = i - period + 1; j <= i; j += 1) {
      sum += candles[j].close
    }
    const mean = sum / period
    let variance = 0
    for (let j = i - period + 1; j <= i; j += 1) {
      const delta = candles[j].close - mean
      variance += delta * delta
    }
    const stdev = Math.sqrt(variance / period)
    const t = candles[i].t
    mid.push({ t, v: mean })
    upper.push({ t, v: mean + multiplier * stdev })
    lower.push({ t, v: mean - multiplier * stdev })
  }
  return { mid, upper, lower }
}

function macdSeries(candles: Candle[], fast: number, slow: number, signalPeriod: number) {
  const closes = candles.map((candle) => candle.close)
  const times = candles.map((candle) => candle.t)
  const fastEma = emaValues(closes, times, fast)
  const slowEma = emaValues(closes, times, slow)
  const slowByTime = new Map(slowEma.map((point) => [point.t, point.v]))
  const macd: IndicatorPoint[] = []
  for (const point of fastEma) {
    const slowValue = slowByTime.get(point.t)
    if (slowValue != null) {
      macd.push({ t: point.t, v: point.v - slowValue })
    }
  }
  const signal = emaValues(
    macd.map((point) => point.v),
    macd.map((point) => point.t),
    signalPeriod,
  )
  const signalByTime = new Map(signal.map((point) => [point.t, point.v]))
  const hist: IndicatorPoint[] = []
  for (const point of macd) {
    const signalValue = signalByTime.get(point.t)
    if (signalValue != null) {
      hist.push({ t: point.t, v: point.v - signalValue })
    }
  }
  return { macd, signal, hist }
}

function atr(candles: Candle[], period: number): IndicatorPoint[] {
  if (candles.length < period) {
    return []
  }
  const ranges = candles.map((candle, index) => {
    if (index === 0) {
      return candle.high - candle.low
    }
    const previous = candles[index - 1].close
    return Math.max(candle.high - candle.low, Math.abs(candle.high - previous), Math.abs(candle.low - previous))
  })
  let value = 0
  for (let i = 0; i < period; i += 1) {
    value += ranges[i]
  }
  value /= period
  const points: IndicatorPoint[] = [{ t: candles[period - 1].t, v: value }]
  for (let i = period; i < candles.length; i += 1) {
    value = (value * (period - 1) + ranges[i]) / period
    points.push({ t: candles[i].t, v: value })
  }
  return points
}
