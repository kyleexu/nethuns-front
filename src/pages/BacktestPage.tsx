import { useLang, t, type MessageKey } from '../i18n'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { fetchBacktest, fetchStrategies, fetchSymbols, submitBacktest } from '../api'
import { Select } from '../components/Select'
import { EmptyState, ErrorNotice, Loading, SymbolSelect } from '../components/ui'
import { periodLabel, PERIODS, recentRange, toApiDate } from '../marketTime'
import { readPref, writePref } from '../prefs'
import { useCrumbs, useSideMenu } from '../sideMenu'
import { riskSummary, ruleSummary, strategySummary } from '../strategyDraft'
import type { BacktestJob, SavedStrategy, SymbolInfo } from '../types'

type FormState = { strategyId: string; symbol: string; period: string; start: string; end: string }

const RANGE_PRESETS: Record<string, [MessageKey, number][]> = {
  '1m': [['1天', 1]],
  '15m': [['3天', 3], ['7天', 7], ['10天', 10]],
  '30m': [['7天', 7], ['14天', 14], ['20天', 20]],
  '1h': [['7天', 7], ['14天', 14], ['30天', 30]],
  '4h': [['1个月', 30], ['3个月', 90], ['5个月', 150]],
  '1d': [['6个月', 182], ['1年', 365], ['2年', 730]],
}

const BARS_PER_DAY: Record<string, number> = { '1m': 1440, '15m': 96, '30m': 48, '1h': 24, '4h': 6, '1d': 1 }

