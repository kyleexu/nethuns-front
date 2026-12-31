import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { fetchBacktest, fetchBacktests, fetchSymbols, submitBacktest } from '../api'
import { formatDate } from '../format'
import { PERIODS, toApiDate } from '../marketTime'
import type { BacktestJob, IndicatorSpec, RuleSpec, SymbolInfo } from '../types'

type ConditionDraft = {
  type: string
  left: string
  rightKind: 'ref' | 'value'
  rightRef: string
  rightValue: string
}

const INDICATOR_TYPES = ['RSI', 'SMA', 'EMA', 'MACD', 'BOLL', 'ATR', 'PRICE'] as const
const RULE_TYPES = [
  { value: 'crossDown', label: '下穿' },
  { value: 'crossUp', label: '上穿' },
  { value: 'lt', label: '小于' },
  { value: 'gt', label: '大于' },
  { value: 'lte', label: '小于等于' },
  { value: 'gte', label: '大于等于' },
  { value: 'rising', label: '上升' },
  { value: 'falling', label: '下降' },
] as const

export function BacktestPage() {
  const [symbols, setSymbols] = useState<SymbolInfo[]>([])
  const [symbol, setSymbol] = useState('QQQUSD')
  const [period, setPeriod] = useState('1d')
  const [startDate, setStartDate] = useState('2024-01-01')
  const [endDate, setEndDate] = useState('2024-10-01')
  const [indicators, setIndicators] = useState<IndicatorSpec[]>([defaultIndicator('rsi', 'RSI')])
  const [entryOp, setEntryOp] = useState('all')
  const [exitOp, setExitOp] = useState('all')
  const [entry, setEntry] = useState<ConditionDraft[]>([defaultCondition('crossDown', 'rsi', '30')])
  const [exit, setExit] = useState<ConditionDraft[]>([defaultCondition('crossUp', 'rsi', '70')])
  const [stopLossPct, setStopLossPct] = useState('')
  const [takeProfitPct, setTakeProfitPct] = useState('')
  const [jobs, setJobs] = useState<BacktestJob[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const refs = useMemo(() => indicatorRefs(indicators), [indicators])

  useEffect(() => {
    fetchSymbols()
      .then(setSymbols)
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : '无法加载交易对')
      })
    refreshJobs()
  }, [])

  useEffect(() => {
    if (!activeId) {
      return
    }
    let cancelled = false
    const timer = window.setInterval(() => {
      fetchBacktest(activeId)
        .then((job) => {
          if (cancelled) {
            return
          }
          setJobs((current) => [job, ...current.filter((item) => item.id !== job.id)])
          if (job.status === 'SUCCEEDED' || job.status === 'FAILED') {
            setActiveId(null)
          }
        })
        .catch((err: unknown) => {
          if (!cancelled) {
            setError(err instanceof Error ? err.message : '无法查询回测任务')
          }
        })
    }, 1000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [activeId])

  function refreshJobs() {
    fetchBacktests()
      .then((items) => {
        setJobs(items.slice().reverse())
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : '无法加载回测任务')
      })
  }

  function applyPreset(name: 'rsi' | 'sma' | 'macd') {
    if (name === 'rsi') {
      setIndicators([defaultIndicator('rsi', 'RSI')])
      setEntry([defaultCondition('crossDown', 'rsi', '30')])
      setExit([defaultCondition('crossUp', 'rsi', '70')])
      return
    }
    if (name === 'sma') {
      setIndicators([defaultIndicator('fast', 'SMA', 5), defaultIndicator('slow', 'SMA', 20)])
      setEntry([defaultCondition('crossUp', 'fast', undefined, 'slow')])
      setExit([defaultCondition('crossDown', 'fast', undefined, 'slow')])
      return
    }
    setIndicators([defaultIndicator('macd', 'MACD')])
    setEntry([defaultCondition('crossUp', 'macd', undefined, 'macd.signal')])
    setExit([defaultCondition('crossDown', 'macd', undefined, 'macd.signal')])
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setSubmitting(true)
    setError(null)
    try {
      const job = await submitBacktest({
        symbol,
        period,
        startDate: toApiDate(startDate),
        endDate: toApiDate(endDate),
        strategy: 'RULES',
        indicators,
        entry: toRuleGroup(entryOp, entry),
        exit: toRuleGroup(exitOp, exit),
        stopLossPct: optionalNumber(stopLossPct),
        takeProfitPct: optionalNumber(takeProfitPct),
      })
      setActiveId(job.id)
      setJobs((current) => [job, ...current.filter((item) => item.id !== job.id)])
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : '提交回测失败')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="page">
      <div className="topbar">
        <div>
          <h1>回测</h1>
          <div className="sub">先定指标和买卖规则，再提交回测。</div>
        </div>
      </div>

      <form className="strategy-form" onSubmit={onSubmit}>
        <section className="panel">
          <div className="builder-head">
            <h2>市场</h2>
          </div>
          <div className="form-grid backtest-form">
            <label>
              交易对
              <select value={symbol} onChange={(event) => setSymbol(event.target.value)}>
                {symbols.map((item) => (
                  <option key={item.symbol} value={item.symbol}>
                    {item.symbol}
                  </option>
                ))}
              </select>
            </label>
            <label>
              周期
              <select value={period} onChange={(event) => setPeriod(event.target.value)}>
                {PERIODS.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </label>
            <label>
              开始
              <input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
            </label>
            <label>
              结束
              <input type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} />
            </label>
            <label>
              止损 %
              <input
                inputMode="decimal"
                value={stopLossPct}
                onChange={(event) => setStopLossPct(event.target.value)}
                placeholder="可选"
              />
            </label>
            <label>
              止盈 %
              <input
                inputMode="decimal"
                value={takeProfitPct}
                onChange={(event) => setTakeProfitPct(event.target.value)}
                placeholder="可选"
              />
            </label>
          </div>
        </section>

        <section className="panel">
          <div className="builder-head">
            <h2>指标</h2>
            <div className="builder-actions">
              <button type="button" className="ghost" onClick={() => applyPreset('rsi')}>
                RSI
              </button>
              <button type="button" className="ghost" onClick={() => applyPreset('sma')}>
                均线交叉
              </button>
              <button type="button" className="ghost" onClick={() => applyPreset('macd')}>
                MACD
              </button>
              <button
                type="button"
                className="ghost"
                onClick={() =>
                  setIndicators((current) => [...current, defaultIndicator(nextId(current, 'ind'), 'SMA', 20)])
                }
              >
                添加指标
              </button>
            </div>
          </div>
          <div className="builder-list">
            {indicators.map((item, index) => (
              <div className="builder-row" key={`${item.id}-${index}`}>
                <label>
                  编号
                  <input
                    value={item.id}
                    onChange={(event) => updateIndicator(index, { id: event.target.value })}
                  />
                </label>
                <label>
                  类型
                  <select
                    value={item.type}
                    onChange={(event) =>
                      setIndicators((current) =>
                        current.map((row, rowIndex) =>
                          rowIndex === index ? defaultIndicator(row.id, event.target.value) : row,
                        ),
                      )
                    }
                  >
                    {INDICATOR_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </select>
                </label>
                {item.type === 'MACD' ? (
                  <>
                    <NumberField
                      label="快线"
                      value={item.fast ?? 12}
                      onChange={(fast) => updateIndicator(index, { fast })}
                    />
                    <NumberField
                      label="慢线"
                      value={item.slow ?? 26}
                      onChange={(slow) => updateIndicator(index, { slow })}
                    />
                    <NumberField
                      label="信号"
                      value={item.signal ?? 9}
                      onChange={(signal) => updateIndicator(index, { signal })}
                    />
                  </>
                ) : null}
                {item.type === 'BOLL' ? (
                  <>
                    <NumberField
                      label="周期"
                      value={item.period ?? 20}
                      onChange={(periodValue) => updateIndicator(index, { period: periodValue })}
                    />
                    <NumberField
                      label="倍数"
                      value={item.multiplier ?? 2}
                      onChange={(multiplier) => updateIndicator(index, { multiplier })}
                    />
                  </>
                ) : null}
                {item.type === 'PRICE' ? (
                  <label>
                    价格
                    <select
                      value={item.source ?? 'CLOSE'}
                      onChange={(event) => updateIndicator(index, { source: event.target.value })}
                    >
                      {['OPEN', 'HIGH', 'LOW', 'CLOSE', 'VOLUME'].map((source) => (
                        <option key={source} value={source}>
                          {source}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : null}
                {item.type === 'SMA' || item.type === 'EMA' || item.type === 'RSI' || item.type === 'ATR' ? (
                  <NumberField
                    label="周期"
                    value={item.period ?? defaultPeriod(item.type)}
                    onChange={(periodValue) => updateIndicator(index, { period: periodValue })}
                  />
                ) : null}
                {item.type === 'SMA' || item.type === 'EMA' ? (
                  <label>
                    来源
                    <select
                      value={item.source ?? 'close'}
                      onChange={(event) => updateIndicator(index, { source: event.target.value })}
                    >
                      {refs
                        .filter((ref) => ref !== item.id)
                        .map((ref) => (
                          <option key={ref} value={ref}>
                            {ref}
                          </option>
                        ))}
                    </select>
                  </label>
                ) : null}
                <button
                  type="button"
                  className="ghost"
                  onClick={() => setIndicators((current) => current.filter((_, rowIndex) => rowIndex !== index))}
                >
                  删除
                </button>
              </div>
            ))}
          </div>
        </section>

        <RuleEditor
          title="买入条件"
          op={entryOp}
          rules={entry}
          refs={refs}
          onOp={setEntryOp}
          onChange={setEntry}
        />
        <RuleEditor title="卖出条件" op={exitOp} rules={exit} refs={refs} onOp={setExitOp} onChange={setExit} />

        <div className="builder-submit">
          <button type="submit" disabled={submitting}>
            {submitting ? '提交中...' : '开始回测'}
          </button>
        </div>
      </form>

      {error ? <div className="status">{error}</div> : null}

      <section className="panel">
        <h2>最近任务</h2>
        {jobs.length === 0 ? (
          <div className="empty">还没有回测任务</div>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>交易对</th>
                  <th>策略</th>
                  <th>区间</th>
                  <th>周期</th>
                  <th>状态</th>
                  <th>报告</th>
                </tr>
              </thead>
              <tbody>
                {jobs.map((job) => (
                  <tr key={job.id}>
                    <td>{job.symbol}</td>
                    <td>{job.strategy}</td>
                    <td>
                      {formatDate(job.startDate)} ~ {formatDate(job.endDate)}
                    </td>
                    <td>{job.period}</td>
                    <td>
                      {jobStatusLabel(job.status)}
                      {job.error ? ` · ${job.error}` : ''}
                    </td>
                    <td>{job.reportId ? <Link to={`/reports/${job.reportId}`}>查看</Link> : '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )

  function updateIndicator(index: number, patch: Partial<IndicatorSpec>) {
    setIndicators((current) => current.map((item, rowIndex) => (rowIndex === index ? { ...item, ...patch } : item)))
  }
}

function RuleEditor({
  title,
  op,
  rules,
  refs,
  onOp,
  onChange,
}: {
  title: string
  op: string
  rules: ConditionDraft[]
  refs: string[]
  onOp: (value: string) => void
  onChange: (rules: ConditionDraft[]) => void
}) {
  return (
    <section className="panel">
      <div className="builder-head">
        <h2>{title}</h2>
        <div className="builder-actions">
          <select value={op} onChange={(event) => onOp(event.target.value)}>
            <option value="all">全部满足</option>
            <option value="any">任一满足</option>
          </select>
          <button
            type="button"
            className="ghost"
            onClick={() => onChange([...rules, defaultCondition('gt', refs[0] ?? 'close', '0')])}
          >
            添加条件
          </button>
        </div>
      </div>
      <div className="builder-list">
        {rules.map((rule, index) => (
          <div className="builder-row" key={`${title}-${index}`}>
            <label>
              左边
              <select
                value={rule.left}
                onChange={(event) => updateRule(index, { left: event.target.value })}
              >
                {refs.map((ref) => (
                  <option key={ref} value={ref}>
                    {ref}
                  </option>
                ))}
              </select>
            </label>
            <label>
              关系
              <select value={rule.type} onChange={(event) => updateRule(index, { type: event.target.value })}>
                {RULE_TYPES.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            {rule.type === 'rising' || rule.type === 'falling' ? null : (
              <>
                <label>
                  右边
                  <select
                    value={rule.rightKind}
                    onChange={(event) =>
                      updateRule(index, { rightKind: event.target.value === 'ref' ? 'ref' : 'value' })
                    }
                  >
                    <option value="value">数值</option>
                    <option value="ref">指标</option>
                  </select>
                </label>
                {rule.rightKind === 'ref' ? (
                  <label>
                    指标
                    <select
                      value={rule.rightRef}
                      onChange={(event) => updateRule(index, { rightRef: event.target.value })}
                    >
                      {refs.map((ref) => (
                        <option key={ref} value={ref}>
                          {ref}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <label>
                    数值
                    <input
                      inputMode="decimal"
                      value={rule.rightValue}
                      onChange={(event) => updateRule(index, { rightValue: event.target.value })}
                    />
                  </label>
                )}
              </>
            )}
            <button
              type="button"
              className="ghost"
              onClick={() => onChange(rules.filter((_, rowIndex) => rowIndex !== index))}
            >
              删除
            </button>
          </div>
        ))}
      </div>
    </section>
  )

  function updateRule(index: number, patch: Partial<ConditionDraft>) {
    onChange(rules.map((item, rowIndex) => (rowIndex === index ? { ...item, ...patch } : item)))
  }
}

function NumberField({
  label,
  value,
  onChange,
}: {
  label: string
  value: number
  onChange: (value: number) => void
}) {
  return (
    <label>
      {label}
      <input
        inputMode="decimal"
        value={String(value)}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  )
}

function defaultIndicator(id: string, type: string, period?: number): IndicatorSpec {
  if (type === 'MACD') {
    return { id, type, fast: 12, slow: 26, signal: 9 }
  }
  if (type === 'BOLL') {
    return { id, type, period: period ?? 20, multiplier: 2 }
  }
  if (type === 'PRICE') {
    return { id, type, source: 'CLOSE' }
  }
  if (type === 'SMA' || type === 'EMA') {
    return { id, type, period: period ?? 20, source: 'close' }
  }
  if (type === 'ATR') {
    return { id, type, period: period ?? 14 }
  }
  return { id, type: 'RSI', period: period ?? 6 }
}

function defaultPeriod(type: string): number {
  if (type === 'RSI') return 6
  if (type === 'ATR') return 14
  return 20
}

function defaultCondition(type: string, left: string, rightValue?: string, rightRef?: string): ConditionDraft {
  return {
    type,
    left,
    rightKind: rightRef ? 'ref' : 'value',
    rightRef: rightRef ?? 'close',
    rightValue: rightValue ?? '0',
  }
}

function indicatorRefs(indicators: IndicatorSpec[]): string[] {
  const refs = ['close', 'open', 'high', 'low', 'volume']
  for (const item of indicators) {
    if (!item.id) {
      continue
    }
    refs.push(item.id)
    if (item.type === 'MACD') {
      refs.push(`${item.id}.signal`, `${item.id}.hist`)
    }
    if (item.type === 'BOLL') {
      refs.push(`${item.id}.upper`, `${item.id}.lower`)
    }
  }
  return refs
}

function nextId(indicators: IndicatorSpec[], prefix: string): string {
  let index = indicators.length + 1
  let id = `${prefix}${index}`
  while (indicators.some((item) => item.id === id)) {
    index += 1
    id = `${prefix}${index}`
  }
  return id
}

function toRuleGroup(op: string, rules: ConditionDraft[]): RuleSpec {
  return {
    op,
    rules: rules.map((rule) => {
      const spec: RuleSpec = { type: rule.type, left: rule.left }
      if (rule.type !== 'rising' && rule.type !== 'falling') {
        spec.right = rule.rightKind === 'ref' ? rule.rightRef : Number(rule.rightValue)
      }
      return spec
    }),
  }
}

function optionalNumber(raw: string): number | undefined {
  if (!raw.trim()) {
    return undefined
  }
  const value = Number(raw)
  return Number.isFinite(value) ? value : undefined
}

function jobStatusLabel(status: string): string {
  if (status === 'QUEUED') return '排队'
  if (status === 'RUNNING') return '运行中'
  if (status === 'SUCCEEDED') return '完成'
  if (status === 'FAILED') return '失败'
  return status
}
