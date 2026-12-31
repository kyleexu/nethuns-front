import {
  INDICATOR_TYPES,
  RULE_TYPES,
  applyPreset,
  defaultCondition,
  defaultIndicator,
  defaultPeriod,
  indicatorRefs,
  nextId,
  type ConditionDraft,
  type StrategyDraft,
} from '../strategyDraft'
import type { IndicatorSpec } from '../types'

export function StrategyEditor({
  draft,
  onChange,
}: {
  draft: StrategyDraft
  onChange: (draft: StrategyDraft) => void
}) {
  const refs = indicatorRefs(draft.indicators)

  function patch(next: Partial<StrategyDraft>) {
    onChange({ ...draft, ...next })
  }

  function updateIndicator(index: number, next: Partial<IndicatorSpec>) {
    patch({
      indicators: draft.indicators.map((item, rowIndex) => (rowIndex === index ? { ...item, ...next } : item)),
    })
  }

  return (
    <div className="strategy-form">
      <section className="panel">
        <div className="builder-head">
          <h2>名称</h2>
        </div>
        <label className="strategy-name">
          策略名称
          <input
            value={draft.name}
            onChange={(event) => patch({ name: event.target.value })}
            placeholder="例如 SMA5 上穿 SMA20"
          />
        </label>
      </section>

      <section className="panel">
        <div className="builder-head">
          <h2>指标</h2>
          <div className="builder-actions">
            <button type="button" className="ghost" onClick={() => onChange(applyPreset('rsi', draft.name))}>
              RSI
            </button>
            <button type="button" className="ghost" onClick={() => onChange(applyPreset('sma', draft.name))}>
              均线交叉
            </button>
            <button type="button" className="ghost" onClick={() => onChange(applyPreset('macd', draft.name))}>
              MACD
            </button>
            <button
              type="button"
              className="ghost"
              onClick={() =>
                patch({
                  indicators: [...draft.indicators, defaultIndicator(nextId(draft.indicators, 'ind'), 'SMA', 20)],
                })
              }
            >
              添加指标
            </button>
          </div>
        </div>
        <div className="builder-list">
          {draft.indicators.map((item, index) => (
            <div className="builder-row" key={`${item.id}-${index}`}>
              <label>
                编号
                <input value={item.id} onChange={(event) => updateIndicator(index, { id: event.target.value })} />
              </label>
              <label>
                类型
                <select
                  value={item.type}
                  onChange={(event) =>
                    patch({
                      indicators: draft.indicators.map((row, rowIndex) =>
                        rowIndex === index ? defaultIndicator(row.id, event.target.value) : row,
                      ),
                    })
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
                  <NumberField label="快线" value={item.fast ?? 12} onChange={(fast) => updateIndicator(index, { fast })} />
                  <NumberField label="慢线" value={item.slow ?? 26} onChange={(slow) => updateIndicator(index, { slow })} />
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
                onClick={() => patch({ indicators: draft.indicators.filter((_, rowIndex) => rowIndex !== index) })}
              >
                删除
              </button>
            </div>
          ))}
        </div>
      </section>

      <RuleEditor
        title="买入条件"
        op={draft.entryOp}
        rules={draft.entry}
        refs={refs}
        onOp={(entryOp) => patch({ entryOp })}
        onChange={(entry) => patch({ entry })}
      />
      <RuleEditor
        title="卖出条件"
        op={draft.exitOp}
        rules={draft.exit}
        refs={refs}
        onOp={(exitOp) => patch({ exitOp })}
        onChange={(exit) => patch({ exit })}
      />

      <section className="panel">
        <div className="builder-head">
          <h2>风控</h2>
        </div>
        <div className="form-grid backtest-form">
          <label>
            止损 %
            <input
              inputMode="decimal"
              value={draft.stopLossPct}
              onChange={(event) => patch({ stopLossPct: event.target.value })}
              placeholder="可选"
            />
          </label>
          <label>
            止盈 %
            <input
              inputMode="decimal"
              value={draft.takeProfitPct}
              onChange={(event) => patch({ takeProfitPct: event.target.value })}
              placeholder="可选"
            />
          </label>
        </div>
      </section>
    </div>
  )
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
              <select value={rule.left} onChange={(event) => updateRule(index, { left: event.target.value })}>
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
            <button type="button" className="ghost" onClick={() => onChange(rules.filter((_, rowIndex) => rowIndex !== index))}>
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
      <input inputMode="decimal" value={String(value)} onChange={(event) => onChange(Number(event.target.value))} />
    </label>
  )
}
