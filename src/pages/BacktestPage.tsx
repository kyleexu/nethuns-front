import { useEffect, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { fetchBacktest, fetchBacktests, fetchReports, fetchStrategies, fetchSymbols, submitBacktest } from '../api'
import { EmptyState, ErrorNotice, Loading, SymbolOptions } from '../components/ui'
import { displaySymbol, formatDate, formatRange, formatSignedPct, signedClass } from '../format'
import { PERIOD_LABELS, PERIODS, periodLabel, recentRange, toApiDate } from '../marketTime'
import { readPref, writePref } from '../prefs'
import { useCrumbs, useSideMenu } from '../sideMenu'
import { ruleSummary, strategySummary } from '../strategyDraft'
import type { BacktestJob, SavedStrategy, SymbolInfo } from '../types'

type FormState = { strategyId: string; symbol: string; period: string; start: string; end: string }

const RANGE_PRESETS: Record<string, [string, number][]> = {
  '1m': [['1天', 1]],
  '15m': [['3天', 3], ['7天', 7], ['10天', 10]],
  '30m': [['7天', 7], ['14天', 14], ['20天', 20]],
  '1h': [['7天', 7], ['14天', 14], ['30天', 30]],
  '4h': [['1个月', 30], ['3个月', 90], ['5个月', 150]],
  '1d': [['6个月', 182], ['1年', 365], ['2年', 730]],
}

const BARS_PER_DAY: Record<string, number> = { '1m': 1440, '15m': 96, '30m': 48, '1h': 24, '4h': 6, '1d': 1 }

function defaultForm(): FormState {
  return { strategyId: '', symbol: 'QQQUSD', period: '1d', ...recentRange(365) }
}

function isActive(job: BacktestJob) {
  return job.status === 'QUEUED' || job.status === 'RUNNING'
}

function errorText(err: unknown, fallback: string) {
  return err instanceof Error ? err.message : fallback
}

export function BacktestPage() {
  const [params] = useSearchParams()
  const requested = params.get('strategy')
  const [symbols, setSymbols] = useState<SymbolInfo[]>([])
  const [strategies, setStrategies] = useState<SavedStrategy[]>([])
  const [form, setForm] = useState<FormState>(() => {
    const saved = { ...defaultForm(), ...readPref<Partial<FormState>>('backtest.form', {}) }
    return requested ? { ...saved, strategyId: requested } : saved
  })
  const [jobs, setJobs] = useState<BacktestJob[]>([])
  const [returns, setReturns] = useState<Record<string, number | null>>({})
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const selected = strategies.find((item) => item.id === form.strategyId) ?? strategies[0] ?? null
  const activeIds = jobs.filter(isActive).map((job) => job.id).join(',')

  const patch = (next: Partial<FormState>) => setForm((current) => ({ ...current, ...next }))

  useCrumbs([{ label: selected?.name ?? '' }], [selected?.name])

  useSideMenu(
    {
      title: '策略',
      actionLabel: '管理',
      actionTo: '/strategies',
      empty: loading ? '加载中…' : '还没有策略',
      items: strategies.map((item) => ({
        key: item.id,
        label: item.name,
        hint: strategySummary(item),
        active: item.id === selected?.id,
        onClick: () => patch({ strategyId: item.id }),
      })),
    },
    [strategies, selected?.id, loading],
  )

  useEffect(() => {
    let cancelled = false
    Promise.all([fetchSymbols(), fetchStrategies(), fetchBacktests()])
      .then(([nextSymbols, nextStrategies, nextJobs]) => {
        if (cancelled) {
          return
        }
        setSymbols(nextSymbols)
        setStrategies(nextStrategies)
        setJobs(nextJobs)
        setLoadError(null)
        setForm((current) =>
          nextSymbols.length > 0 && !nextSymbols.some((item) => item.symbol === current.symbol)
            ? { ...current, symbol: nextSymbols[0].symbol }
            : current,
        )
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setLoadError(errorText(err, '无法加载回测数据'))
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
  }, [attempt])

  const finished = jobs.filter((job) => job.reportId).length
  useEffect(() => {
    if (finished === 0) {
      return
    }
    fetchReports()
      .then((items) => setReturns(Object.fromEntries(items.map((item) => [item.id, item.returnPct]))))
      .catch(() => {
        // Returns are supplementary here.
      })
  }, [finished])

  useEffect(() => {
    if (!activeIds) {
      return
    }
    let cancelled = false
    const timer = window.setInterval(() => {
      for (const id of activeIds.split(',')) {
        fetchBacktest(id)
          .then((job) => {
            if (!cancelled) {
              setJobs((current) => current.map((item) => (item.id === job.id ? job : item)))
            }
          })
          .catch(() => {
            // Try again on the next tick.
          })
      }
    }, 1000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [activeIds])

  const days = Math.round((Date.parse(form.end) - Date.parse(form.start)) / 86_400_000)
  const rangeError = !form.start || !form.end ? '请选择起止日期' : days <= 0 ? '结束日期需要晚于开始日期' : ''
  const source = symbols.find((item) => item.symbol === form.symbol)?.source
  const tooLong = !rangeError && source === 'BINANCE' && days * (BARS_PER_DAY[form.period] ?? 1) > 1000
  const presets = RANGE_PRESETS[form.period] ?? RANGE_PRESETS['1d']

  function changePeriod(period: string) {
    const options = RANGE_PRESETS[period] ?? RANGE_PRESETS['1d']
    const limit = options[options.length - 1][1]
    const outOfRange = period !== '1d' ? !(days <= limit) : days < 90
    patch(outOfRange ? { period, ...recentRange(options[Math.min(1, options.length - 1)][1]) } : { period })
  }

  function reuse(job: BacktestJob) {
    let strategyId = form.strategyId
    try {
      const parsed = JSON.parse(job.paramsJson ?? '{}') as { strategyId?: string }
      if (parsed.strategyId && strategies.some((item) => item.id === parsed.strategyId)) {
        strategyId = parsed.strategyId
      }
    } catch {
      // Keep the current strategy.
    }
    setForm({
      strategyId,
      symbol: job.symbol,
      period: job.period,
      start: formatDate(job.startDate),
      end: formatDate(job.endDate),
    })
    setError(null)
    document.querySelector('.shell-main')?.scrollTo({ top: 0, behavior: 'smooth' })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!selected || rangeError) {
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      const job = await submitBacktest({
        strategyId: selected.id,
        symbol: form.symbol,
        period: form.period,
        startDate: toApiDate(form.start),
        endDate: toApiDate(form.end),
      })
      writePref('backtest.form', { ...form, strategyId: selected.id })
      setJobs((current) => [job, ...current.filter((item) => item.id !== job.id)])
    } catch (err: unknown) {
      setError(errorText(err, '提交回测失败'))
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <div className="page">
        <Loading />
      </div>
    )
  }
  if (loadError) {
    return (
      <div className="page">
        <ErrorNotice
          message={loadError}
          onRetry={() => {
            setLoading(true)
            setAttempt((value) => value + 1)
          }}
        />
      </div>
    )
  }

  return (
    <div className="page">
      <div className="page-head">
        <h1 className={selected ? 'desktop-only' : ''}>{selected ? selected.name : '回测'}</h1>
        {selected ? (
          <select
            className="mobile-only"
            aria-label="策略"
            value={selected.id}
            onChange={(event) => patch({ strategyId: event.target.value })}
          >
            {strategies.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        ) : null}
      </div>

      {selected ? (
        <form onSubmit={onSubmit}>
          <dl className="rules">
            <div>
              <dt><i className="dot buy" />买入</dt>
              <dd>{ruleSummary(selected.entry, selected.indicators)}</dd>
            </div>
            <div>
              <dt><i className="dot sell" />卖出</dt>
              <dd>{ruleSummary(selected.exit, selected.indicators)}</dd>
            </div>
            {selected.stopLossPct != null || selected.takeProfitPct != null ? (
              <div>
                <dt><i className="dot" />风控</dt>
                <dd>
                  {[
                    selected.stopLossPct != null ? `止损 ${selected.stopLossPct}%` : '',
                    selected.takeProfitPct != null ? `止盈 ${selected.takeProfitPct}%` : '',
                  ]
                    .filter(Boolean)
                    .join('，')}
                </dd>
              </div>
            ) : null}
          </dl>

          <div className="backtest-form">
            <label className="field">
              <span>标的</span>
              <select value={form.symbol} onChange={(event) => patch({ symbol: event.target.value })}>
                <SymbolOptions symbols={symbols} />
              </select>
            </label>
            <label className="field">
              <span>周期</span>
              <select value={form.period} onChange={(event) => changePeriod(event.target.value)}>
                {PERIODS.map((item) => (
                  <option key={item} value={item}>
                    {PERIOD_LABELS[item]}
                  </option>
                ))}
              </select>
            </label>
            <div className="field range-field">
              <span>时间范围</span>
              <div className="range-inputs">
                <input
                  type="date"
                  aria-label="开始日期"
                  value={form.start}
                  max={form.end}
                  onChange={(event) => patch({ start: event.target.value })}
                />
                <span className="muted">至</span>
                <input
                  type="date"
                  aria-label="结束日期"
                  value={form.end}
                  min={form.start}
                  onChange={(event) => patch({ end: event.target.value })}
                />
              </div>
            </div>
            <div className="segmented plain presets" role="group" aria-label="快捷时间范围">
              {presets.map(([label, length]) => {
                const range = recentRange(length)
                const active = range.start === form.start && range.end === form.end
                return (
                  <button
                    key={label}
                    type="button"
                    className={active ? 'active' : ''}
                    aria-pressed={active}
                    onClick={() => patch(range)}
                  >
                    近{label}
                  </button>
                )
              })}
            </div>
            <button type="submit" className="btn primary" disabled={submitting || !!rangeError}>
              {submitting ? '提交中…' : '开始回测'}
            </button>
          </div>
          {rangeError ? <div className="form-hint neg">{rangeError}</div> : null}
          {tooLong ? (
            <div className="form-hint warn">币安单次最多取 1000 根 K 线，超出的后半段不会参与回测。</div>
          ) : null}
          {error ? <ErrorNotice message={error} /> : null}
        </form>
      ) : (
        <EmptyState
          action={
            <Link className="btn primary" to="/strategies/new">
              创建策略
            </Link>
          }
        >
          先创建一条策略，再来回测
        </EmptyState>
      )}

      <section className="section">
        <div className="section-head">
          <h2>回测记录</h2>
        </div>
        {jobs.length === 0 ? (
          <EmptyState>还没有回测记录</EmptyState>
        ) : (
          <div className="table-scroll">
            <table className="stack">
              <thead>
                <tr>
                  <th>标的</th>
                  <th>策略</th>
                  <th>周期</th>
                  <th>时间范围</th>
                  <th className="right">收益率</th>
                  <th className="right" aria-label="操作" />
                </tr>
              </thead>
              <tbody>
                {jobs.map((job) => {
                  const value = job.reportId ? returns[job.reportId] : null
                  return (
                    <tr key={job.id}>
                      <td className="strong">{displaySymbol(job.symbol)}</td>
                      <td>{job.strategy}</td>
                      <td>{periodLabel(job.period)}</td>
                      <td className="muted">{formatRange(job.startDate, job.endDate)}</td>
                      <td className={`right ${signedClass(value)}`}>
                        {job.status === 'SUCCEEDED' ? (
                          formatSignedPct(value)
                        ) : job.status === 'FAILED' ? (
                          <span className="neg" title={job.error ?? ''}>
                            失败{job.error ? `：${job.error}` : ''}
                          </span>
                        ) : (
                          <span className="muted">{job.status === 'QUEUED' ? '排队中…' : '运行中…'}</span>
                        )}
                      </td>
                      <td className="right row-actions">
                        <button type="button" className="link-btn muted" onClick={() => reuse(job)}>
                          复用
                        </button>
                        {job.reportId ? <Link to={`/reports/${job.reportId}`}>查看报告</Link> : null}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
