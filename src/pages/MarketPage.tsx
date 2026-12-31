import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { fetchKlines, fetchQuote, fetchSymbols, openMarketStream } from '../api'
import { PriceChart } from '../components/PriceChart'
import { displayPair, displaySymbol, formatNumber, formatPct, priceDigits, signedClass, symbolName } from '../format'
import { useSideMenu } from '../sideMenu'
import { defaultRange, olderRange, PERIOD_LABELS, PERIODS, quotePollMs, utcDayStart } from '../marketTime'
import type { Candle, Quote, SymbolInfo } from '../types'

const OLDER_EMPTY_RETRIES = 12

export function MarketPage() {
  const [symbols, setSymbols] = useState<SymbolInfo[]>([])
  const [source, setSource] = useState('ALL')
  const [symbol, setSymbol] = useState('QQQUSD')
  const [period, setPeriod] = useState('1d')
  const [quote, setQuote] = useState<Quote | null>(null)
  const [candles, setCandles] = useState<Candle[]>([])
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [live, setLive] = useState(false)
  const [loadingOlder, setLoadingOlder] = useState(false)
  const [olderExhausted, setOlderExhausted] = useState(false)
  const [hoverCandle, setHoverCandle] = useState<Candle | null>(null)
  const range = useMemo(() => defaultRange(period), [period])
  const visibleSymbols = symbols.filter((item) => source === 'ALL' || item.source === source)
  const activeSymbol = symbols.find((item) => item.symbol === symbol)

  useSideMenu(
    {
      title: '交易对',
      empty: '暂无交易对',
      items: [
        { key: 'src-ALL', label: '全部', group: '来源', active: source === 'ALL', onClick: () => setSource('ALL') },
        { key: 'src-FUTU', label: '富途', group: '来源', active: source === 'FUTU', onClick: () => setSource('FUTU') },
        {
          key: 'src-BINANCE',
          label: '币安',
          group: '来源',
          active: source === 'BINANCE',
          onClick: () => setSource('BINANCE'),
        },
        ...visibleSymbols.map((item) => ({
          key: item.symbol,
          label: symbolName(item.symbol) ? displaySymbol(item.symbol) : displayPair(item.base, item.quote),
          hint: item.source,
          group: '标的',
          active: item.symbol === symbol,
          onClick: () => setSymbol(item.symbol),
        })),
      ],
    },
    [source, symbol, symbols],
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
        if (items.length > 0 && !items.some((item) => item.symbol === symbol)) {
          setSymbol(items[0].symbol)
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : '无法加载交易对')
        }
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (visibleSymbols.length > 0 && !visibleSymbols.some((item) => item.symbol === symbol)) {
      setSymbol(visibleSymbols[0].symbol)
    }
  }, [symbol, visibleSymbols])

  useEffect(() => {
    let cancelled = false
    historyGenerationRef.current += 1
    historyKeyRef.current = ''
    pendingCandleRef.current = null
    loadingOlderRef.current = false
    olderExhaustedRef.current = false
    setLoading(true)
    setLoadingOlder(false)
    setOlderExhausted(false)
    setHoverCandle(null)
    applyCandles([])
    Promise.all([fetchQuote(symbol), fetchKlines(symbol, period, range.start, range.end)])
      .then(([nextQuote, klines]) => {
        if (cancelled) {
          return
        }
        const pending = pendingCandleRef.current
        setQuote(nextQuote)
        applyCandles(pending ? mergeLiveCandle(klines.candles, pending, period) : klines.candles)
        historyKeyRef.current = historyKey
        pendingCandleRef.current = null
        setError(null)
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : '无法加载行情')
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
  }, [symbol, period, range.start, range.end, historyKey, applyCandles])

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
          setQuote(nextQuote)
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
    const tick = () => {
      if (document.visibilityState !== 'visible') {
        return
      }
      fetchQuote(symbol)
        .then((nextQuote) => {
          setQuote(nextQuote)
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
          quote?.source ?? visibleSymbols.find((item) => item.symbol === symbol)?.source,
          visibleSymbols.find((item) => item.symbol === symbol)?.quote,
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
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [live, symbol, quote?.source, visibleSymbols])

  useEffect(() => {
    if (live) {
      return
    }
    let timer = 0
    const tick = () => {
      if (document.visibilityState !== 'visible') {
        return
      }
      fetchKlines(symbol, period, range.start, range.end)
        .then((klines) => {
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
      window.clearInterval(timer)
    }
  }, [applyCandles, live, symbol, period, range.start, range.end, historyKey])

  const digits = priceDigits(quote?.last)
  const updateLabel =
    quote == null
      ? ''
      : live && !quote.stale
        ? `实时 ${new Date(quote.ts).toLocaleTimeString()}`
        : quote.stale
          ? '延迟'
          : new Date(quote.ts).toLocaleTimeString()
  const activeCandle = hoverCandle ?? candles[candles.length - 1] ?? null
  const activeIndex = activeCandle ? candles.findIndex((candle) => candle.t === activeCandle.t) : -1
  const prevClose = activeIndex > 0 ? candles[activeIndex - 1].close : activeCandle?.open
  const barChange = activeCandle && prevClose ? activeCandle.close - prevClose : null
  const barChangePct = activeCandle && prevClose ? (barChange ?? 0) / prevClose * 100 : null
  const amplitude =
    activeCandle && activeCandle.open ? ((activeCandle.high - activeCandle.low) / activeCandle.open) * 100 : null
  const maValues = [5, 10, 20].map((periodSize) => movingAverageAt(candles, activeIndex, periodSize))

  return (
    <div className="page market-page">
      <section className="market-ticker">
        <div className="market-ticker-main">
          <div className="market-ticker-controls">
            <div className="source-switch" role="group" aria-label="行情来源">
              {[
                ['ALL', '全部'],
                ['FUTU', '富途'],
                ['BINANCE', '币安'],
              ].map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className={source === value ? 'source-chip active' : 'source-chip'}
                  onClick={() => setSource(value)}
                >
                  {label}
                </button>
              ))}
            </div>
            <label className="market-symbol-select">
              <select value={symbol} onChange={(event) => setSymbol(event.target.value)} aria-label="交易对">
                {visibleSymbols.map((item) => (
                  <option key={item.symbol} value={item.symbol}>
                    {symbolName(item.symbol) ? displaySymbol(item.symbol) : displayPair(item.base, item.quote)}
                  </option>
                ))}
              </select>
            </label>
            <div className="market-symbol-label">
              {activeSymbol ? (symbolName(symbol) ? displaySymbol(symbol) : displayPair(activeSymbol.base, activeSymbol.quote)) : symbol}
            </div>
          </div>
          {quote ? (
            <div className="market-last">
              <div className={`market-price ${signedClass(quote.change)}`.trim()}>
                {formatNumber(quote.last, digits)}
              </div>
              <div className={`market-change ${signedClass(quote.change)}`.trim()}>
                {formatNumber(quote.change, digits)} ({formatPct(quote.changePct)})
              </div>
            </div>
          ) : null}
          <div className="market-ticker-stats">
            <QuoteStat label="开盘" value={formatNumber(quote?.open, digits)} />
            <QuoteStat label="最高" value={formatNumber(quote?.high, digits)} />
            <QuoteStat label="最低" value={formatNumber(quote?.low, digits)} />
            <QuoteStat label="昨收" value={formatNumber(quote?.prevClose, digits)} />
          </div>
          <div className="market-kicker">
            <span>{quote?.source ?? '行情'}</span>
            <span className={live && quote && !quote.stale ? 'live-dot' : 'muted'}>{updateLabel || '加载中'}</span>
          </div>
        </div>
      </section>

      {error ? <div className="status">{error}</div> : null}
      {loading ? <div className="status">正在加载行情...</div> : null}

      <section className="market-chart-panel">
        <div className="market-chart-toolbar">
          <div className="period-group" role="group" aria-label="周期">
            {PERIODS.map((item) => (
              <button
                key={item}
                type="button"
                className={item === period ? 'period active' : 'period'}
                onClick={() => setPeriod(item)}
              >
                {PERIOD_LABELS[item]}
              </button>
            ))}
          </div>
        </div>
        {candles.length === 0 && !loading ? (
          <div className="empty">无数据</div>
        ) : (
          <div className="market-chart-stage">
            {activeCandle ? (
              <div className="ohlc-legend">
                <span>{formatCandleTime(activeCandle.t, period)}</span>
                <span>
                  开 <b className={signedClass(activeCandle.close - activeCandle.open)}>{formatNumber(activeCandle.open, digits)}</b>
                </span>
                <span>
                  高 <b className={signedClass(activeCandle.close - activeCandle.open)}>{formatNumber(activeCandle.high, digits)}</b>
                </span>
                <span>
                  低 <b className={signedClass(activeCandle.close - activeCandle.open)}>{formatNumber(activeCandle.low, digits)}</b>
                </span>
                <span>
                  收 <b className={signedClass(activeCandle.close - activeCandle.open)}>{formatNumber(activeCandle.close, digits)}</b>
                </span>
                <span className={signedClass(barChange)}>
                  涨跌 {formatNumber(barChange, digits)} ({formatPct(barChangePct)})
                </span>
                <span>振幅 {formatPct(amplitude)}</span>
              </div>
            ) : null}
            <div className="ma-legend">
              <span className="ma5">MA(5) {formatNumber(maValues[0], digits)}</span>
              <span className="ma10">MA(10) {formatNumber(maValues[1], digits)}</span>
              <span className="ma20">MA(20) {formatNumber(maValues[2], digits)}</span>
            </div>
            {activeCandle ? (
              <div className="volume-legend">VOLUME {formatVolume(activeCandle.volume)}</div>
            ) : null}
            <PriceChart
              key={historyKey}
              candles={candles}
              orders={[]}
              fitToken={historyKey}
              onNeedOlderHistory={loadOlderHistory}
              onHoverCandle={setHoverCandle}
              className="market-chart"
              timeVisible={period !== '1d'}
              precision={digits}
              showVolume
              showMa
            />
          </div>
        )}
        <div className="hint">
          {loadingOlder
            ? '正在加载更早的历史 K 线...'
            : olderExhausted
              ? '已经加载到可查询的最早历史。'
              : live
                ? '历史 K 线由 REST 加载，往回拖动会继续查询更早数据。当前报价和未收盘 K 线由推送更新。'
                : '实时通道断开，正在用 REST 补齐行情。往回拖动会继续查询更早数据。'}
        </div>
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

function QuoteStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="quote-stat">
      <div className="label">{label}</div>
      <div className="value">{value}</div>
    </div>
  )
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
  const stamp = `${date.getFullYear()}/${String(date.getMonth() + 1).padStart(2, '0')}/${String(date.getDate()).padStart(2, '0')}`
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
