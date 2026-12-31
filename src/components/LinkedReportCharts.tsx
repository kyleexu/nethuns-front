import { t, useLang, type Lang, type MessageKey } from '../i18n'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { IChartApi, ISeriesApi, UTCTimestamp } from 'lightweight-charts'
import { SERIES_COLORS, syncChartCrosshairs, syncChartTimeScales } from '../chartSync'
import { formatNumber, formatVolume } from '../format'
import type { Candle, IndicatorSeries, OrderRow, SeriesPoint } from '../types'
import { EquityChart } from './EquityChart'
import { PriceChart } from './PriceChart'

type Props = {
  candles: Candle[]
  orders: OrderRow[]
  equity: SeriesPoint[]
  buyHoldEquity: SeriesPoint[]
  indicators?: IndicatorSeries[]
  precision?: number
  intraday?: boolean
}

function isOverlay(name: string): boolean {
  return /^(SMA|EMA|BOLL)/i.test(name)
}

function seriesId(name: string): string {
  const sep = name.lastIndexOf(' · ')
  return sep >= 0 ? name.slice(sep + 3) : ''
}

function macdPaneKey(name: string): string | null {
  const label = name.split(' · ')[0]
  if (!/^MACD\b/.test(label)) {
    return null
  }
  const id = seriesId(name)
  return id ? id.replace(/\.(signal|hist|histogram)$/i, '') : label.replace(/\s+(signal|hist|信号线|柱)$/i, '')
}

function groupPanes(items: IndicatorSeries[]): IndicatorSeries[][] {
  const groups: IndicatorSeries[][] = []
  const macdIndex = new Map<string, number>()
  for (const item of items) {
    const key = macdPaneKey(item.name)
    const existing = key == null ? undefined : macdIndex.get(key)
    if (existing != null) {
      groups[existing].push(item)
      continue
    }
    if (key != null) {
      macdIndex.set(key, groups.length)
    }
    groups.push([item])
  }
  return groups
}

function cleanName(name: string, lang: Lang): string {
  if (lang === 'en') {
    return name.split(' · ')[0]
  }
  const names: Record<string, string> = { signal: '信号线', hist: '柱', mid: '中轨', upper: '上轨', lower: '下轨' }
  return name
    .split(' · ')[0]
    .replace(/\b(signal|hist|mid|upper|lower)$/, (word) => t(names[word] as MessageKey))
}

function toUtc(timestamp: number): UTCTimestamp {
  return Math.floor(timestamp / 1000) as UTCTimestamp
}

export function LinkedReportCharts({ candles, orders, equity, buyHoldEquity, indicators = [], precision = 2, intraday = false }: Props) {
  const lang = useLang()
  const [hovered, setHovered] = useState<Candle | null>(null)
  const overlays = useMemo(
    () => indicators.filter((item) => isOverlay(item.name)).map((item) => ({ ...item, name: cleanName(item.name, lang) })),
    [indicators, lang],
  )
  const panes = useMemo(
    () =>
      groupPanes(indicators.filter((item) => !isOverlay(item.name))).map((group) =>
        group.map((item) => ({ ...item, name: cleanName(item.name, lang) })),
      ),
    [indicators, lang],
  )
  const at = hovered?.t
  const activeCandle = hovered ?? candles[candles.length - 1]
  const valueAt = (points: { t: number; v: number }[]) =>
    (at == null ? points[points.length - 1] : points.find((point) => point.t === at))?.v
  const priceRef = useRef<{ chart: IChartApi; series: ISeriesApi<'Candlestick'> } | null>(null)
  const equityRef = useRef<{ chart: IChartApi; series: ISeriesApi<'Line'> } | null>(null)
  const unsyncRef = useRef<(() => void) | null>(null)
  const candlesRef = useRef(candles)
  const equityPointsRef = useRef(equity)

  useEffect(() => {
    candlesRef.current = candles
    equityPointsRef.current = equity
  }, [candles, equity])

  const bindSync = useCallback(() => {
    unsyncRef.current?.()
    unsyncRef.current = null
    if (!priceRef.current || !equityRef.current) {
      return
    }
    const stopTime = syncChartTimeScales(priceRef.current.chart, equityRef.current.chart)
    const stopCrosshair = syncChartCrosshairs(
      {
        chart: priceRef.current.chart,
        series: priceRef.current.series,
        values: candlesRef.current.map((candle) => ({
          time: toUtc(candle.t),
          value: candle.close,
        })),
      },
      {
        chart: equityRef.current.chart,
        series: equityRef.current.series,
        values: equityPointsRef.current.map((point) => ({
          time: toUtc(point.t),
          value: point.v,
        })),
      },
    )
    unsyncRef.current = () => {
      stopCrosshair()
      stopTime()
    }
  }, [])

  const onPriceReady = useCallback(
    (chart: IChartApi, series: ISeriesApi<'Candlestick'>) => {
      priceRef.current = { chart, series }
      bindSync()
    },
    [bindSync],
  )

  const onEquityReady = useCallback(
    (chart: IChartApi, series: ISeriesApi<'Line'>) => {
      equityRef.current = { chart, series }
      bindSync()
    },
    [bindSync],
  )

  useEffect(() => {
    bindSync()
  }, [bindSync, candles, equity])

  useEffect(() => {
    return () => {
      unsyncRef.current?.()
      unsyncRef.current = null
    }
  }, [])

  return (
    <section className="report-charts">
      {equity.length > 0 ? (
        <div className="chart-block">
          <div className="chart-head">
            <h2>{t('资金曲线')}</h2>
            <span className="key" style={{ color: '#60a5fa' }}>{t('策略资金')} {formatNumber(valueAt(equity))}</span>
            {buyHoldEquity.length > 0 ? (
              <span className="key muted">{t('持有曲线')} {formatNumber(valueAt(buyHoldEquity))}</span>
            ) : null}
          </div>
          <EquityChart equity={equity} buyHoldEquity={buyHoldEquity} timeVisible={intraday} onReady={onEquityReady} />
        </div>
      ) : null}
      <div className="chart-block">
        <div className="chart-head">
          <h2>{t('K 线与成交')}</h2>
          <span className="key">{t('开')} {formatNumber(activeCandle?.open, precision)}</span>
          <span className="key">{t('收')} {formatNumber(activeCandle?.close, precision)}</span>
          <span className="key">{t('高')} {formatNumber(activeCandle?.high, precision)}</span>
          <span className="key">{t('低')} {formatNumber(activeCandle?.low, precision)}</span>
          <span className="key">{t('成交量')} {formatVolume(activeCandle?.volume)}</span>
          <span className="key">{t('成交额')} {formatVolume(activeCandle ? activeCandle.close * activeCandle.volume : null)}</span>
          {overlays.map((item, index) => (
            <span className="key" key={index} style={{ color: SERIES_COLORS[index % SERIES_COLORS.length] }}>
              {item.name} {formatNumber(valueAt(item.values), precision)}
            </span>
          ))}
          <span className="key chart-tip">
            <span className="buy">▲ {t('买入')}</span> <span style={{ color: '#ff9f43' }}>▼ {t('卖出')}</span>
          </span>
        </div>
        <PriceChart
          candles={candles}
          orders={orders}
          overlays={overlays}
          panes={panes}
          precision={precision}
          timeVisible={intraday}
          height={425 + panes.length * 125}
          onReady={onPriceReady}
          onHoverCandle={setHovered}
        />
      </div>
    </section>
  )
}
