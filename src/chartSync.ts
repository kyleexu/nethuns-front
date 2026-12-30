import type {
  IChartApi,
  ISeriesApi,
  LogicalRange,
  MouseEventParams,
  Time,
  UTCTimestamp,
} from 'lightweight-charts'

type SeriesValue = {
  time: UTCTimestamp
  value: number
}

export function syncChartTimeScales(left: IChartApi, right: IChartApi): () => void {
  let locked = false

  const apply = (target: IChartApi, range: LogicalRange | null) => {
    if (locked || range == null) {
      return
    }
    locked = true
    target.timeScale().setVisibleLogicalRange(range)
    locked = false
  }

  const onLeft = (range: LogicalRange | null) => apply(right, range)
  const onRight = (range: LogicalRange | null) => apply(left, range)
  left.timeScale().subscribeVisibleLogicalRangeChange(onLeft)
  right.timeScale().subscribeVisibleLogicalRangeChange(onRight)

  const initial = left.timeScale().getVisibleLogicalRange()
  if (initial) {
    right.timeScale().setVisibleLogicalRange(initial)
  }

  return () => {
    left.timeScale().unsubscribeVisibleLogicalRangeChange(onLeft)
    right.timeScale().unsubscribeVisibleLogicalRangeChange(onRight)
  }
}

export function syncChartCrosshairs(
  left: { chart: IChartApi; series: ISeriesApi<'Candlestick'> | ISeriesApi<'Line'>; values: SeriesValue[] },
  right: { chart: IChartApi; series: ISeriesApi<'Candlestick'> | ISeriesApi<'Line'>; values: SeriesValue[] },
): () => void {
  let locked = false
  const leftByTime = toValueMap(left.values)
  const rightByTime = toValueMap(right.values)

  const mirror = (
    target: typeof right,
    targetByTime: Map<number, number>,
    param: MouseEventParams<Time>,
  ) => {
    if (locked) {
      return
    }
    locked = true
    const time = typeof param.time === 'number' ? param.time : null
    const value = time == null ? undefined : targetByTime.get(time)
    if (time == null || value == null || !param.point) {
      target.chart.clearCrosshairPosition()
    } else {
      target.chart.setCrosshairPosition(value, time as UTCTimestamp, target.series)
    }
    locked = false
  }

  const onLeft = (param: MouseEventParams<Time>) => mirror(right, rightByTime, param)
  const onRight = (param: MouseEventParams<Time>) => mirror(left, leftByTime, param)
  left.chart.subscribeCrosshairMove(onLeft)
  right.chart.subscribeCrosshairMove(onRight)

  return () => {
    left.chart.unsubscribeCrosshairMove(onLeft)
    right.chart.unsubscribeCrosshairMove(onRight)
    left.chart.clearCrosshairPosition()
    right.chart.clearCrosshairPosition()
  }
}

function toValueMap(values: SeriesValue[]): Map<number, number> {
  return new Map(values.map((item) => [item.time, item.value]))
}
