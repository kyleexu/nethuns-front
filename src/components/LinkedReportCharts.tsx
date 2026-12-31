import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { IChartApi, ISeriesApi, UTCTimestamp } from 'lightweight-charts'
import { SERIES_COLORS, syncChartCrosshairs, syncChartTimeScales } from '../chartSync'
import { formatNumber } from '../format'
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

function cleanName(name: string): string {
  return name.split(' · ')[0].replace('signal', '信号线').replace('hist', '柱').replace('mid', '中轨').replace('upper', '上轨').replace('lower', '下轨')
}

function toUtc(timestamp: number): UTCTimestamp {
  return Math.floor(timestamp / 1000) as UTCTimestamp
}

export function LinkedReportCharts({ candles, orders, equity, buyHoldEquity, indicators = [], precision = 2, intraday = false }: Props) {
  const [hovered, setHovered] = useState<Candle | null>(null)
  const overlays = useMemo(
    () => indicators.filter((item) => isOverlay(item.name)).map((item) => ({ ...item, name: cleanName(item.name) })),
    [indicators],
  )
  const panes = useMemo(
    () => indicators.filter((item) => !isOverlay(item.name)).map((item) => ({ ...item, name: cleanName(item.name) })),
    [indicators],
  )
  const at = hovered?.t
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
            <h2>资金曲线</h2>
            <span className="key" style={{ color: '#60a5fa' }}>策略 {formatNumber(valueAt(equity))}</span>
            {buyHoldEquity.length > 0 ? (
              <span className="key muted">买入持有 {formatNumber(valueAt(buyHoldEquity))}</span>
            ) : null}
          </div>
          <EquityChart equity={equity} buyHoldEquity={buyHoldEquity} timeVisible={intraday} onReady={onEquityReady} />
        </div>
      ) : null}
      <div className="chart-block">
        <div className="chart-head">
          <h2>K 线与成交</h2>
          <span className="key">收 {formatNumber((hovered ?? candles[candles.length - 1])?.close, precision)}</span>
          {overlays.map((item, index) => (
            <span className="key" key={index} style={{ color: SERIES_COLORS[index % SERIES_COLORS.length] }}>
              {item.name} {formatNumber(valueAt(item.values), precision)}
            </span>
          ))}
          <span className="key chart-tip">
            <span className="buy">▲ 买入</span> <span style={{ color: '#ff9f43' }}>▼ 卖出</span>
          </span>
        </div>
        <PriceChart
          candles={candles}
          orders={orders}
          overlays={overlays}
          panes={panes}
          precision={precision}
          timeVisible={intraday}
          height={340 + panes.length * 100}
          onReady={onPriceReady}
          onHoverCandle={setHovered}
        />
      </div>
    </section>
  )
}