function rangeLabel(label: MessageKey): string {
  return t('近{0}', t(label))
}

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
  useLang()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const requested = params.get('strategy')
  const [symbols, setSymbols] = useState<SymbolInfo[]>([])
  const [strategies, setStrategies] = useState<SavedStrategy[]>([])
  const [form, setForm] = useState<FormState>(() => {
    const saved = { ...defaultForm(), ...readPref<Partial<FormState>>('backtest.form', {}) }
    return requested ? { ...saved, strategyId: requested } : saved
  })
  const [job, setJob] = useState<BacktestJob | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const selected = strategies.find((item) => item.id === form.strategyId) ?? strategies[0] ?? null
  const activeId = job && isActive(job) ? job.id : ''
  const busy = submitting || !!activeId

  const patch = (next: Partial<FormState>) => setForm((current) => ({ ...current, ...next }))

  useCrumbs([{ label: selected?.name ?? '' }], [selected?.name])

  useSideMenu(
    {
      title: t('策略列表'),
      actionLabel: t('管理'),
      actionTo: '/strategies',
      empty: loading ? t('加载中…') : t('还没有策略'),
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
    Promise.all([fetchSymbols(), fetchStrategies()])
      .then(([nextSymbols, nextStrategies]) => {
        if (cancelled) {
          return
        }
        setSymbols(nextSymbols)
        setStrategies(nextStrategies)
        setLoadError(null)
        setForm((current) =>
          nextSymbols.length > 0 && !nextSymbols.some((item) => item.symbol === current.symbol)
            ? { ...current, symbol: nextSymbols[0].symbol }
            : current,
        )
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setLoadError(errorText(err, t('无法加载回测数据')))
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

  useEffect(() => {
    if (!activeId) {
      return
    }
    let cancelled = false
    const timer = window.setInterval(() => {
      fetchBacktest(activeId)
        .then((next) => {
          if (cancelled || isActive(next)) {
            return
          }
          cancelled = true
          setJob(next)
          if (next.status === 'SUCCEEDED' && next.reportId) {
            navigate(`/reports/${next.reportId}`)
          } else {
            setError(next.error ? t('回测失败：{0}', next.error) : t('回测失败，请重试'))
          }
        })
        .catch(() => {
          // Try again on the next tick.
        })
    }, 800)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [activeId, navigate])

  const days = Math.round((Date.parse(form.end) - Date.parse(form.start)) / 86_400_000)
  const rangeError = !form.start || !form.end ? t('请选择起止日期') : days <= 0 ? t('结束日期需要晚于开始日期') : ''
  const source = symbols.find((item) => item.symbol === form.symbol)?.source
  const tooLong = !rangeError && source === 'BINANCE' && days * (BARS_PER_DAY[form.period] ?? 1) > 1000
  const presets = RANGE_PRESETS[form.period] ?? RANGE_PRESETS['1d']

  function changePeriod(period: string) {
    const options = RANGE_PRESETS[period] ?? RANGE_PRESETS['1d']
    const limit = options[options.length - 1][1]
    const outOfRange = period !== '1d' ? !(days <= limit) : !(days >= options[0][1])
    patch(outOfRange ? { period, ...recentRange(options[Math.min(1, options.length - 1)][1]) } : { period })
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!selected || rangeError || busy) {
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      const next = await submitBacktest({
        strategyId: selected.id,
        symbol: form.symbol,
        period: form.period,
        startDate: toApiDate(form.start),
        endDate: toApiDate(form.end),
      })
      writePref('backtest.form', { ...form, strategyId: selected.id })
      setJob(next)
    } catch (err: unknown) {
      setError(errorText(err, t('提交回测失败')))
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
        <h1 className={selected ? 'desktop-only' : ''}>{selected ? selected.name : t('回测')}</h1>
        {selected ? (
          <Select
            className="mobile-only"
            label={t('策略')}
            value={selected.id}
            options={strategies.map((item) => ({ value: item.id, label: item.name }))}
            onChange={(strategyId) => patch({ strategyId })}
          />
        ) : null}
      </div>

      {selected ? (
        <form onSubmit={onSubmit}>
          <dl className="rules">
            <div>
              <dt><i className="dot buy" />{t('买入')}</dt>
              <dd>{ruleSummary(selected.entry, selected.indicators)}</dd>
            </div>
            <div>
              <dt><i className="dot sell" />{t('卖出')}</dt>
              <dd>{ruleSummary(selected.exit, selected.indicators)}</dd>
            </div>
            {selected.stopLossPct != null || selected.takeProfitPct != null ? (
              <div>
                <dt><i className="dot" />{t('风控')}</dt>
                <dd>
                  {riskSummary(selected)}
                </dd>
              </div>
            ) : null}
          </dl>

          <div className="backtest-form">
            <div className="field symbol-field">
              <span>{t('标的')}</span>
              <SymbolSelect symbols={symbols} value={form.symbol} onChange={(symbol) => patch({ symbol })} />
            </div>
            <div className="field">
              <span>{t('周期')}</span>
              <Select
                label={t('周期')}
                value={form.period}
                options={PERIODS.map((item) => ({ value: item, label: periodLabel(item) }))}
                onChange={changePeriod}
              />
            </div>
            <div className="field range-field">
              <span>{t('时间范围')}</span>
              <div className="range-inputs">
                <input
                  type="date"
                  aria-label={t('开始日期')}
                  value={form.start}
                  max={form.end}
                  onChange={(event) => patch({ start: event.target.value })}
                />
                <span className="muted">{t('至')}</span>
                <input
                  type="date"
                  aria-label={t('结束日期')}
                  value={form.end}
                  min={form.start}
                  onChange={(event) => patch({ end: event.target.value })}
                />
              </div>
            </div>
            <div className="segmented plain presets" role="group" aria-label={t('快捷时间范围')}>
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
                    {rangeLabel(label)}
                  </button>
                )
              })}
            </div>
            <button type="submit" className="btn primary" disabled={busy || !!rangeError}>
              {busy ? t('回测中…') : t('开始回测')}
            </button>
          </div>
          {rangeError ? <div className="form-hint neg">{rangeError}</div> : null}
          {tooLong ? (
            <div className="form-hint warn">{t('币安单次最多取 1000 根 K 线，超出的后半段不会参与回测。')}</div>
          ) : null}
          {activeId ? (
            <div className="form-hint muted" role="status">
              {t('正在回测，完成后会自动打开报告。')}
            </div>
          ) : null}
          {error ? <ErrorNotice message={error} /> : null}
        </form>
      ) : (
        <EmptyState
          action={
            <Link className="btn primary" to="/strategies/new">
              {t('创建策略')}
            </Link>
          }
        >
          {t('先创建一条策略，再来回测')}
        </EmptyState>
      )}

    </div>
  )
}
