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
  timeVisible?: boolean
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

export function EquityChart({ equity, buyHoldEquity, timeVisible = false, onReady }: Props) {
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
        background: { type: ColorType.Solid, color: '#0e1116' },
        textColor: '#8a93a1',
        fontSize: 14,
        panes: { separatorColor: '#232933', separatorHoverColor: '#2c333e' },
      },
      grid: {
        vertLines: { visible: false },
        horzLines: { color: '#191e26' },
      },
      rightPriceScale: { borderVisible: false, minimumWidth: 95 },
      timeScale: { borderColor: '#232933', timeVisible, secondsVisible: false },
    })
    equityRef.current = chart.addSeries(LineSeries, {
      color: '#60a5fa',
      lineWidth: 2,
      priceLineVisible: false,
      priceFormat: { type: 'price', precision: 0, minMove: 1 },
    })
    buyHoldRef.current = chart.addSeries(LineSeries, {
      color: '#6b7482',
      lineWidth: 1,
      priceLineVisible: false,
      priceFormat: { type: 'price', precision: 0, minMove: 1 },
    })
    chartRef.current = chart
    onReady?.(chart, equityRef.current!)
    return () => {
      chart.remove()
      chartRef.current = null
      equityRef.current = null
      buyHoldRef.current = null
    }
  }, [onReady, timeVisible])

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
  }, [equity, buyHoldEquity, onReady, timeVisible])

  return <div className="chart equity" ref={containerRef} />
}
