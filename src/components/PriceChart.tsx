import { t, useLang } from '../i18n'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  CandlestickSeries,
  ColorType,
  HistogramSeries,
  LineSeries,
  createChart,
  createSeriesMarkers,
  type IChartApi,
  type IPriceScaleApi,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type MouseEventParams,
  type Time,
  type UTCTimestamp,
} from 'lightweight-charts'
import { SERIES_COLORS } from '../chartSync'
import type { Candle, IndicatorSeries, OrderRow } from '../types'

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
  overlays?: IndicatorSeries[]
  panes?: IndicatorSeries[][]
  height?: number
  paneBar?: ReactNode
  volumeBar?: ReactNode
}

const EMPTY_SERIES: IndicatorSeries[] = []
const EMPTY_PANES: IndicatorSeries[][] = []
const BUY_MARK_COLOR = '#5b9dff'

const MA_PERIODS = [
  { period: 5, color: '#f0b90b' },
  { period: 10, color: '#e040fb' },
  { period: 20, color: '#42a5f5' },
] as const

const VOLUME_PANE_HEIGHT = 140
const MOBILE_VOLUME_PANE_HEIGHT = 105
const INDICATOR_PANE_HEIGHT = 120
const MOBILE_INDICATOR_PANE_HEIGHT = 96
const PORTRAIT_LAYOUT = '(max-aspect-ratio: 4/5)'

function volumePaneHeight() {
  return window.matchMedia(PORTRAIT_LAYOUT).matches ? MOBILE_VOLUME_PANE_HEIGHT : VOLUME_PANE_HEIGHT
}

function indicatorPaneHeight() {
  return window.matchMedia(PORTRAIT_LAYOUT).matches ? MOBILE_INDICATOR_PANE_HEIGHT : INDICATOR_PANE_HEIGHT
}

function applyPaneLayout(chart: IChartApi, indicatorCount: number, showVolume: boolean) {
  const panes = chart.panes()
  const total = panes.reduce((sum, pane) => sum + pane.getHeight(), 0)
  if (total <= 0) {
    return
  }
  const volume = showVolume ? volumePaneHeight() : 0
  const indicators = indicatorCount * indicatorPaneHeight()
  const price = Math.max(180, total - volume - indicators)
  panes[0]?.setStretchFactor(price)
  for (let index = 0; index < indicatorCount; index += 1) {
    panes[index + 1]?.setStretchFactor(indicatorPaneHeight())
  }
  if (showVolume) {
    panes[indicatorCount + 1]?.setStretchFactor(volume)
  }
}

