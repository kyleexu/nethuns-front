import { useCallback, useEffect, useMemo, useRef } from 'react'
import type { IChartApi, ISeriesApi, UTCTimestamp } from 'lightweight-charts'
import { syncChartCrosshairs, syncChartTimeScales } from '../chartSync'
import type { Candle, IndicatorSeries, OrderRow, SeriesPoint } from '../types'
import { EquityChart } from './EquityChart'
import { PriceChart } from './PriceChart'

type Props = {
  candles: Candle[]
  orders: OrderRow[]
  equity: SeriesPoint[]
  buyHoldEquity: SeriesPoint[]
  indicators?: IndicatorSeries[]
}

function isOverlay(name: string): boolean {
  return /SMA|EMA|BOLL|CLOSE|OPEN|HIGH|LOW/i.test(name) && !/RSI|MACD|ATR|VOLUME/i.test(name)
}

function toUtc(timestamp: number): UTCTimestamp {
  return Math.floor(timestamp / 1000) as UTCTimestamp
}

export function LinkedReportCharts({ candles, orders, equity, buyHoldEquity, indicators = [] }: Props) {
  const overlays = useMemo(() => indicators.filter((item) => isOverlay(item.name)), [indicators])
  const panes = useMemo(() => indicators.filter((item) => !isOverlay(item.name)), [indicators])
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
    <>
      {equity.length > 0 ? (
        <section className="panel">
          <h2>资金曲线</h2>
          <EquityChart equity={equity} buyHoldEquity={buyHoldEquity} onReady={onEquityReady} />
          <div className="hint">与 K 线共用时间轴和十字光标。蓝线是策略资金，灰线是同期买入持有。</div>
        </section>
      ) : null}

      <section className="panel">
        <h2>K 线与成交</h2>
        <PriceChart
          candles={candles}
          orders={orders}
          overlays={overlays}
          panes={panes}
          className={indicators.length > 0 ? 'report-chart' : undefined}
          onReady={onPriceReady}
        />
        <div className="hint">
          滚轮缩放，拖动平移。
          {equity.length > 0 ? '资金曲线和 K 线的时间轴、十字光标会一起变化。' : ''}
          绿色标记买入，橙色标记卖出。
          {indicators.length > 0 ? '主图叠加均线和布林带，RSI、MACD、ATR 画在副图。' : ''}
        </div>
      </section>
    </>
  )
}
