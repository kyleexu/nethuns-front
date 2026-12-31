import { useEffect, useRef } from 'react'
import {
  ColorType,
  createChart,
  LineSeries,
  type IChartApi,
  type ISeriesApi,
  type UTCTimestamp,
} from 'lightweight-charts'
import type { SeriesPoint } from '../types'

type Props = {
  equity: SeriesPoint[]
  buyHoldEquity: SeriesPoint[]
  onReady?: (chart: IChartApi, series: ISeriesApi<'Line'>) => void
}

function toUtc(timestamp: number): UTCTimestamp {
  return Math.floor(timestamp / 1000) as UTCTimestamp
}

function toLine(points: SeriesPoint[]) {
  return points.map((point) => ({
    time: toUtc(point.t),
    value: point.v,
  }))
}

export function EquityChart({ equity, buyHoldEquity, onReady }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const chartRef = useRef<IChartApi | null>(null)
  const equityRef = useRef<ISeriesApi<'Line'> | null>(null)
  const buyHoldRef = useRef<ISeriesApi<'Line'> | null>(null)

  useEffect(() => {
    const container = containerRef.current
    if (!container) {
      return
    }
    const chart = createChart(container, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: '#0b0e11' },
        textColor: '#848e9c',
        fontSize: 11,
      },
      grid: {
        vertLines: { color: '#1e2329' },
        horzLines: { color: '#1e2329' },
      },
      rightPriceScale: { borderColor: '#2b3139' },
      timeScale: { borderColor: '#2b3139', timeVisible: false },
    })
    equityRef.current = chart.addSeries(LineSeries, {
      color: '#60a5fa',
      lineWidth: 2,
      title: '策略',
    })
    buyHoldRef.current = chart.addSeries(LineSeries, {
      color: '#8b98a8',
      lineWidth: 2,
      title: '买入持有',
    })
    chartRef.current = chart
    onReady?.(chart, equityRef.current!)
    return () => {
      chart.remove()
      chartRef.current = null
      equityRef.current = null
      buyHoldRef.current = null
    }
  }, [onReady])

  useEffect(() => {
    const chart = chartRef.current
    const equitySeries = equityRef.current
    const buyHoldSeries = buyHoldRef.current
    if (!chart || !equitySeries || !buyHoldSeries) {
      return
    }
    equitySeries.setData(toLine(equity))
    buyHoldSeries.setData(toLine(buyHoldEquity))
    chart.timeScale().fitContent()
  }, [equity, buyHoldEquity])

  return <div className="chart equity" ref={containerRef} />
}
