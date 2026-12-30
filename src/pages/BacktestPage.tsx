import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { fetchBacktest, fetchBacktests, fetchSymbols, submitBacktest } from '../api'
import { formatDate } from '../format'
import { PERIODS, toApiDate } from '../marketTime'
import type { BacktestJob, SymbolInfo } from '../types'

export function BacktestPage() {
  const [symbols, setSymbols] = useState<SymbolInfo[]>([])
  const [symbol, setSymbol] = useState('QQQUSD')
  const [period, setPeriod] = useState('1d')
  const [startDate, setStartDate] = useState('2024-01-01')
  const [endDate, setEndDate] = useState('2024-10-01')
  const [jobs, setJobs] = useState<BacktestJob[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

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
          <div className="sub">提交回测任务，完成后打开报告。</div>
        </div>
      </div>

      <form className="panel form-grid" onSubmit={onSubmit}>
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
        <button type="submit" disabled={submitting}>
          {submitting ? '提交中...' : '开始回测'}
        </button>
      </form>

      {error ? <div className="status">{error}</div> : null}

      <section className="panel">
        <h2>最近任务</h2>
        {jobs.length === 0 ? (
          <div className="empty">还没有回测任务</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>交易对</th>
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
                  <td>
                    {formatDate(job.startDate)} ~ {formatDate(job.endDate)}
                  </td>
                  <td>{job.period}</td>
                  <td>{job.status}{job.error ? ` · ${job.error}` : ''}</td>
                  <td>{job.reportId ? <Link to={`/reports/${job.reportId}`}>查看</Link> : '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  )
}
