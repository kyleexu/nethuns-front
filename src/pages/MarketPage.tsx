import { useLang, t, type MessageKey } from '../i18n'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { fetchIndicatorSeries, fetchIndicators, fetchKlines, fetchQuote, fetchSymbols, openMarketStream } from '../api'
import { replaceSymbolCatalog } from '../symbolCatalog'
import { MarketIndicatorBar } from '../components/MarketIndicatorBar'
import { PriceChart } from '../components/PriceChart'
import { EmptyState, Loading, SymbolSelect } from '../components/ui'
import {
  displaySymbol,
  formatNumber,
  formatPct,
  formatSigned,
  formatSignedPct,
  groupSymbols,
  marketOf,
  priceDigits,
  signedClass,
  symbolParts,
} from '../format'
import { defaultRange, olderRange, periodLabel, quotePollMs, utcDayStart, yyyymmddUtc } from '../marketTime'
import { readPref, writePref } from '../prefs'
import { useCrumbs, useSideMenu } from '../sideMenu'
import type { Candle, IndicatorChart, IndicatorSeries, OrderRow, Quote, SavedIndicator, SymbolInfo } from '../types'

const LEGACY_INDICATORS: Record<string, string[]> = {
  SMA: ['syssma20'],
  EMA: ['sysema20'],
  BOLL: ['sysboll20', 'sysbollupper', 'sysbolllower'],
  RSI: ['sysrsi14'],
  MACD: ['sysmacd', 'sysmacdsignal', 'sysmacdhist'],
  ATR: ['sysatr14'],
}

const OLDER_EMPTY_RETRIES = 12
const NO_ORDERS: OrderRow[] = []

