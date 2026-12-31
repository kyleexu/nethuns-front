import { useLang, t } from '../i18n'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ErrorNotice, Loading } from '../components/ui'
import { formatDateTime } from '../format'
import { useCrumbs } from '../sideMenu'
import { indicatorName, ruleList } from '../strategyDraft'
import type { IndicatorSpec, RuleSpec } from '../types'
import { confirmDeleteStrategy, useStrategy } from '../useStrategy'

export function StrategyDetailPage() {
  useLang()
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { strategy, error, loading, retry } = useStrategy(id)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const crumb = strategy?.name ?? t('策略详情')
  useCrumbs([{ label: crumb }], [crumb])

  async function remove() {
    if (!strategy) {
      return
    }
    setDeleteError(null)
    try {
      if (await confirmDeleteStrategy(strategy)) {
        navigate('/strategies', { replace: true })
      }
    } catch (err: unknown) {
      setDeleteError(err instanceof Error ? err.message : t('删除策略失败'))
    }
  }

  const indicators = strategy?.indicators ?? []

  return (
    <div className="page narrow">
      {loading ? <Loading /> : null}
      {error ? <ErrorNotice message={error} onRetry={retry} /> : null}
      {strategy ? (
        <>
          <div className="page-head">
            <div>
              <h1>{strategy.name}</h1>
              <div className="sub">
                {t('创建于 {0}', formatDateTime(strategy.createdAt))} · {t('更新于 {0}', formatDateTime(strategy.updatedAt))}
              </div>
            </div>
            <div className="actions">
              <button type="button" className="btn danger" onClick={remove}>
                {t('删除')}
              </button>
              <Link className="btn" to={`/backtests?strategy=${encodeURIComponent(strategy.id)}`}>
                {t('回测')}
              </Link>
              <Link className="btn" to={`/strategies/${strategy.id}/edit`}>
                {t('编辑')}
              </Link>
              <Link className="btn" to={`/paper/new?strategy=${encodeURIComponent(strategy.id)}`}>
                {t('去仿真盘')}
              </Link>
              <Link className="btn primary" to={`/strategies/${strategy.id}/backtest`}>
                {t('去回测')}
              </Link>
            </div>
          </div>
          {deleteError ? <ErrorNotice message={deleteError} /> : null}

          <section className="section">
            <div className="section-head">
              <h2>{t('指标')}</h2>
            </div>
            <div className="tags">
              {indicators.map((item) => (
                <span className="tag" key={item.id}>
                  {indicatorName(item, indicators)}
                </span>
              ))}
            </div>
          </section>
          <Rules title={t('买入条件')} tone="buy" spec={strategy.entry} indicators={indicators} />
          <Rules title={t('卖出条件')} tone="sell" spec={strategy.exit} indicators={indicators} />
          <section className="section">
            <div className="section-head">
              <h2>{t('仓位与风控')}</h2>
            </div>
            <dl className="rules">
              <div>
                <dt>{t('买入仓位')}</dt>
                <dd>{`${strategy.buyPct ?? 100}%`}</dd>
              </div>
              <div>
                <dt>{t('加仓比例')}</dt>
                <dd>{`${strategy.addPct ?? strategy.buyPct ?? 100}%`}</dd>
              </div>
              <div>
                <dt>{t('卖出仓位')}</dt>
                <dd>{`${strategy.sellPct ?? 100}%`}</dd>
              </div>
              <div>
                <dt>{t('仓位上限')}</dt>
                <dd>{`${strategy.maxPositionPct ?? 100}%`}</dd>
              </div>
              <div>
                <dt>{t('止损')}</dt>
                <dd>{strategy.stopLossPct != null ? `${strategy.stopLossPct}%` : t('未设置')}</dd>
              </div>
              <div>
                <dt>{t('止盈')}</dt>
                <dd>{strategy.takeProfitPct != null ? `${strategy.takeProfitPct}%` : t('未设置')}</dd>
              </div>
              <div>
                <dt>{t('移动止损')}</dt>
                <dd>{strategy.trailStopPct != null ? `${strategy.trailStopPct}%` : t('未设置')}</dd>
              </div>
            </dl>
          </section>
        </>
      ) : null}
    </div>
  )
}

function Rules({
  title,
  tone,
  spec,
  indicators,
}: {
  title: string
  tone: string
  spec: RuleSpec
  indicators: IndicatorSpec[]
}) {
  const { any, joiner, items } = ruleList(spec, indicators)
  return (
    <section className="section">
      <div className="section-head">
        <h2>
          <i className={`dot ${tone}`} />
          {title}
        </h2>
        {items.length > 1 ? <span className="muted">{any ? t('任一满足') : t('全部满足')}</span> : null}
      </div>
      <ul className="rule-lines">
        {items.map((item, index) => (
          <li key={index}>
            {items.length > 1 ? <span className="joiner">{index === 0 ? t('当') : joiner}</span> : null}
            {item}
          </li>
        ))}
      </ul>
    </section>
  )
}
