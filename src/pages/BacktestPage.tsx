import { useLang, t, type MessageKey } from '../i18n'
import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { fetchBacktest, fetchFeeTemplates, fetchStrategies, fetchSymbols, submitBacktest } from '../api'
import { RunCapitalFields } from '../components/RunCapitalFields'
import { Select } from '../components/Select'
import { ErrorNotice, Loading, SymbolSelect } from '../components/ui'
import { defaultTemplate, marketOf, templatesForMarket } from '../fee'
import { periodLabel, recentRange, toApiDate } from '../marketTime'
import { readPref, writePref } from '../prefs'
import { useCrumbs } from '../sideMenu'
import { riskSummary, ruleSummary } from '../strategyDraft'
import type { BacktestJob, FeeTemplate, SavedStrategy, SymbolInfo } from '../types'
import { useStrategy } from '../useStrategy'

type FormState = {
  symbol: string
  period: string
  start: string
  end: string
  initialBalance: string
  feeTemplateId: string
}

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
  return { symbol: 'QQQUSD', period: '1d', initialBalance: '10000', feeTemplateId: '', ...recentRange(365) }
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
  const { id = '' } = useParams()
  const [params] = useSearchParams()
  const picking = !id
  const [strategies, setStrategies] = useState<SavedStrategy[]>([])
  const [strategiesLoading, setStrategiesLoading] = useState(picking)
  const [picked, setPicked] = useState(params.get('strategy') ?? '')
  const strategyId = id || picked
  const { strategy, error: strategyError, loading: strategyLoading, retry } = useStrategy(strategyId || undefined)
  const [symbols, setSymbols] = useState<SymbolInfo[]>([])
  const [templates, setTemplates] = useState<FeeTemplate[]>([])
  const [form, setForm] = useState<FormState>(() => ({ ...defaultForm(), ...readPref<Partial<FormState>>('backtest.form', {}) }))
  const [addPct, setAddPct] = useState('100')
  const [job, setJob] = useState<BacktestJob | null>(null)
  const [symbolsLoading, setSymbolsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const activeId = job && isActive(job) ? job.id : ''
  const busy = submitting || !!activeId
  const [feesLoading, setFeesLoading] = useState(true)
  const loading = strategyLoading || symbolsLoading || strategiesLoading || feesLoading

  const patch = (next: Partial<FormState>) => setForm((current) => ({ ...current, ...next }))
  const activeSymbol = symbols.find((item) => item.symbol === form.symbol)
  const periods = activeSymbol?.periods ?? []
  const periodKey = periods.join(',')

  useCrumbs(
    picking
      ? [{ label: t('新建回测') }]
      : strategy
        ? [{ label: strategy.name, to: `/strategies/${strategy.id}` }, { label: t('回测') }]
        : [{ label: t('回测') }],
    [picking, strategy?.id, strategy?.name],
  )

  useEffect(() => {
    if (!strategy) {
      return
    }
    setAddPct(String(strategy.addPct ?? strategy.buyPct ?? 100))
  }, [strategy?.id, strategy?.addPct, strategy?.buyPct])

  useEffect(() => {
    if (!picking) {
      return
    }
    let cancelled = false
    fetchStrategies()
      .then((items) => {
        if (cancelled) {
          return
        }
        setStrategies(items)
        setPicked((current) =>
          current && items.some((item) => item.id === current) ? current : (items[0]?.id ?? ''),
        )
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setLoadError(errorText(err, t('无法加载策略')))
        }
      })
      .finally(() => {
        if (!cancelled) {
          setStrategiesLoading(false)
        }
      })
    return () => {
      cancelled = true
    }
  }, [picking, attempt])

  useEffect(() => {
    let cancelled = false
    Promise.all([fetchSymbols(), fetchFeeTemplates()])
      .then(([nextSymbols, nextTemplates]) => {
        if (cancelled) {
          return
        }
        setSymbols(nextSymbols)
        setTemplates(nextTemplates)
        setLoadError(null)
        setForm((current) => {
          const symbol =
            nextSymbols.length > 0 && !nextSymbols.some((item) => item.symbol === current.symbol)
              ? nextSymbols[0].symbol
              : current.symbol
          const market = marketOf(nextSymbols.find((item) => item.symbol === symbol))
          const selected = nextTemplates.find((item) => item.id === current.feeTemplateId)
          const fallback = defaultTemplate(nextTemplates, market)
          return {
            ...current,
            symbol,
            feeTemplateId: selected && selected.market === market ? selected.id : (fallback?.id ?? ''),
          }
        })
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setLoadError(errorText(err, t('无法加载回测数据')))
        }
      })
      .finally(() => {
        if (!cancelled) {
          setSymbolsLoading(false)
          setFeesLoading(false)
        }
      })
    return () => {
      cancelled = true
    }
  }, [attempt])

  useEffect(() => {
    if (!periodKey) {
      return
    }
    const nextPeriods = periodKey.split(',')
    if (!nextPeriods.includes(form.period)) {
      changePeriod(nextPeriods.includes('1d') ? '1d' : nextPeriods[0])
    }
  }, [form.period, periodKey])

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
            navigate(`/backtests/${next.reportId}`)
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
    if (!strategy || rangeError || busy) {
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      const initialBalance = Number(form.initialBalance)
      if (!Number.isFinite(initialBalance) || initialBalance <= 0) {
        setError(t('初始金额必须大于 0'))
        setSubmitting(false)
        return
      }
      if (!form.feeTemplateId) {
        setError(t('请选择手续费模板'))
        setSubmitting(false)
        return
      }
      const addSize = Number(addPct)
      if (!Number.isInteger(addSize) || addSize < 5 || addSize > 100 || addSize % 5 !== 0) {
        setError(t('{0}需要是 5 到 100 且为 5 的倍数', t('加仓比例')))
        setSubmitting(false)
        return
      }
      const next = await submitBacktest({
        strategyId: strategy.id,
        symbol: form.symbol,
        period: form.period,
        startDate: toApiDate(form.start),
        endDate: toApiDate(form.end),
        initialBalance,
        feeTemplateId: form.feeTemplateId,
        addPct: addSize,
      })
      writePref('backtest.form', form)
      setJob(next)
    } catch (err: unknown) {
      setError(errorText(err, t('提交回测失败')))
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <div className="page narrow">
        <Loading />
      </div>
    )
  }
  if (strategyError || loadError) {
    return (
      <div className="page narrow">
        <ErrorNotice
          message={strategyError ?? loadError ?? t('无法加载回测数据')}
          onRetry={() => {
            retry()
            setSymbolsLoading(true)
            setFeesLoading(true)
            if (picking) {
              setStrategiesLoading(true)
            }
            setAttempt((value) => value + 1)
          }}
        />
      </div>
    )
  }

  return (
    <div className="page narrow">
      <div className="page-head">
        <div>
          <h1>{t('回测')}</h1>
          {strategy ? <div className="sub">{strategy.name}</div> : null}
        </div>
      </div>

      {picking && strategies.length === 0 ? (
        <div className="form-hint muted">{t('先创建一条策略，再来回测')}</div>
      ) : null}
      {strategy || (picking && strategies.length > 0) ? (
        <form onSubmit={onSubmit}>
          <div className="backtest-form">
            {picking ? (
              <div className="field strategy-field">
                <span>{t('策略')}</span>
                <Select
                  label={t('策略')}
                  value={picked}
                  searchable
                  options={strategies.map((item) => ({ value: item.id, label: item.name }))}
                  onChange={setPicked}
                />
              </div>
            ) : null}
            <div className="field symbol-field">
              <span>{t('标的')}</span>
              <SymbolSelect
                symbols={symbols}
                value={form.symbol}
                onChange={(symbol) => {
                  const market = marketOf(symbols.find((item) => item.symbol === symbol))
                  const selected = templates.find((item) => item.id === form.feeTemplateId)
                  const fallback = defaultTemplate(templates, market)
                  patch({
                    symbol,
                    feeTemplateId: selected && selected.market === market ? selected.id : (fallback?.id ?? ''),
                  })
                }}
              />
            </div>
            <div className="field">
              <span>{t('周期')}</span>
              <Select
                label={t('周期')}
                value={form.period}
                options={periods.map((item) => ({ value: item, label: periodLabel(item) }))}
                onChange={changePeriod}
              />
            </div>
            <div className="field range-field">
              <span>{t('时间范围')}</span>
              <div className="range-row">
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
              </div>
            </div>
            <div className="form-break" />
            <RunCapitalFields
              initialBalance={form.initialBalance}
              feeTemplateId={form.feeTemplateId}
              templates={templatesForMarket(templates, marketOf(symbols.find((item) => item.symbol === form.symbol)))}
              onBalance={(initialBalance) => patch({ initialBalance })}
              onTemplate={(feeTemplateId) => patch({ feeTemplateId })}
            />
            <div className="field">
              <span>{t('加仓比例')}</span>
              <input
                className="num"
                type="number"
                min="5"
                max="100"
                step="5"
                aria-label={t('加仓比例')}
                value={addPct}
                onChange={(event) => setAddPct(event.target.value)}
              />
            </div>
            <button type="submit" className="btn primary" disabled={busy || !!rangeError}>
              {busy ? t('回测中…') : t('开始回测')}
            </button>
          </div>
          {strategy ? (
            <dl className="rules">
              <div>
                <dt><i className="dot buy" />{t('买入')}</dt>
                <dd>{ruleSummary(strategy.entry, strategy.indicators)}</dd>
              </div>
              <div>
                <dt><i className="dot sell" />{t('卖出')}</dt>
                <dd>{ruleSummary(strategy.exit, strategy.indicators)}</dd>
              </div>
              <div>
                <dt><i className="dot" />{t('风控')}</dt>
                <dd>
                  {riskSummary({ ...strategy, addPct: Number(addPct) || strategy.addPct || strategy.buyPct || 100 })}
                </dd>
              </div>
            </dl>
          ) : null}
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
      ) : null}
    </div>
  )
}
