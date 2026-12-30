import type { IChartApi, LogicalRange } from 'lightweight-charts'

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
