import { useEffect, useRef } from 'react'
import {
  CandlestickSeries,
  ColorType,
  createChart,
  createSeriesMarkers,
  type IChartApi,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type Time,
  type UTCTimestamp,
} from 'lightweight-charts'
import type { Candle, OrderRow } from '../types'

type Props = {
  candles: Candle[]
  orders: OrderRow[]
  onReady?: (chart: IChartApi, series: ISeriesApi<'Candlestick'>) => void
  fitToken?: string
}

function toUtc(timestamp: number): UTCTimestamp {
  return Math.floor(timestamp / 1000) as UTCTimestamp
}

export function PriceChart({ candles, orders, onReady, fitToken }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const chartRef = useRef<IChartApi | null>(null)
  const seriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null)
  const markersRef = useRef<ISeriesMarkersPluginApi<Time> | null>(null)
  const fittedTokenRef = useRef<string | null>(null)

  useEffect(() => {
    const container = containerRef.current
    if (!container) {
      return
    }
    const chart = createChart(container, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: '#10161d' },
        textColor: '#8b98a8',
      },
      grid: {
        vertLines: { color: '#243140' },
        horzLines: { color: '#243140' },
      },
      rightPriceScale: { borderColor: '#2a3441' },
      timeScale: { borderColor: '#2a3441', timeVisible: false },
    })
    const series = chart.addSeries(CandlestickSeries, {
      upColor: '#26a69a',
      downColor: '#ef5350',
      borderVisible: false,
      wickUpColor: '#26a69a',
      wickDownColor: '#ef5350',
    })
    chartRef.current = chart
    seriesRef.current = series
    markersRef.current = createSeriesMarkers(series, [])
    onReady?.(chart, series)
    return () => {
      chart.remove()
      chartRef.current = null
      seriesRef.current = null
      markersRef.current = null
    }
  }, [onReady])

  useEffect(() => {
    const chart = chartRef.current
    const series = seriesRef.current
    const markers = markersRef.current
    if (!chart || !series || !markers) {
      return
    }
    series.setData(
      candles.map((candle) => ({
        time: toUtc(candle.t),
        open: candle.open,
        high: candle.high,
        low: candle.low,
        close: candle.close,
      })),
    )
    markers.setMarkers(
      orders.map((order) => ({
        time: toUtc(order.t),
        position: order.side === 'BUY' ? 'belowBar' : 'aboveBar',
        color: order.side === 'BUY' ? '#22c55e' : '#f97316',
        shape: order.side === 'BUY' ? 'arrowUp' : 'arrowDown',
        text: order.side === 'BUY' ? '买' : '卖',
      })),
    )
    if (fitToken == null || fittedTokenRef.current !== fitToken) {
      chart.timeScale().fitContent()
      fittedTokenRef.current = fitToken ?? 'default'
    }
  }, [candles, orders, fitToken])

  return <div className="chart" ref={containerRef} />
}
