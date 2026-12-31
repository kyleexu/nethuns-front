import { useLang, t } from '../i18n'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { fetchFeeTemplates, fetchStrategies, fetchSymbols, startPaperSession } from '../api'
import { RunCapitalFields } from '../components/RunCapitalFields'
import { Select } from '../components/Select'
import { EmptyState, ErrorNotice, Loading, SymbolSelect } from '../components/ui'
import { defaultTemplate, marketOf, templatesForMarket } from '../fee'
import { periodLabel } from '../marketTime'
import { readPref, writePref } from '../prefs'
import { useCrumbs } from '../sideMenu'
import { riskSummary, ruleSummary } from '../strategyDraft'
import type { FeeTemplate, SavedStrategy, SymbolInfo } from '../types'

function paperError(message: string) {
  if (message === 'strategyId is required') {
    return t('请选择策略')
  }
  if (message === 'strategy not found') {
    return t('这条策略不存在或已被删除')
  }
  if (message.includes('No completed bars') || message.includes('No completed daily bars')) {
    return t('还没有可用的 K 线数据')
  }
  if (message.startsWith('unsupported period') || message.startsWith('Unsupported period')) {
    return t('该标的没有这个周期')
  }
  return message
}

function preferredPeriod(periods: string[], current: string) {
  if (periods.includes(current)) {
    return current
  }
  return periods.includes('1d') ? '1d' : (periods[0] ?? current)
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
  const [period, setPeriod] = useState(() => readPref<string>('paper.period', '1d'))
  const [templates, setTemplates] = useState<FeeTemplate[]>([])
  const [initialBalance, setInitialBalance] = useState(() => readPref<string>('paper.initialBalance', '10000'))
  const [feeTemplateId, setFeeTemplateId] = useState(() => readPref<string>('paper.feeTemplateId', ''))
  const [addPct, setAddPct] = useState('100')
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [starting, setStarting] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const activeSymbol = symbols.find((item) => item.symbol === symbol)
  const periods = activeSymbol?.periods ?? []
  const marketTemplates = templatesForMarket(templates, marketOf(activeSymbol))
  const strategy = strategies.find((item) => item.id === strategyId)

  useCrumbs([{ label: t('新建仿真盘') }], [])

  useEffect(() => {
    if (!strategy) {
      return
    }
    setAddPct(String(strategy.addPct ?? strategy.buyPct ?? 100))
  }, [strategy?.id, strategy?.addPct, strategy?.buyPct])

  useEffect(() => {
    let cancelled = false
    Promise.all([fetchStrategies(), fetchSymbols(), fetchFeeTemplates()])
      .then(([nextStrategies, nextSymbols, nextTemplates]) => {
        if (cancelled) {
          return
        }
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
          const nextSymbol = nextSymbols.some((item) => item.symbol === current) ? current : (nextSymbols[0]?.symbol ?? current)
          const nextInfo = nextSymbols.find((item) => item.symbol === nextSymbol)
          const market = marketOf(nextInfo)
          setPeriod((currentPeriod) => preferredPeriod(nextInfo?.periods ?? [], currentPeriod))
          setFeeTemplateId((selectedId) => {
            const selected = nextTemplates.find((item) => item.id === selectedId)
            return selected && selected.market === market ? selected.id : (defaultTemplate(nextTemplates, market)?.id ?? '')
          })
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
      if (!feeTemplateId) {
        setError(t('请选择手续费模板'))
        setStarting(false)
        return
      }
      const addSize = Number(addPct)
      if (!Number.isInteger(addSize) || addSize < 5 || addSize > 100 || addSize % 5 !== 0) {
        setError(t('{0}需要是 5 到 100 且为 5 的倍数', t('加仓比例')))
        setStarting(false)
        return
      }
      const next = await startPaperSession({
        strategyId,
        symbol,
        period,
        pollSeconds: 60,
        initialBalance: balance,
        feeTemplateId,
        addPct: addSize,
      })
      writePref('paper.symbol', symbol)
      writePref('paper.period', period)
      writePref('paper.initialBalance', initialBalance)
      writePref('paper.feeTemplateId', feeTemplateId)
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
          <div className="sub">{t('仿真盘按已收盘 K 线推进，规则和仓位与回测相同。')}</div>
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
                symbols={symbols}
                value={symbol}
                onChange={(next) => {
                  setSymbol(next)
                  const nextInfo = symbols.find((item) => item.symbol === next)
                  setPeriod((current) => preferredPeriod(nextInfo?.periods ?? [], current))
                  const market = marketOf(nextInfo)
                  const selected = templates.find((item) => item.id === feeTemplateId)
                  setFeeTemplateId(selected && selected.market === market ? selected.id : (defaultTemplate(templates, market)?.id ?? ''))
                }}
              />
            </div>
            <div className="field">
              <span>{t('周期')}</span>
              <Select
                label={t('周期')}
                value={period}
                options={periods.map((item) => ({ value: item, label: periodLabel(item) }))}
                onChange={setPeriod}
              />
            </div>
            <RunCapitalFields
              initialBalance={initialBalance}
              feeTemplateId={feeTemplateId}
              templates={marketTemplates}
              onBalance={setInitialBalance}
              onTemplate={setFeeTemplateId}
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
            <button type="submit" className="btn primary" disabled={starting || !strategyId}>
              {starting ? t('启动中…') : t('启动仿真盘')}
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
                <dd>{riskSummary({ ...strategy, addPct: Number(addPct) || strategy.addPct || strategy.buyPct || 100 })}</dd>
              </div>
            </dl>
          ) : null}
          {error ? <ErrorNotice message={error} /> : null}
        </form>
      )}
    </div>
  )
}