export function MarketPage() {
  useLang()
  const [symbols, setSymbols] = useState<SymbolInfo[]>([])
  const [symbol, setSymbol] = useState(() => readPref('market.symbol', 'QQQUSD'))
  const [period, setPeriod] = useState(() => readPref('market.period', '1d'))
  const [indicators, setIndicators] = useState<string[]>(() =>
    readPref<string[]>('market.indicators', []).flatMap((id) => LEGACY_INDICATORS[id] ?? [id]),
  )
  const [library, setLibrary] = useState<SavedIndicator[]>([])
  const [charts, setCharts] = useState<IndicatorChart[]>([])
  const [quote, setQuote] = useState<Quote | null>(null)
  const [candles, setCandles] = useState<Candle[]>([])
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [live, setLive] = useState(false)
  const [loadingOlder, setLoadingOlder] = useState(false)
  const [olderExhausted, setOlderExhausted] = useState(false)
  const [hoverCandle, setHoverCandle] = useState<Candle | null>(null)
  const [attempt, setAttempt] = useState(0)
  const range = useMemo(() => defaultRange(period), [period])

  useEffect(() => {
    writePref('market.symbol', symbol)
    writePref('market.period', period)
    writePref('market.indicators', indicators)
  }, [symbol, period, indicators])

  useEffect(() => {
    let cancelled = false
    fetchIndicators()
      .then((items) => {
        if (!cancelled) {
          setLibrary(items)
          setIndicators((current) => current.filter((id) => items.some((item) => item.id === id)))
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLibrary([])
        }
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (candles.length === 0 || indicators.length === 0) {
      setCharts([])
      return
    }
    let cancelled = false
    const start = yyyymmddUtc(candles[0].t)
    const end = yyyymmddUtc(candles[candles.length - 1].t)
    const timer = window.setTimeout(() => {
      fetchIndicatorSeries(symbol, period, start, end, indicators)
        .then((items) => {
          if (!cancelled) {
            setCharts(items)
          }
        })
        .catch(() => {
          if (!cancelled) {
            setCharts([])
          }
        })
    }, 200)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [candles, indicators, symbol, period])

  const activeSymbol = symbols.find((item) => item.symbol === symbol)
  const periods = activeSymbol?.periods ?? []
  const periodKey = periods.join(',')
  const market = activeSymbol ? marketOf(activeSymbol) : ''

  useEffect(() => {
    if (!periodKey) {
      return
    }
    const nextPeriods = periodKey.split(',')
    if (!nextPeriods.includes(period)) {
      setPeriod(nextPeriods.includes('1d') ? '1d' : nextPeriods[0])
    }
  }, [period, periodKey])
  useCrumbs([{ label: market ? t(market as MessageKey) : '', group: market }, { label: displaySymbol(symbol) }], [market, symbol])

  useSideMenu(
    {
      title: t('标的'),
      searchable: true,
      empty: symbols.length === 0 && error ? t('标的加载失败') : t('加载中…'),
      items: groupSymbols(symbols).flatMap((group) =>
        group.items.map((item) => {
          const parts = symbolParts(item.symbol, item.displayName)
          return {
            key: item.symbol,
            label: parts.name,
            code: parts.code,
            group: group.market,
            active: item.symbol === symbol,
            onClick: () => setSymbol(item.symbol),
          }
        }),
      ),
    },
    [symbol, symbols, error],
  )
  const historyKey = `${symbol}-${period}-${range.start}-${range.end}`
  const historyKeyRef = useRef('')
  const pendingCandleRef = useRef<Candle | null>(null)
  const candlesRef = useRef<Candle[]>([])
  const loadingOlderRef = useRef(false)
  const olderExhaustedRef = useRef(false)
  const historyGenerationRef = useRef(0)
  const applyCandles = useCallback((updater: Candle[] | ((current: Candle[]) => Candle[])) => {
    const next = typeof updater === 'function' ? updater(candlesRef.current) : updater
    candlesRef.current = next
    setCandles(next)
  }, [])

  useEffect(() => {
    let cancelled = false
    fetchSymbols()
      .then((items) => {
        if (cancelled) {
          return
        }
        setSymbols(items)
        replaceSymbolCatalog(items)
        if (items.length > 0) {
          setSymbol((current) => (items.some((item) => item.symbol === current) ? current : items[0].symbol))
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : t('无法加载标的'))
        }
      })
    return () => {
      cancelled = true
    }
  }, [attempt])

  useEffect(() => {
    let cancelled = false
    historyGenerationRef.current += 1
    historyKeyRef.current = ''
    pendingCandleRef.current = null
    loadingOlderRef.current = false
    olderExhaustedRef.current = false
    setLoading(true)
    setError(null)
    setLoadingOlder(false)
    setOlderExhausted(false)
    setHoverCandle(null)
    setQuote((current) => (current?.symbol === symbol ? current : null))
    applyCandles([])
    fetchQuote(symbol)
      .then((nextQuote) => {
        if (!cancelled) {
          setQuote((current) => (current?.symbol === symbol && current.ts > nextQuote.ts ? current : nextQuote))
        }
      })
      .catch(() => {
        // The chart can still render without a quote.
      })
    fetchKlines(symbol, period, range.start, range.end)
      .then((klines) => {
        if (cancelled) {
          return
        }
        const pending = pendingCandleRef.current
        applyCandles(pending ? mergeLiveCandle(klines.candles, pending, period) : klines.candles)
        historyKeyRef.current = historyKey
        pendingCandleRef.current = null
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : t('无法加载行情'))
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false)
        }
      })
    return () => {
      cancelled = true
    }
  }, [symbol, period, range.start, range.end, historyKey, applyCandles, attempt])

  const loadOlderHistory = useCallback(() => {
    if (loadingOlderRef.current || olderExhaustedRef.current) {
      return
    }
    if (historyKeyRef.current !== historyKey) {
      return
    }
    const current = candlesRef.current
    if (current.length === 0) {
      return
    }
    loadingOlderRef.current = true
    setLoadingOlder(true)
    const generation = historyGenerationRef.current
    const oldest = current[0].t
    void (async () => {
      try {
        let cursor = oldest
        for (let attempt = 0; attempt < OLDER_EMPTY_RETRIES; attempt += 1) {
          const window = olderRange(period, cursor)
          const klines = await fetchKlines(symbol, period, window.start, window.end)
          if (generation !== historyGenerationRef.current) {
            return
          }
          const loadedOldest = candlesRef.current[0]?.t ?? oldest
          const older = klines.candles.filter((candle) => candle.t < loadedOldest)
          if (older.length > 0) {
            applyCandles((existing) => prependOlderCandles(existing, older))
            return
          }
          cursor = utcDayStart(window.start) - 1
        }
        if (generation === historyGenerationRef.current) {
          olderExhaustedRef.current = true
          setOlderExhausted(true)
        }
      } catch {
        // Keep already loaded candles and retry on the next pan.
      } finally {
        if (generation === historyGenerationRef.current) {
          loadingOlderRef.current = false
          setLoadingOlder(false)
        }
      }
    })()
  }, [applyCandles, historyKey, period, symbol])

  useEffect(() => {
    let closed = false
    const stop = openMarketStream(symbol, period, {
      onOpen: () => {
        if (!closed) {
          setLive(true)
        }
      },
      onQuote: (nextQuote) => {
        if (!closed) {
          setQuote((current) => (current?.symbol === nextQuote.symbol && current.ts > nextQuote.ts ? current : nextQuote))
          setLive(true)
        }
      },
      onKline: (candle) => {
        if (closed) {
          return
        }
        if (historyKeyRef.current !== historyKey) {
          pendingCandleRef.current = candle
          return
        }
        applyCandles((current) => mergeLiveCandle(current, candle, period))
      },
      onError: () => {
        if (!closed) {
          setLive(false)
        }
      },
    })
    return () => {
      closed = true
      stop()
      setLive(false)
    }
  }, [applyCandles, symbol, period, historyKey])

  useEffect(() => {
    if (live) {
      return
    }
    let timer = 0
    let cancelled = false
    const tick = () => {
      if (document.visibilityState !== 'visible') {
        return
      }
      fetchQuote(symbol)
        .then((nextQuote) => {
          if (!cancelled) {
            setQuote(nextQuote)
          }
        })
        .catch(() => {
          // Keep the last successful quote while polling.
        })
    }
    const arm = () => {
      window.clearInterval(timer)
      timer = window.setInterval(
        tick,
        quotePollMs(
          quote?.source ?? symbols.find((item) => item.symbol === symbol)?.source,
          symbols.find((item) => item.symbol === symbol)?.quote,
        ),
      )
    }
    arm()
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        tick()
        arm()
      }
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      cancelled = true
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [live, symbol, quote?.source, symbols])

  useEffect(() => {
    if (live) {
      return
    }
    let timer = 0
    let cancelled = false
    const tick = () => {
      if (document.visibilityState !== 'visible') {
        return
      }
      fetchKlines(symbol, period, range.start, range.end)
        .then((klines) => {
          if (cancelled) {
            return
          }
          setError(null)
          const pending = pendingCandleRef.current
          applyCandles((current) => {
            const merged = mergeRecentCandles(current, klines.candles)
            return pending ? mergeLiveCandle(merged, pending, period) : merged
          })
          historyKeyRef.current = historyKey
        })
        .catch(() => {
          // Keep the last successful candles while polling.
        })
    }
    timer = window.setInterval(tick, 15000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [applyCandles, live, symbol, period, range.start, range.end, historyKey])

  const digits = priceDigits(quote?.last ?? candles[candles.length - 1]?.close)
  const quoteTime = quote ? new Date(quote.ts).toLocaleTimeString('zh-CN', { hour12: false }) : ''
  const isLive = live && quote != null && !quote.stale
  const statusLabel = quote == null ? '' : quote.stale ? t('延迟') : live ? t('实时') : t('定时刷新')
  const activeCandle = hoverCandle ?? candles[candles.length - 1] ?? null
  const activeIndex = activeCandle ? candles.findIndex((candle) => candle.t === activeCandle.t) : -1
  const prevClose = activeIndex > 0 ? candles[activeIndex - 1].close : activeCandle?.open
  const barChange = activeCandle && prevClose ? activeCandle.close - prevClose : null
  const barChangePct = activeCandle && prevClose ? ((barChange ?? 0) / prevClose) * 100 : null
  const amplitude =
    activeCandle && activeCandle.open ? ((activeCandle.high - activeCandle.low) / activeCandle.open) * 100 : null
  const maValues = [5, 10, 20].map((periodSize) => movingAverageAt(candles, activeIndex, periodSize))
  const barClass = activeCandle ? signedClass(activeCandle.close - activeCandle.open) : ''
  const overlays = charts.filter((item) => item.overlay).flatMap((item) => item.lines)
  const panes = charts.filter((item) => !item.overlay).map((item) => item.lines)
  const overlayValue = (item: IndicatorSeries) => {
    const point = activeCandle ? item.values.find((value) => value.t === activeCandle.t) : item.values[item.values.length - 1]
    return point?.v
  }

  return (
    <div className="market-page">
      <section className="market-ticker">
        <div className="market-symbol-label">{displaySymbol(symbol)}</div>
        <SymbolSelect
          className="market-symbol-select"
          symbols={symbols}
          value={symbol}
          onChange={setSymbol}
        />
        <div className={`market-last ${signedClass(quote?.change)}`.trim()}>
          <div className="market-price">{formatNumber(quote?.last, digits)}</div>
          {quote ? (
            <div className="market-change">
              {formatSigned(quote.change, digits)} ({formatSignedPct(quote.changePct)})
            </div>
          ) : null}
        </div>
        <div className="market-periods">
          <div className="segmented plain" role="group" aria-label={t('周期')}>
            {periods.map((item) => (
              <button
                key={item}
                type="button"
                className={item === period ? 'active' : ''}
                aria-pressed={item === period}
                onClick={() => setPeriod(item)}
              >
                {periodLabel(item)}
              </button>
            ))}
          </div>
        </div>
        {quote ? (
          <div className="market-status" title={t('更新于 {0}', quoteTime)}>
            <span className={isLive ? 'live-dot' : ''}>{statusLabel}</span>
            <span>{quoteTime}</span>
          </div>
        ) : null}
      </section>

      <section className="market-chart-panel">
        {candles.length === 0 && !loading ? (
          <EmptyState
            action={
              <button type="button" className="btn" onClick={() => setAttempt((value) => value + 1)}>
                {t('重新加载')}
              </button>
            }
          >
            {error ?? t('这段时间没有 K 线数据')}
          </EmptyState>
        ) : (
          <div className="market-chart-stage" style={{ ['--market-extra-panes' as string]: String(panes.length) }}>
            {loading ? <Loading /> : null}
            {loadingOlder || olderExhausted ? (
              <span className="market-chart-note" role="status">
                {loadingOlder ? t('正在加载更早的 K 线…') : t('已到最早的 K 线')}
              </span>
            ) : null}
            <div className="chart-legend">
              {activeCandle ? (
                <>
                  <div className="legend-row">
                    <span>{formatCandleTime(activeCandle.t, period)}</span>
                    <span>{t('开')} <b className={barClass}>{formatNumber(activeCandle.open, digits)}</b></span>
                    <span>{t('高')} <b className={barClass}>{formatNumber(activeCandle.high, digits)}</b></span>
                    <span>{t('低')} <b className={barClass}>{formatNumber(activeCandle.low, digits)}</b></span>
                    <span>{t('收')} <b className={barClass}>{formatNumber(activeCandle.close, digits)}</b></span>
                    <span>
                      {t('涨跌')} <b className={signedClass(barChange)}>{formatSigned(barChange, digits)} ({formatSignedPct(barChangePct)})</b>
                    </span>
                    <span>{t('振幅')} <b>{formatPct(amplitude)}</b></span>
                  </div>
                  <div className="legend-row">
                    <span className="ma5">MA5 {formatNumber(maValues[0], digits)}</span>
                    <span className="ma10">MA10 {formatNumber(maValues[1], digits)}</span>
                    <span className="ma20">MA20 {formatNumber(maValues[2], digits)}</span>
                    {overlays.map((item) => (
                      <span key={item.name}>
                        {item.name} {formatNumber(overlayValue(item), digits)}
                      </span>
                    ))}
                  </div>
                </>
              ) : null}
            </div>
            <PriceChart
              key={historyKey}
              candles={candles}
              orders={NO_ORDERS}
              fitToken={historyKey}
              onNeedOlderHistory={loadOlderHistory}
              onHoverCandle={setHoverCandle}
              className="market-chart"
              timeVisible={period !== '1d'}
              precision={digits}
              showVolume
              showMa
              overlays={overlays}
              panes={panes}
              paneBar={<MarketIndicatorBar library={library} selected={indicators} onChange={setIndicators} />}
              volumeBar={activeCandle ? <>{t('成交量')} {formatVolume(activeCandle.volume)}</> : null}
            />
          </div>
        )}
      </section>
    </div>
  )
}

function prependOlderCandles(current: Candle[], older: Candle[]): Candle[] {
  if (current.length === 0) {
    return older
  }
  const oldest = current[0].t
  const seen = new Set(current.map((candle) => candle.t))
  const unique = older
    .filter((candle) => candle.t < oldest && !seen.has(candle.t))
    .sort((left, right) => left.t - right.t)
  return unique.length === 0 ? current : [...unique, ...current]
}

function mergeRecentCandles(current: Candle[], recent: Candle[]): Candle[] {
  if (current.length === 0) {
    return recent
  }
  if (recent.length === 0) {
    return current
  }
  const byTime = new Map(current.map((candle) => [candle.t, candle]))
  for (const candle of recent) {
    byTime.set(candle.t, candle)
  }
  return [...byTime.values()].sort((left, right) => left.t - right.t)
}

function mergeLiveCandle(candles: Candle[], next: Candle, period: string): Candle[] {
  if (candles.length === 0) {
    return candles
  }
  const last = candles[candles.length - 1]
  if (next.t === last.t || (period === '1d' && sameUtcDay(next.t, last.t))) {
    return [...candles.slice(0, -1), { ...next, t: last.t, date: last.date }]
  }
  if (next.t > last.t) {
    return [...candles, next]
  }
  return candles
}

function sameUtcDay(left: number, right: number): boolean {
  return Math.floor(left / 86_400_000) === Math.floor(right / 86_400_000)
}

function movingAverageAt(candles: Candle[], index: number, period: number): number | null {
  if (index < period - 1 || index >= candles.length) {
    return null
  }
  let sum = 0
  for (let i = index - period + 1; i <= index; i += 1) {
    sum += candles[i].close
  }
  return sum / period
}

function formatCandleTime(timestamp: number, period: string): string {
  const date = new Date(timestamp)
  const stamp = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  if (period === '1d') {
    return stamp
  }
  return `${stamp} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

function formatVolume(value: number): string {
  if (value >= 1_000_000_000) {
    return `${(value / 1_000_000_000).toFixed(2)}B`
  }
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(2)}M`
  }
  if (value >= 1_000) {
    return `${(value / 1_000).toFixed(2)}K`
  }
  return formatNumber(value, value >= 1 ? 2 : 4)
}
