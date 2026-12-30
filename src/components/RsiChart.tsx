import { useEffect, useRef } from 'react'
import {
  ColorType,
  createChart,
  LineSeries,
  LineStyle,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type UTCTimestamp,
} from 'lightweight-charts'
import type { Candle, IndicatorSeries } from '../types'

type Props = {
  candles: Candle[]
  indicator: IndicatorSeries
}

function toUtc(timestamp: number): UTCTimestamp {
  return Math.floor(timestamp / 1000) as UTCTimestamp
}

export function RsiChart({ candles, indicator }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const chartRef = useRef<IChartApi | null>(null)
  const seriesRef = useRef<ISeriesApi<'Line'> | null>(null)
  const linesRef = useRef<IPriceLine[]>([])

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
    const series = chart.addSeries(LineSeries, {
      color: '#60a5fa',
      lineWidth: 2,
    })
    linesRef.current = [30, 70].map((level) =>
      series.createPriceLine({
        price: level,
        color: '#8b98a8',
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: String(level),
      }),
    )
    chartRef.current = chart
    seriesRef.current = series
    return () => {
      chart.remove()
      chartRef.current = null
      seriesRef.current = null
      linesRef.current = []
    }
  }, [])

  useEffect(() => {
    const chart = chartRef.current
    const series = seriesRef.current
    if (!chart || !series) {
      return
    }
    const byTime = new Map(indicator.values.map((point) => [point.t, point.v]))
    series.setData(
      candles
        .filter((candle) => byTime.has(candle.t))
        .map((candle) => ({
          time: toUtc(candle.t),
          value: byTime.get(candle.t) as number,
        })),
    )
    chart.timeScale().fitContent()
  }, [candles, indicator])

  return <div className="chart rsi" ref={containerRef} />
}
