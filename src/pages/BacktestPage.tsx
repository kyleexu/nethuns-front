import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { fetchBacktest, fetchBacktests, fetchStrategies, fetchSymbols, submitBacktest } from '../api'
import { displaySymbol, formatDate } from '../format'
import { PERIOD_LABELS, PERIODS, toApiDate } from '../marketTime'
import { useSideMenu } from '../sideMenu'
import { ruleSummary, strategySummary } from '../strategyDraft'
import type { BacktestJob, SavedStrategy, SymbolInfo } from '../types'

export function BacktestPage() {
  const [symbols, setSymbols] = useState<SymbolInfo[]>([])
  const [strategies, setStrategies] = useState<SavedStrategy[]>([])
  const [strategyId, setStrategyId] = useState('')
  const [symbol, setSymbol] = useState('QQQUSD')
  const [period, setPeriod] = useState('1d')
  const [startDate, setStartDate] = useState('2024-01-01')
  const [endDate, setEndDate] = useState('2024-10-01')
  const [jobs, setJobs] = useState<BacktestJob[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const selected = strategies.find((item) => item.id === strategyId) ?? null

  useSideMenu(
    {
      title: '已保存策略',
      empty: '还没有保存的策略',
      items: strategies.map((item) => ({
        key: item.id,
        label: item.name,
        hint: strategySummary(item),
        active: item.id === strategyId,
        onClick: () => setStrategyId(item.id),
      })),
    },
    [strategies, strategyId],
  )

  useEffect(() => {
    fetchSymbols()
      .then(setSymbols)
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : '无法加载交易对')
      })
    fetchStrategies()
      .then((items) => {
        setStrategies(items)
        setStrategyId((current) => current || items[0]?.id || '')
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : '无法加载策略')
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
        setJobs(items)
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : '无法加载回测任务')
      })
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!strategyId) {
      setError('请先保存并选择一条策略')
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      const job = await submitBacktest({
        strategyId,
        symbol,
        period,
        startDate: toApiDate(startDate),
        endDate: toApiDate(endDate),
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
          <h1>策略回测</h1>
          <div className="sub">选择已保存策略，再选交易对、时间范围和 K 线周期。</div>
        </div>
      </div>

      <form className="strategy-form" onSubmit={onSubmit}>
        <section className="panel">
          <div className="builder-head">
            <h2>策略</h2>
            <Link to="/strategies">管理策略</Link>
          </div>
          {strategies.length === 0 ? (
            <div className="empty">
              还没有保存的策略，先去 <Link to="/strategies">策略页</Link> 保存一条。
            </div>
          ) : (
            <>
              <label className="strategy-name">
                已保存策略
                <select value={strategyId} onChange={(event) => setStrategyId(event.target.value)}>
                  {strategies.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
              {selected ? (
                <div className="strategy-preview">
                  <div>指标：{strategySummary(selected)}</div>
                  <div>买入：{ruleSummary(selected.entry)}</div>
                  <div>卖出：{ruleSummary(selected.exit)}</div>
                  <div>
                    风控：止损 {selected.stopLossPct ?? '无'}
                    {selected.stopLossPct != null ? '%' : ''} · 止盈 {selected.takeProfitPct ?? '无'}
                    {selected.takeProfitPct != null ? '%' : ''}
                  </div>
                </div>
              ) : null}
            </>
          )}
        </section>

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
                    {displaySymbol(item.symbol)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              K 线周期
              <select value={period} onChange={(event) => setPeriod(event.target.value)}>
                {PERIODS.map((item) => (
                  <option key={item} value={item}>
                    {PERIOD_LABELS[item]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              开始日期
              <input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
            </label>
            <label>
              结束日期
              <input type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} />
            </label>
          </div>
        </section>

        <div className="builder-submit">
          <button type="submit" disabled={submitting || !strategyId}>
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
                  <th>K 线周期</th>
                  <th>状态</th>
                  <th>报告</th>
                </tr>
              </thead>
              <tbody>
                {jobs.map((job) => (
                  <tr key={job.id}>
                    <td>{displaySymbol(job.symbol)}</td>
                    <td>{job.strategy}</td>
                    <td>
                      {formatDate(job.startDate)} ~ {formatDate(job.endDate)}
                    </td>
                    <td>{PERIOD_LABELS[job.period as keyof typeof PERIOD_LABELS] ?? job.period}</td>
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
}

function jobStatusLabel(status: string): string {
  if (status === 'QUEUED') return '排队'
  if (status === 'RUNNING') return '运行中'
  if (status === 'SUCCEEDED') return '完成'
  if (status === 'FAILED') return '失败'
  return status
}
