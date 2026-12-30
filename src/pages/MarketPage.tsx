import { useEffect, useMemo, useState } from 'react'
import { fetchKlines, fetchQuote, fetchSymbols } from '../api'
import { PriceChart } from '../components/PriceChart'
import { formatNumber, formatPct, signedClass } from '../format'
import { defaultRange, PERIODS, quotePollMs } from '../marketTime'
import type { Candle, Quote, SymbolInfo } from '../types'

export function MarketPage() {
  const [symbols, setSymbols] = useState<SymbolInfo[]>([])
  const [source, setSource] = useState('ALL')
  const [symbol, setSymbol] = useState('QQQUSD')
  const [period, setPeriod] = useState('1d')
  const [quote, setQuote] = useState<Quote | null>(null)
  const [candles, setCandles] = useState<Candle[]>([])
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const range = useMemo(() => defaultRange(period), [period])
  const visibleSymbols = symbols.filter((item) => source === 'ALL' || item.source === source)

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
    setLoading(true)
    Promise.all([fetchQuote(symbol), fetchKlines(symbol, period, range.start, range.end)])
      .then(([nextQuote, klines]) => {
        if (cancelled) {
          return
        }
        setQuote(nextQuote)
        setCandles(klines.candles)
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
  }, [symbol, period, range.start, range.end])

  useEffect(() => {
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
      timer = window.setInterval(tick, quotePollMs(quote?.source ?? visibleSymbols.find((item) => item.symbol === symbol)?.source))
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
  }, [symbol, quote?.source, visibleSymbols])

  useEffect(() => {
    let timer = 0
    const tick = () => {
      if (document.visibilityState !== 'visible') {
        return
      }
      fetchKlines(symbol, period, range.start, range.end)
        .then((klines) => {
          setCandles(klines.candles)
        })
        .catch(() => {
          // Keep the last successful candles while polling.
        })
    }
    timer = window.setInterval(tick, 15000)
    return () => {
      window.clearInterval(timer)
    }
  }, [symbol, period, range.start, range.end])

  return (
    <div className="page">
      <div className="topbar">
        <div>
          <h1>行情</h1>
          <div className="sub">选择交易对后加载 Futu 或 Binance 行情。</div>
        </div>
      </div>

      <div className="toolbar">
        <label>
          来源
          <select value={source} onChange={(event) => setSource(event.target.value)}>
            <option value="ALL">全部</option>
            <option value="FUTU">Futu</option>
            <option value="BINANCE">Binance</option>
          </select>
        </label>
        <label>
          交易对
          <select value={symbol} onChange={(event) => setSymbol(event.target.value)}>
            {visibleSymbols.map((item) => (
              <option key={item.symbol} value={item.symbol}>
                {item.symbol}
              </option>
            ))}
          </select>
        </label>
        <div className="period-group">
          {PERIODS.map((item) => (
            <button
              key={item}
              type="button"
              className={item === period ? 'period active' : 'period'}
              onClick={() => setPeriod(item)}
            >
              {item}
            </button>
          ))}
        </div>
      </div>

      {error ? <div className="status">{error}</div> : null}
      {loading ? <div className="status">正在加载行情...</div> : null}

      {quote ? (
        <div className="cards">
          <QuoteCard label="最新价" value={formatNumber(quote.last)} className={signedClass(quote.change)} />
          <QuoteCard
            label="涨跌"
            value={`${formatNumber(quote.change)} · ${formatPct(quote.changePct)}`}
            className={signedClass(quote.change)}
          />
          <QuoteCard label="开盘" value={formatNumber(quote.open)} />
          <QuoteCard label="最高" value={formatNumber(quote.high)} />
          <QuoteCard label="最低" value={formatNumber(quote.low)} />
          <QuoteCard label="昨收" value={formatNumber(quote.prevClose)} />
          <QuoteCard label="来源" value={quote.source} />
          <QuoteCard label="更新" value={quote.stale ? '延迟' : new Date(quote.ts).toLocaleTimeString()} />
        </div>
      ) : null}

      <section className="panel">
        <h2>
          {symbol} · {period}
        </h2>
        {candles.length === 0 && !loading ? (
          <div className="empty">无数据</div>
        ) : (
          <PriceChart candles={candles} orders={[]} fitToken={`${symbol}-${period}-${range.start}-${range.end}`} />
        )}
      </section>
    </div>
  )
}

function QuoteCard({
  label,
  value,
  className,
}: {
  label: string
  value: string
  className?: string
}) {
  return (
    <div className="card">
      <div className="label">{label}</div>
      <div className={`value ${className ?? ''}`.trim()}>{value}</div>
    </div>
  )
}
