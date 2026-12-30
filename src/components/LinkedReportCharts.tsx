import { useCallback, useEffect, useRef } from 'react'
import type { IChartApi } from 'lightweight-charts'
import { syncChartTimeScales } from '../chartSync'
import type { Candle, OrderRow, SeriesPoint } from '../types'
import { EquityChart } from './EquityChart'
import { PriceChart } from './PriceChart'

type Props = {
  candles: Candle[]
  orders: OrderRow[]
  equity: SeriesPoint[]
  buyHoldEquity: SeriesPoint[]
}

export function LinkedReportCharts({ candles, orders, equity, buyHoldEquity }: Props) {
  const priceChartRef = useRef<IChartApi | null>(null)
  const equityChartRef = useRef<IChartApi | null>(null)
  const unsyncRef = useRef<(() => void) | null>(null)

  const bindSync = useCallback(() => {
    unsyncRef.current?.()
    unsyncRef.current = null
    if (priceChartRef.current && equityChartRef.current) {
      unsyncRef.current = syncChartTimeScales(priceChartRef.current, equityChartRef.current)
    }
  }, [])

  const onPriceReady = useCallback(
    (chart: IChartApi) => {
      priceChartRef.current = chart
      bindSync()
    },
    [bindSync],
  )

  const onEquityReady = useCallback(
    (chart: IChartApi) => {
      equityChartRef.current = chart
      bindSync()
    },
    [bindSync],
  )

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
          <div className="hint">与 K 线共用时间轴。蓝线是策略资金，灰线是同期买入持有。</div>
        </section>
      ) : null}

      <section className="panel">
        <h2>K 线与成交</h2>
        <PriceChart candles={candles} orders={orders} onReady={onPriceReady} />
        <div className="hint">
          滚轮缩放，拖动平移。
          {equity.length > 0 ? '资金曲线和 K 线的时间轴会一起变化。' : ''}
          绿色标记买入，橙色标记卖出。
        </div>
      </section>
    </>
  )
}
