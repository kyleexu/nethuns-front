import { useEffect, useRef } from 'react'
import {
  CandlestickSeries,
  ColorType,
  HistogramSeries,
  LineSeries,
  createChart,
  createSeriesMarkers,
  type IChartApi,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type MouseEventParams,
  type Time,
  type UTCTimestamp,
} from 'lightweight-charts'
import type { Candle, OrderRow } from '../types'

type Props = {
  candles: Candle[]
  orders: OrderRow[]
  onReady?: (chart: IChartApi, series: ISeriesApi<'Candlestick'>) => void
  fitToken?: string
  onNeedOlderHistory?: () => void
  onHoverCandle?: (candle: Candle | null) => void
  className?: string
  timeVisible?: boolean
  precision?: number
  showVolume?: boolean
  showMa?: boolean
}

const MA_PERIODS = [
  { period: 5, color: '#f0b90b' },
  { period: 10, color: '#e040fb' },
  { period: 20, color: '#42a5f5' },
] as const

function toUtc(timestamp: number): UTCTimestamp {
  return Math.floor(timestamp / 1000) as UTCTimestamp
}

function movingAverage(candles: Candle[], period: number) {
  const points: { time: UTCTimestamp; value: number }[] = []
  let sum = 0
  for (let i = 0; i < candles.length; i += 1) {
    sum += candles[i].close
    if (i >= period) {
      sum -= candles[i - period].close
    }
    if (i >= period - 1) {
      points.push({ time: toUtc(candles[i].t), value: sum / period })
    }
  }
  return points
}