function pinVolumeBaseline(scale: IPriceScaleApi) {
  const range = scale.getVisibleRange()
  if (!range) {
    return
  }
  const span = range.to - range.from
  if (!(span > 0) || Math.abs(range.from) < 1e-8) {
    return
  }
  scale.setAutoScale(false)
  scale.setVisibleRange({ from: 0, to: span })
}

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
  overlays = EMPTY_SERIES,
  panes = EMPTY_PANES,
  height,
  paneBar,
  volumeBar,
}: Props) {
  const lang = useLang()
  const shellRef = useRef<HTMLDivElement | null>(null)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [pricePaneBottom, setPricePaneBottom] = useState(0)
  const [volumePaneTop, setVolumePaneTop] = useState(0)
  const chartRef = useRef<IChartApi | null>(null)
  const seriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null)
  const volumeRef = useRef<ISeriesApi<'Histogram'> | null>(null)
  const maRefs = useRef<ISeriesApi<'Line'>[]>([])
  const overlayRefs = useRef<ISeriesApi<'Line'>[]>([])
  const paneRefs = useRef<ISeriesApi<'Line'>[]>([])
  const markersRef = useRef<ISeriesMarkersPluginApi<Time> | null>(null)
  const fittedTokenRef = useRef<string | null>(null)
  const fittedCountRef = useRef(0)
  const firstTimeRef = useRef<number | null>(null)
  const candlesRef = useRef(candles)
  const overlaysRef = useRef(overlays)
  const panesRef = useRef(panes)
  const onNeedOlderHistoryRef = useRef(onNeedOlderHistory)
  const onHoverCandleRef = useRef(onHoverCandle)
  const overlayKey = overlays.map((item) => item.name).join('\n')
  const paneKey = panes.map((group) => group.map((item) => item.name).join(',')).join('\n')

  useEffect(() => {
    candlesRef.current = candles
  }, [candles])

  useEffect(() => {
    overlaysRef.current = overlays
  }, [overlays])

  useEffect(() => {
    panesRef.current = panes
  }, [panes])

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
        background: { type: ColorType.Solid, color: '#0e1116' },
        textColor: '#8a93a1',
        fontSize: 14,
        panes: { separatorColor: '#232933', separatorHoverColor: '#2c333e' },
      },
      grid: {
        vertLines: { visible: false },
        horzLines: { color: '#191e26' },
      },
      rightPriceScale: { borderVisible: false, minimumWidth: onReady ? 95 : 0 },
      timeScale: { borderColor: '#232933', timeVisible, secondsVisible: false },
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
    overlayRefs.current = overlaysRef.current.map((_, index) =>
      chart.addSeries(LineSeries, {
        color: SERIES_COLORS[index % SERIES_COLORS.length],
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: false,
        priceFormat: { type: 'price', precision, minMove: 1 / 10 ** precision },
      }),
    )
    const chartOverlays = overlaysRef.current
    const chartPanes = panesRef.current
    if (chartPanes.length > 0) {
      chart.panes()[0]?.setStretchFactor(3)
    }
    chartPanes.forEach((group, index) => {
      chart.addPane()
      const paneIndex = index + 1
      const colorOffset = paneRefs.current.length
      group.forEach((item) => {
        const seriesIndex = paneRefs.current.length
        paneRefs.current.push(
          chart.addSeries(
            LineSeries,
            {
              color: SERIES_COLORS[(chartOverlays.length + seriesIndex) % SERIES_COLORS.length],
              lineWidth: 1,
              priceLineVisible: false,
              lastValueVisible: group.length === 1,
              title: group.length === 1 ? item.name : '',
              priceFormat: item.name.startsWith('RSI')
                ? { type: 'price', precision: 2, minMove: 0.01 }
                : { type: 'price', precision, minMove: 1 / 10 ** precision },
            },
            paneIndex,
          ),
        )
      })
      chart.panes()[paneIndex]?.setStretchFactor(group.length > 1 ? 1.4 : 1)
      if (group.length > 1) {
        const attachLegend = () => {
          const host = chart.panes()[paneIndex]?.getHTMLElement()
          if (!host || host.querySelector('.pane-legend')) {
            return
          }
          host.style.position = 'relative'
          const legend = document.createElement('div')
          legend.className = 'pane-legend'
          group.forEach((item, lineIndex) => {
            const label = document.createElement('span')
            label.textContent = item.name
            label.style.color = SERIES_COLORS[(chartOverlays.length + colorOffset + lineIndex) % SERIES_COLORS.length]
            legend.appendChild(label)
          })
          host.appendChild(legend)
        }
        attachLegend()
        requestAnimationFrame(attachLegend)
      }
    })
    const volumePaneIndex = chartPanes.length + 1
    let stopVolumeLock = () => {}
    if (showVolume) {
      chart.addPane()
      volumeRef.current = chart.addSeries(
        HistogramSeries,
        {
          priceFormat: { type: 'volume' },
          priceLineVisible: false,
          lastValueVisible: false,
          base: 0,
        },
        volumePaneIndex,
      )
      const volumeScale = volumeRef.current.priceScale()
      volumeScale.applyOptions({
        autoScale: true,
        scaleMargins: { top: 0.12, bottom: 0 },
      })
      chart.panes()[volumePaneIndex]?.setHeight(volumePaneHeight())
      if (chartPanes.length > 0) {
        applyPaneLayout(chart, chartPanes.length, true)
      }
      stopVolumeLock = lockVolumePane(chart, volumeScale, volumePaneIndex)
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
    const measurePane = () => {
      const shell = shellRef.current
      const pricePane = chart.panes()[0]?.getHTMLElement()
      if (!pricePane || !shell) {
        return
      }
      const shellTop = shell.getBoundingClientRect().top
      const nextPriceBottom = pricePane.getBoundingClientRect().bottom - shellTop
      setPricePaneBottom((current) => (Math.abs(current - nextPriceBottom) < 1 ? current : nextPriceBottom))
      const volumePane = showVolume ? chart.panes()[volumePaneIndex]?.getHTMLElement() : null
      const nextVolumeTop = volumePane ? volumePane.getBoundingClientRect().top - shellTop : 0
      setVolumePaneTop((current) => (Math.abs(current - nextVolumeTop) < 1 ? current : nextVolumeTop))
    }
    const onResize = () => {
      if (showVolume) {
        chart.panes()[volumePaneIndex]?.setHeight(volumePaneHeight())
        if (chartPanes.length > 0) {
          applyPaneLayout(chart, chartPanes.length, true)
        }
      }
      measurePane()
    }
    const observer = new ResizeObserver(onResize)
    observer.observe(container)
    measurePane()
    requestAnimationFrame(measurePane)
    window.addEventListener('resize', onResize)
    onReady?.(chart, series)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', onResize)
      chart.timeScale().unsubscribeVisibleLogicalRangeChange(onRange)
      chart.unsubscribeCrosshairMove(onCrosshair)
      stopVolumeLock()
      chart.remove()
      chartRef.current = null
      seriesRef.current = null
      volumeRef.current = null
      setPricePaneBottom(0)
      setVolumePaneTop(0)
      maRefs.current = []
      overlayRefs.current = []
      paneRefs.current = []
      markersRef.current = null
    }
  }, [onReady, timeVisible, precision, showVolume, showMa, overlayKey, paneKey])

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
    overlays.forEach((item, index) => {
      overlayRefs.current[index]?.setData(
        item.values.map((point) => ({
          time: toUtc(point.t),
          value: point.v,
        })),
      )
    })
    panes.flat().forEach((item, index) => {
      paneRefs.current[index]?.setData(
        item.values.map((point) => ({
          time: toUtc(point.t),
          value: point.v,
        })),
      )
    })
    volumeRef.current?.setData(
      candles.map((candle) => ({
        time: toUtc(candle.t),
        value: candle.volume,
        color: candle.close >= candle.open ? 'rgba(14, 203, 129, 0.55)' : 'rgba(246, 70, 93, 0.55)',
      })),
    )
    if (showVolume) {
      chart.panes()[panes.length + 1]?.setHeight(volumePaneHeight())
      if (panes.length > 0) {
        applyPaneLayout(chart, panes.length, true)
      }
      const volumeSeries = volumeRef.current
      if (volumeSeries) {
        pinVolumeBaseline(volumeSeries.priceScale())
      }
    }
    markers.setMarkers(
      orders.map((order) => ({
        time: toUtc(order.t),
        position: order.side === 'BUY' ? 'belowBar' : 'aboveBar',
        color: order.side === 'BUY' ? BUY_MARK_COLOR : '#ff9f43',
        shape: order.side === 'BUY' ? 'arrowUp' : 'arrowDown',
        text: order.side === 'BUY' ? t('买') : t('卖'),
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
  }, [candles, orders, fitToken, showMa, showVolume, overlays, panes, onReady, timeVisible, precision, lang])

  return (
    <div
      className={className ? `chart ${className}` : 'chart'}
      style={height ? { height } : undefined}
      ref={shellRef}
    >
      <div className="chart-canvas" ref={containerRef} />
      {paneBar && pricePaneBottom > 0 ? (
        <div className="chart-pane-bar" style={{ top: pricePaneBottom }}>
          {paneBar}
        </div>
      ) : null}
      {volumeBar && volumePaneTop > 0 ? (
        <div className="chart-volume-bar" style={{ top: volumePaneTop }}>
          {volumeBar}
        </div>
      ) : null}
    </div>
  )
}

function lockVolumePane(chart: IChartApi, scale: IPriceScaleApi, paneIndex: number): () => void {
  const pane = chart.panes()[paneIndex]
  const element = pane?.getHTMLElement()
  if (!element) {
    return () => {}
  }

  let startX = 0
  let startY = 0
  let tracking = false

  const onPointerDown = (event: PointerEvent) => {
    tracking = true
    startX = event.clientX
    startY = event.clientY
  }

  const onPointerMove = (event: PointerEvent) => {
    if (!tracking || (event.buttons & 1) === 0) {
      return
    }
    const rect = element.getBoundingClientRect()
    const onAxis = event.clientX >= rect.right - scale.width() - 2
    if (onAxis) {
      pinVolumeBaseline(scale)
      return
    }
    const dx = Math.abs(event.clientX - startX)
    const dy = Math.abs(event.clientY - startY)
    if (dy > dx && dy > 2) {
      event.preventDefault()
      event.stopImmediatePropagation()
    }
    pinVolumeBaseline(scale)
  }

  const onPointerUp = () => {
    tracking = false
    pinVolumeBaseline(scale)
  }

  const onWheel = () => {
    pinVolumeBaseline(scale)
  }

  element.addEventListener('pointerdown', onPointerDown, true)
  element.addEventListener('pointermove', onPointerMove, true)
  element.addEventListener('pointerup', onPointerUp, true)
  element.addEventListener('pointercancel', onPointerUp, true)
  element.addEventListener('wheel', onWheel, { capture: true, passive: true })
  return () => {
    element.removeEventListener('pointerdown', onPointerDown, true)
    element.removeEventListener('pointermove', onPointerMove, true)
    element.removeEventListener('pointerup', onPointerUp, true)
    element.removeEventListener('pointercancel', onPointerUp, true)
    element.removeEventListener('wheel', onWheel, true)
  }
}
