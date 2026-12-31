import { useLang, t } from '../i18n'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { fetchFeeTemplates, fetchStrategies, fetchSymbols, startPaperSession } from '../api'
import { RunCapitalFields } from '../components/RunCapitalFields'
import { Select } from '../components/Select'
import { EmptyState, ErrorNotice, Loading, SymbolSelect } from '../components/ui'
import { defaultFee, marketOf, parseFeeValue } from '../fee'
import { readPref, writePref } from '../prefs'
import { useCrumbs } from '../sideMenu'
import type { FeeTemplate, SavedStrategy, SymbolInfo } from '../types'

function paperError(message: string) {
  if (message === 'strategyId is required') {
    return t('请选择策略')
  }
  if (message === 'strategy not found') {
    return t('这条策略不存在或已被删除')
  }
  if (message.includes('No completed daily bars')) {
    return t('还没有可用的日线数据')
  }
  if (message.startsWith('unsupported period')) {
    return t('该标的没有日线数据')
  }
  return message
}

export function PaperNewPage() {
  useLang()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const requestedStrategy = params.get('strategy') ?? ''
  const [strategies, setStrategies] = useState<SavedStrategy[]>([])
  const [symbols, setSymbols] = useState<SymbolInfo[]>([])
  const [strategyId, setStrategyId] = useState(requestedStrategy)
  const [symbol, setSymbol] = useState(() => readPref<string>('paper.symbol', 'QQQUSD'))
  const [templates, setTemplates] = useState<FeeTemplate[]>([])
  const [initialBalance, setInitialBalance] = useState(() => readPref<string>('paper.initialBalance', '10000'))
  const [feeMode, setFeeMode] = useState(() => readPref<string>('paper.feeMode', 'RATE'))
  const [feeInput, setFeeInput] = useState(() => readPref<string>('paper.feeInput', '0.1'))
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [starting, setStarting] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const dailySymbols = symbols.filter((item) => item.periods.includes('1d'))

  useCrumbs([{ label: t('新建仿真盘') }], [])

  useEffect(() => {
    let cancelled = false
    Promise.all([fetchStrategies(), fetchSymbols(), fetchFeeTemplates().catch(() => [] as FeeTemplate[])])
      .then(([nextStrategies, nextSymbols, nextTemplates]) => {
        if (cancelled) {
          return
        }
        const daily = nextSymbols.filter((item) => item.periods.includes('1d'))
        setStrategies(nextStrategies)
        setSymbols(nextSymbols)
        setTemplates(nextTemplates)
        setLoadError(null)
        setStrategyId((current) =>
          requestedStrategy && nextStrategies.some((item) => item.id === requestedStrategy)
            ? requestedStrategy
            : current && nextStrategies.some((item) => item.id === current)
              ? current
              : (nextStrategies[0]?.id ?? ''),
        )
        setSymbol((current) => {
          const nextSymbol = daily.some((item) => item.symbol === current) ? current : (daily[0]?.symbol ?? current)
          const nextFee = defaultFee(nextTemplates, marketOf(daily.find((item) => item.symbol === nextSymbol)))
          setFeeMode(nextFee.feeMode)
          setFeeInput(nextFee.feeInput)
          return nextSymbol
        })
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : t('无法加载仿真盘'))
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
  }, [attempt, requestedStrategy])

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!strategyId || starting) {
      return
    }
    setStarting(true)
    setError(null)
    try {
      const balance = Number(initialBalance)
      if (!Number.isFinite(balance) || balance <= 0) {
        setError(t('初始金额必须大于 0'))
        setStarting(false)
        return
      }
      const feeValue = parseFeeValue(feeMode, feeInput)
      if (feeValue == null) {
        setError(t('手续费数值无效'))
        setStarting(false)
        return
      }
      const next = await startPaperSession({
        strategyId,
        symbol,
        pollSeconds: 60,
        initialBalance: balance,
        feeMode,
        feeValue,
      })
      writePref('paper.symbol', symbol)
      writePref('paper.initialBalance', initialBalance)
      writePref('paper.feeMode', feeMode)
      writePref('paper.feeInput', feeInput)
      if (next.id) {
        navigate(`/paper/${next.id}`)
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? paperError(err.message) : t('启动仿真盘失败'))
    } finally {
      setStarting(false)
    }
  }

  if (loading) {
    return (
      <div className="page narrow">
        <Loading />
      </div>
    )
  }
  if (loadError) {
    return (
      <div className="page narrow">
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
    <div className="page narrow">
      <div className="page-head">
        <div>
          <h1>{t('新建仿真盘')}</h1>
          <div className="sub">{t('仿真盘按已收盘日线推进，规则和仓位与回测相同。')}</div>
        </div>
      </div>
      {strategies.length === 0 ? (
        <EmptyState
          action={
            <Link className="btn primary" to="/strategies/new">
              {t('+ 新建策略')}
            </Link>
          }
        >
          {t('先创建一条策略，再来跑仿真盘')}
        </EmptyState>
      ) : (
        <form onSubmit={onSubmit}>
          <div className="backtest-form">
            <div className="field strategy-field">
              <span>{t('策略')}</span>
              <Select
                label={t('策略')}
                value={strategyId}
                searchable
                options={strategies.map((item) => ({ value: item.id, label: item.name }))}
                onChange={setStrategyId}
              />
            </div>
            <div className="field symbol-field">
              <span>{t('标的')}</span>
              <SymbolSelect
                symbols={dailySymbols}
                value={symbol}
                onChange={(next) => {
                  setSymbol(next)
                  const nextFee = defaultFee(templates, marketOf(dailySymbols.find((item) => item.symbol === next)))
                  setFeeMode(nextFee.feeMode)
                  setFeeInput(nextFee.feeInput)
                }}
              />
            </div>
            <RunCapitalFields
              initialBalance={initialBalance}
              feeMode={feeMode}
              feeInput={feeInput}
              onBalance={setInitialBalance}
              onFeeMode={(next) => {
                setFeeMode(next)
                setFeeInput(next === 'FIXED' ? '1' : '0.1')
              }}
              onFeeInput={setFeeInput}
            />
            <button type="submit" className="btn primary" disabled={starting || !strategyId}>
              {starting ? t('启动中…') : t('启动仿真盘')}
            </button>
          </div>
          {error ? <ErrorNotice message={error} /> : null}
        </form>
      )}
    </div>
  )
}
