import { t } from '../i18n'
import { useState } from 'react'
import {
  INDICATOR_TYPES,
  PRESETS,
  PRICE_LABELS,
  RULE_TYPES,
  applyPreset,
  defaultCondition,
  defaultIndicator,
  defaultPeriod,
  indicatorRefs,
  nextId,
  refLabel,
  type ConditionDraft,
  type PresetName,
  type StrategyDraft,
} from '../strategyDraft'
import type { IndicatorSpec } from '../types'
import { Select } from './Select'

export function StrategyEditor({
  draft,
  onChange,
  confirmPreset,
}: {
  draft: StrategyDraft
  onChange: (draft: StrategyDraft) => void
  confirmPreset: boolean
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

  function replaceIndicator(index: number, next: IndicatorSpec | null) {
    const indicators = draft.indicators.flatMap((item, rowIndex) =>
      rowIndex !== index ? [item] : next ? [next] : [],
    )
    const allowed = indicatorRefs(indicators)
    const fallback = next?.id ?? indicators[0]?.id ?? 'close'
    const fix = (ref: string) => (allowed.includes(ref) ? ref : fallback)
    const fixRules = (rules: ConditionDraft[]) =>
      rules.map((rule) => ({ ...rule, left: fix(rule.left), rightRef: fix(rule.rightRef) }))
    patch({
      indicators: indicators.map((item) =>
        (item.type === 'SMA' || item.type === 'EMA') && item.source && !allowed.includes(item.source)
          ? { ...item, source: 'close' }
          : item,
      ),
      entry: fixRules(draft.entry),
      exit: fixRules(draft.exit),
    })
  }

  function loadPreset(name: PresetName) {
    if (confirmPreset && !window.confirm(t('套用模板会替换当前的指标和条件，继续吗？'))) {
      return
    }
    const presetNames = PRESETS.map((item) => applyPreset(item.value).name)
    const keepName = draft.name.trim() && !presetNames.includes(draft.name) ? draft.name : ''
    onChange(applyPreset(name, keepName))
  }

  return (
    <div className="editor">
      <section className="section">
        <div className="section-head">
          <h2>{t('指标')}</h2>
          <div className="inline-actions">
            <span className="muted">{t('模板')}</span>
            {PRESETS.map((item) => (
              <button key={item.value} type="button" className="chip" onClick={() => loadPreset(item.value)}>
                {t(item.label)}
              </button>
            ))}
          </div>
        </div>
        <div className="rows">
          {draft.indicators.map((item, index) => (
            <div className="row" key={item.id || index}>
              <Select
                label={t('指标类型')}
                value={item.type}
                options={INDICATOR_TYPES.map((type) => ({ value: type.value, label: t(type.label) }))}
                onChange={(type) => replaceIndicator(index, defaultIndicator(item.id, type))}
              />
              {item.type === 'MACD' ? (
                <>
                  <NumberField label={t('快线')} value={item.fast ?? 12} onChange={(fast) => updateIndicator(index, { fast })} />
                  <NumberField label={t('慢线')} value={item.slow ?? 26} onChange={(slow) => updateIndicator(index, { slow })} />
                  <NumberField
                    label={t('信号')}
                    value={item.signal ?? 9}
                    onChange={(signal) => updateIndicator(index, { signal })}
                  />
                </>
              ) : item.type === 'PRICE' ? (
                <Select
                  label={t('价格类型')}
                  value={(item.source ?? 'CLOSE').toUpperCase()}
                  options={Object.entries(PRICE_LABELS).map(([value, label]) => ({ value: value.toUpperCase(), label: t(label) }))}
                  onChange={(source) => updateIndicator(index, { source })}
                />
              ) : (
                <NumberField
                  label={t('指标周期')}
                  value={item.period ?? defaultPeriod(item.type)}
                  onChange={(period) => updateIndicator(index, { period })}
                />
              )}
              {item.type === 'BOLL' ? (
                <NumberField
                  label={t('倍数')}
                  value={item.multiplier ?? 2}
                  onChange={(multiplier) => updateIndicator(index, { multiplier })}
                />
              ) : null}
              {item.type === 'SMA' || item.type === 'EMA' ? (
                <div className="inline-field">
                  <span>{t('基于')}</span>
                  <RefSelect
                    label={t('计算来源')}
                    value={item.source ?? 'close'}
                    refs={indicatorRefs(draft.indicators.slice(0, index))}
                    indicators={draft.indicators}
                    onChange={(source) => updateIndicator(index, { source })}
                  />
                </div>
              ) : null}
              <RemoveButton label={t('删除指标')} onClick={() => replaceIndicator(index, null)} />
            </div>
          ))}
        </div>
        <button
          type="button"
          className="link-btn"
          onClick={() =>
            patch({ indicators: [...draft.indicators, defaultIndicator(nextId(draft.indicators, 'ind'), 'SMA', 20)] })
          }
        >
          {t('+ 添加指标')}
        </button>
      </section>

      <RuleEditor
        title={t('买入条件')}
        tone="buy"
        op={draft.entryOp}
        rules={draft.entry}
        refs={refs}
        indicators={draft.indicators}
        onOp={(entryOp) => patch({ entryOp })}
        onChange={(entry) => patch({ entry })}
      />
      <RuleEditor
        title={t('卖出条件')}
        tone="sell"
        op={draft.exitOp}
        rules={draft.exit}
        refs={refs}
        indicators={draft.indicators}
        onOp={(exitOp) => patch({ exitOp })}
        onChange={(exit) => patch({ exit })}
      />

      <section className="section">
        <div className="section-head">
          <h2>{t('仓位与风控')}</h2>
        </div>
        <div className="row">
          <PercentField label={t('买入仓位')} value={draft.buyPct} onChange={(buyPct) => patch({ buyPct })} />
          <PercentField label={t('加仓比例')} value={draft.addPct} onChange={(addPct) => patch({ addPct })} />
          <PercentField label={t('卖出仓位')} value={draft.sellPct} onChange={(sellPct) => patch({ sellPct })} />
          <PercentField
            label={t('仓位上限')}
            value={draft.maxPositionPct}
            onChange={(maxPositionPct) => patch({ maxPositionPct })}
          />
        </div>
        <div className="row">
          <PercentField label={t('止损')} value={draft.stopLossPct} onChange={(stopLossPct) => patch({ stopLossPct })} />
          <PercentField
            label={t('止盈')}
            value={draft.takeProfitPct}
            onChange={(takeProfitPct) => patch({ takeProfitPct })}
          />
          <PercentField
            label={t('移动止损')}
            value={draft.trailStopPct}
            onChange={(trailStopPct) => patch({ trailStopPct })}
          />
        </div>
      </section>
    </div>
  )
}

function RuleEditor({
  title,
  tone,
  op,
  rules,
  refs,
  indicators,
  onOp,
  onChange,
}: {
  title: string
  tone: string
  op: string
  rules: ConditionDraft[]
  refs: string[]
  indicators: IndicatorSpec[]
  onOp: (value: string) => void
  onChange: (rules: ConditionDraft[]) => void
}) {
  const updateRule = (index: number, patch: Partial<ConditionDraft>) =>
    onChange(rules.map((item, rowIndex) => (rowIndex === index ? { ...item, ...patch } : item)))

  return (
    <section className="section">
      <div className="section-head">
        <h2>
          <i className={`dot ${tone}`} />
          {title}
        </h2>
        {rules.length > 1 ? (
          <div className="segmented" role="group" aria-label={t('{0}组合方式', title)}>
            <button type="button" className={op !== 'any' ? 'active' : ''} onClick={() => onOp('all')}>
              {t('全部满足')}
            </button>
            <button type="button" className={op === 'any' ? 'active' : ''} onClick={() => onOp('any')}>
              {t('任一满足')}
            </button>
          </div>
        ) : null}
      </div>
      <div className="rows">
        {rules.map((rule, index) => (
          <div className="row" key={index}>
            {rules.length > 1 ? <span className="joiner">{index === 0 ? t('当') : op === 'any' ? t('或') : t('且')}</span> : null}
            <RefSelect
              label={t('比较对象')}
              value={rule.left}
              refs={refs}
              indicators={indicators}
              onChange={(left) => updateRule(index, { left })}
            />
            <Select
              label={t('关系')}
              value={rule.type}
              options={RULE_TYPES.map((type) => ({ value: type.value, label: t(type.label) }))}
              onChange={(type) => updateRule(index, { type })}
            />
            {rule.type === 'rising' || rule.type === 'falling' ? null : (
              <>
                <RefSelect
                  label={t('比较目标')}
                  value={rule.rightKind === 'ref' ? rule.rightRef : ''}
                  refs={refs}
                  indicators={indicators}
                  fixedOption={t('固定数值')}
                  onChange={(value) =>
                    updateRule(index, value ? { rightKind: 'ref', rightRef: value } : { rightKind: 'value' })
                  }
                />
                {rule.rightKind === 'value' ? (
                  <input
                    className="num"
                    aria-label={t('数值')}
                    inputMode="decimal"
                    value={rule.rightValue}
                    onChange={(event) => updateRule(index, { rightValue: event.target.value })}
                  />
                ) : null}
              </>
            )}
            {rules.length > 1 ? (
              <RemoveButton label={t('删除条件')} onClick={() => onChange(rules.filter((_, i) => i !== index))} />
            ) : null}
          </div>
        ))}
      </div>
      <button
        type="button"
        className="link-btn"
        onClick={() => onChange([...rules, defaultCondition('gt', indicators[0]?.id ?? 'close', '0')])}
      >
        {t('+ 添加条件')}
      </button>
    </section>
  )
}

function RefSelect({
  label,
  value,
  refs,
  indicators,
  fixedOption,
  onChange,
}: {
  label: string
  value: string
  refs: string[]
  indicators: IndicatorSpec[]
  fixedOption?: string
  onChange: (value: string) => void
}) {
  const option = (ref: string, group?: string) => ({ value: ref, label: refLabel(ref, indicators), group })
  const options = [
    ...(fixedOption ? [{ value: '', label: fixedOption }] : []),
    ...(value && !refs.includes(value) ? [option(value)] : []),
    ...refs.filter((ref) => !PRICE_LABELS[ref]).map((ref) => option(ref, t('指标'))),
    ...refs.filter((ref) => PRICE_LABELS[ref]).map((ref) => option(ref, t('行情数据'))),
  ]
  return <Select label={label} value={value} options={options} onChange={onChange} />
}

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className="icon-btn" aria-label={label} title={label} onClick={onClick}>
      ×
    </button>
  )
}

function PercentField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="inline-field">
      <span>{label}</span>
      <input
        className="num"
        inputMode="decimal"
        value={value}
        placeholder={t('不设')}
        onChange={(event) => onChange(event.target.value)}
      />
      <span>%</span>
    </label>
  )
}

function NumberField({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  // Keep the raw text while typing so the field can be cleared or hold "2.".
  const [text, setText] = useState<string | null>(null)
  return (
    <label className="inline-field">
      <span>{label}</span>
      <input
        className="num"
        inputMode="decimal"
        value={text ?? String(value)}
        onChange={(event) => {
          setText(event.target.value)
          onChange(Number(event.target.value) || 0)
        }}
        onBlur={() => setText(null)}
      />
    </label>
  )
}