export function PriceChart({
  candles,
  orders,
  onReady,
  fitToken,
  onNeedOlderHistory,
  onHoverCandle,
  className,
  timeVisible = false,
  precision = 2,
  showVolume = false,
  showMa = false,
}: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const chartRef = useRef<IChartApi | null>(null)
  const seriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null)
  const volumeRef = useRef<ISeriesApi<'Histogram'> | null>(null)
  const maRefs = useRef<ISeriesApi<'Line'>[]>([])
  const markersRef = useRef<ISeriesMarkersPluginApi<Time> | null>(null)
  const fittedTokenRef = useRef<string | null>(null)
  const fittedCountRef = useRef(0)
  const firstTimeRef = useRef<number | null>(null)
  const candlesRef = useRef(candles)
  const onNeedOlderHistoryRef = useRef(onNeedOlderHistory)
  const onHoverCandleRef = useRef(onHoverCandle)

  useEffect(() => {
    candlesRef.current = candles
  }, [candles])

  useEffect(() => {
    onNeedOlderHistoryRef.current = onNeedOlderHistory
  }, [onNeedOlderHistory])

  useEffect(() => {
    onHoverCandleRef.current = onHoverCandle
  }, [onHoverCandle])

  useEffect(() => {
    const container = containerRef.current
    if (!container) {
      return
    }
    const chart = createChart(container, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: showVolume || showMa ? '#0b0e11' : '#10161d' },
        textColor: '#8b98a8',
      },
      grid: {
        vertLines: { color: '#1e2329' },
        horzLines: { color: '#1e2329' },
      },
      rightPriceScale: { borderColor: '#2a3441' },
      timeScale: { borderColor: '#2a3441', timeVisible, secondsVisible: false },
      crosshair: {
        vertLine: { color: '#758696', labelBackgroundColor: '#2b3139' },
        horzLine: { color: '#758696', labelBackgroundColor: '#2b3139' },
      },
    })
    const series = chart.addSeries(CandlestickSeries, {
      upColor: '#0ecb81',
      downColor: '#f6465d',
      borderVisible: false,
      wickUpColor: '#0ecb81',
      wickDownColor: '#f6465d',
      priceFormat: {
        type: 'price',
        precision,
        minMove: 1 / 10 ** precision,
      },
    })
    chartRef.current = chart
    seriesRef.current = series
    markersRef.current = createSeriesMarkers(series, [])
    if (showMa) {
      maRefs.current = MA_PERIODS.map((item) =>
        chart.addSeries(LineSeries, {
          color: item.color,
          lineWidth: 1,
          priceLineVisible: false,
          lastValueVisible: false,
          crosshairMarkerVisible: false,
        }),
      )
    }
    if (showVolume) {
      chart.addPane()
      volumeRef.current = chart.addSeries(
        HistogramSeries,
        {
          priceFormat: { type: 'volume' },
          priceLineVisible: false,
          lastValueVisible: false,
        },
        1,
      )
      chart.panes()[1]?.setHeight(168)
    }
    const onRange = (range: { from: number; to: number } | null) => {
      if (range && range.from <= 8) {
        onNeedOlderHistoryRef.current?.()
      }
    }
    const onCrosshair = (param: MouseEventParams<Time>) => {
      if (!onHoverCandleRef.current) {
        return
      }
      if (typeof param.time !== 'number') {
        onHoverCandleRef.current(null)
        return
      }
      const hovered = candlesRef.current.find((candle) => toUtc(candle.t) === param.time) ?? null
      onHoverCandleRef.current(hovered)
    }
    chart.timeScale().subscribeVisibleLogicalRangeChange(onRange)
    chart.subscribeCrosshairMove(onCrosshair)
    onReady?.(chart, series)
    return () => {
      chart.timeScale().unsubscribeVisibleLogicalRangeChange(onRange)
      chart.unsubscribeCrosshairMove(onCrosshair)
      chart.remove()
      chartRef.current = null
      seriesRef.current = null
      volumeRef.current = null
      maRefs.current = []
      markersRef.current = null
    }
  }, [onReady, timeVisible, precision, showVolume, showMa])

  useEffect(() => {
    const chart = chartRef.current
    const series = seriesRef.current
    const markers = markersRef.current
    if (!chart || !series || !markers) {
      return
    }
    const visibleTimeRange = chart.timeScale().getVisibleRange()
    const prepended =
      firstTimeRef.current != null && candles.length > 0 && candles[0].t < firstTimeRef.current
    series.setData(
      candles.map((candle) => ({
        time: toUtc(candle.t),
        open: candle.open,
        high: candle.high,
        low: candle.low,
        close: candle.close,
      })),
    )
    if (showMa) {
      MA_PERIODS.forEach((item, index) => {
        maRefs.current[index]?.setData(movingAverage(candles, item.period))
      })
    }
    volumeRef.current?.setData(
      candles.map((candle) => ({
        time: toUtc(candle.t),
        value: candle.volume,
        color: candle.close >= candle.open ? 'rgba(14, 203, 129, 0.55)' : 'rgba(246, 70, 93, 0.55)',
      })),
    )
    if (showVolume) {
      chart.panes()[1]?.setHeight(168)
    }
    markers.setMarkers(
      orders.map((order) => ({
        time: toUtc(order.t),
        position: order.side === 'BUY' ? 'belowBar' : 'aboveBar',
        color: order.side === 'BUY' ? '#22c55e' : '#f97316',
        shape: order.side === 'BUY' ? 'arrowUp' : 'arrowDown',
        text: order.side === 'BUY' ? '买' : '卖',
      })),
    )
    const shouldFit =
      fitToken == null ||
      fittedTokenRef.current !== fitToken ||
      (fittedCountRef.current <= 1 && candles.length > 1)
    if (prepended && visibleTimeRange) {
      chart.timeScale().setVisibleRange(visibleTimeRange)
    } else if (shouldFit) {
      chart.timeScale().fitContent()
      fittedTokenRef.current = fitToken ?? 'default'
    }
    fittedCountRef.current = candles.length
    firstTimeRef.current = candles[0]?.t ?? null
  }, [candles, orders, fitToken, showMa])

  return <div className={className ? `chart ${className}` : 'chart'} ref={containerRef} />
}
