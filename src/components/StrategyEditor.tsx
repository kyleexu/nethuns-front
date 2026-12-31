import { t } from '../i18n'
import { useEffect, useState, type DragEvent } from 'react'
import { Link } from 'react-router-dom'
import { fetchIndicatorSnapshot, fetchIndicators } from '../api'
import {
  appendOperator,
  conditionsOf,
  dropModule,
  exprValid,
  insertCondition,
  insertModule,
  mapConditions,
  moveToken,
  removeCondition,
  removeToken,
  updateCondition,
  wrapLastAtom,
  type ExprModule,
  type ExprToken,
} from '../ruleExpr'
import {
  INDICATOR_TYPES,
  PRESETS,
  PRICE_LABELS,
  RULE_TYPES,
  applyPreset,
  defaultCondition,
  defaultIndicator,
  defaultPeriod,
  indicatorLabel,
  indicatorRefs,
  refLabel,
  type ConditionDraft,
  type PresetName,
  type StrategyDraft,
} from '../strategyDraft'
import { savedIndicatorSummary } from '../indicatorDraft'
import type { IndicatorSpec, SavedIndicator } from '../types'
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
  const [library, setLibrary] = useState<SavedIndicator[]>([])
  const [picked, setPicked] = useState('')
  const [adding, setAdding] = useState(false)
  const [addError, setAddError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    fetchIndicators()
      .then((items) => {
        if (!cancelled) {
          setLibrary(items)
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLibrary([])
        }
      })
    return () => {
      cancelled = true
    }
  }, [])

  function patch(next: Partial<StrategyDraft>) {
    onChange({ ...draft, ...next })
  }

  function updateIndicator(index: number, next: Partial<IndicatorSpec>) {
    patch({
      indicators: draft.indicators.map((item, rowIndex) => (rowIndex === index ? { ...item, ...next } : item)),
    })
  }

  function replaceIndicator(index: number, next: IndicatorSpec | null) {
    const removed = next ? null : draft.indicators[index]
    const indicators = pruneBroken(
      draft.indicators.flatMap((item, rowIndex) => (rowIndex !== index ? [item] : next ? [next] : [])),
      removed,
    )
    const allowed = indicatorRefs(indicators)
    const fallback = next?.id ?? indicators[0]?.id ?? 'close'
    const fix = (ref: string) => (allowed.includes(ref) ? ref : fallback)
    const fixExpr = (tokens: ExprToken[]) =>
      mapConditions(tokens, (rule) => ({ ...rule, left: fix(rule.left), rightRef: fix(rule.rightRef) }))
    patch({
      indicators: indicators.map((item) =>
        (item.type === 'SMA' || item.type === 'EMA') && item.source && !allowed.includes(item.source)
          ? { ...item, source: 'close' }
          : item,
      ),
      entry: fixExpr(draft.entry),
      exit: fixExpr(draft.exit),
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
          {draft.indicators.map((item, index) =>
            item.libraryId ? (
              <div className="row editor-card" key={item.id || index}>
                <span className="strong">{indicatorLabel(item)}</span>
                <span className="muted">{item.type === 'FORMULA' ? t('组合指标') : item.type}</span>
                <RemoveButton label={t('删除指标')} onClick={() => replaceIndicator(index, null)} />
              </div>
            ) : (
            <div className="row editor-card" key={item.id || index}>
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
            ),
          )}
        </div>
        <div className="row">
          <Select
            label={t('从指标库选择')}
            value={picked}
            options={[
              { value: '', label: library.length ? t('请选择') : t('指标库还是空的') },
              ...library.map((item) => ({ value: item.id, label: `${item.name} · ${savedIndicatorSummary(item)}` })),
            ]}
            onChange={setPicked}
          />
          <button
            type="button"
            className="btn"
            disabled={!picked || adding}
            onClick={async () => {
              setAdding(true)
              setAddError(null)
              try {
                const snapshot = await fetchIndicatorSnapshot(picked)
                const existing = new Set(draft.indicators.map((item) => item.id))
                const added = snapshot.filter((item) => !existing.has(item.id))
                if (added.length === 0) {
                  setAddError(t('这个指标已经在策略里'))
                } else {
                  patch({ indicators: [...draft.indicators, ...added] })
                  setPicked('')
                }
              } catch (err: unknown) {
                setAddError(err instanceof Error ? err.message : t('无法加入指标'))
              } finally {
                setAdding(false)
              }
            }}
          >
            {adding ? t('加入中…') : t('+ 添加指标')}
          </button>
          <Link className="link-btn" to="/indicators/new">
            {t('去新建指标')}
          </Link>
        </div>
        {addError ? <p className="form-hint warn">{addError}</p> : null}
      </section>

      <ExprEditor
        title={t('买入条件')}
        tone="buy"
        tokens={draft.entry}
        refs={refs}
        indicators={draft.indicators}
        onChange={(entry) => patch({ entry })}
      />
      <ExprEditor
        title={t('卖出条件')}
        tone="sell"
        tokens={draft.exit}
        refs={refs}
        indicators={draft.indicators}
        onChange={(exit) => patch({ exit })}
      />

      <section className="section">
        <div className="section-head">
          <h2>{t('仓位与风控')}</h2>
        </div>
        <div className="risk-grid">
          <PercentField label={t('买入仓位')} value={draft.buyPct} onChange={(buyPct) => patch({ buyPct })} />
          <PercentField label={t('加仓比例')} value={draft.addPct} onChange={(addPct) => patch({ addPct })} />
          <PercentField label={t('卖出仓位')} value={draft.sellPct} onChange={(sellPct) => patch({ sellPct })} />
          <PercentField
            label={t('仓位上限')}
            value={draft.maxPositionPct}
            onChange={(maxPositionPct) => patch({ maxPositionPct })}
          />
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

const EXPR_MODULES: { module: ExprModule; label: string }[] = [
  { module: 'lparen', label: '(' },
  { module: 'rparen', label: ')' },
  { module: 'and', label: 'and' },
  { module: 'or', label: 'or' },
]

function ExprEditor({
  title,
  tone,
  tokens,
  refs,
  indicators,
  onChange,
}: {
  title: string
  tone: string
  tokens: ExprToken[]
  refs: string[]
  indicators: IndicatorSpec[]
  onChange: (tokens: ExprToken[]) => void
}) {
  const [overGap, setOverGap] = useState<number | null>(null)
  const conditionCount = conditionsOf(tokens).length
  const fallback = indicators[0]?.id ?? 'close'
  const fresh = () => defaultCondition('gt', fallback, '0')

  function apply(next: ExprToken[]) {
    if (next !== tokens) {
      onChange(next)
    }
  }

  function clickCondition() {
    apply(insertCondition(tokens, tokens.length, fresh()))
  }

  function clickModule(module: ExprModule) {
    if (module === 'and' || module === 'or') {
      apply(appendOperator(tokens, module, fresh()))
      return
    }
    if (module === 'lparen') {
      apply(wrapLastAtom(tokens))
      return
    }
    const closed = dropModule(tokens, tokens.length, 'rparen', fresh())
    apply(closed !== tokens ? closed : insertModule(tokens, tokens.length, 'rparen'))
  }

  function onDrop(gap: number, event: DragEvent<HTMLElement>) {
    event.preventDefault()
    event.stopPropagation()
    const data = event.dataTransfer.getData('text/plain')
    if (data === 'cond') {
      apply(insertCondition(tokens, gap, fresh()))
    } else if (data.startsWith('module:')) {
      apply(insertModule(tokens, gap, data.slice(7) as ExprModule))
    } else if (data.startsWith('token:')) {
      apply(moveToken(tokens, Number(data.slice(6)), gap))
    }
    setOverGap(null)
  }

  function startTokenDrag(index: number, event: DragEvent<HTMLElement>) {
    event.dataTransfer.setData('text/plain', `token:${index}`)
    event.dataTransfer.effectAllowed = 'move'
  }

  return (
    <section className="section">
      <div className="section-head">
        <h2>
          <i className={`dot ${tone}`} />
          {title}
        </h2>
        <div className="expr-palette">
          <span className="muted">{t('点击或拖入：')}</span>
          <button
            type="button"
            className="expr-mod expr-mod-cond"
            draggable
            onClick={clickCondition}
            onDragStart={(event) => {
              event.dataTransfer.setData('text/plain', 'cond')
              event.dataTransfer.effectAllowed = 'copy'
            }}
          >
            {t('条件')}
          </button>
          {EXPR_MODULES.map((item) => (
            <button
              key={item.module}
              type="button"
              className="expr-mod"
              draggable
              onClick={() => clickModule(item.module)}
              onDragStart={(event) => {
                event.dataTransfer.setData('text/plain', `module:${item.module}`)
                event.dataTransfer.effectAllowed = 'copy'
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>
      <div
        className={[
          'expr',
          overGap === tokens.length ? 'over-end' : '',
          exprValid(tokens) ? '' : 'invalid',
        ]
          .filter(Boolean)
          .join(' ')}
        onDragOver={(event) => {
          event.preventDefault()
          setOverGap(tokens.length)
        }}
        onDragLeave={(event) => {
          if (event.currentTarget === event.target) {
            setOverGap(null)
          }
        }}
        onDrop={(event) => onDrop(tokens.length, event)}
      >
        <ExprGap index={0} active={overGap === 0} onOver={setOverGap} onDrop={onDrop} />
        {tokens.flatMap((token, index) => [
          token.kind === 'cond' ? (
            <ConditionRow
              key={token.id}
              rule={token.rule}
              refs={refs}
              indicators={indicators}
              removable={conditionCount > 0}
              onChange={(patch) => onChange(updateCondition(tokens, token.id, patch))}
              onRemove={() => apply(removeCondition(tokens, token.id))}
              onDragStart={(event) => startTokenDrag(index, event)}
              onDropAfter={(event) => onDrop(index + 1, event)}
              onOverAfter={() => setOverGap(index + 1)}
            />
          ) : token.kind === 'and' || token.kind === 'or' ? (
            <span
              className="expr-op"
              key={`${token.kind}-${index}`}
              draggable
              onDragStart={(event) => startTokenDrag(index, event)}
              onDragOver={(event) => {
                event.preventDefault()
                event.stopPropagation()
                setOverGap(index + 1)
              }}
              onDrop={(event) => onDrop(index + 1, event)}
            >
              {token.kind}
              <button
                type="button"
                className="expr-token-x remove-corner"
                aria-label={t('删除')}
                onClick={() => apply(removeToken(tokens, index))}
              >
                ×
              </button>
            </span>
          ) : (
            <button
              key={`${token.kind}-${index}`}
              type="button"
              className="expr-paren"
              draggable
              aria-label={t('删除括号')}
              title={t('删除括号')}
              onClick={() => apply(removeToken(tokens, index))}
              onDragStart={(event) => startTokenDrag(index, event)}
              onDragOver={(event) => {
                event.preventDefault()
                event.stopPropagation()
                setOverGap(index + 1)
              }}
              onDrop={(event) => onDrop(index + 1, event)}
            >
              {token.kind === 'lparen' ? '(' : ')'}
            </button>
          ),
          <ExprGap key={`gap-${index + 1}`} index={index + 1} active={overGap === index + 1} onOver={setOverGap} onDrop={onDrop} />,
        ])}
      </div>
      {exprValid(tokens) ? null : (
        <p className="expr-error" role="alert">
          {t('表达式不合法')}
        </p>
      )}
    </section>
  )
}

function ExprGap({
  index,
  active,
  onOver,
  onDrop,
}: {
  index: number
  active: boolean
  onOver: (index: number | null) => void
  onDrop: (index: number, event: DragEvent<HTMLElement>) => void
}) {
  return (
    <div
      className={active ? 'expr-gap active' : 'expr-gap'}
      onDragOver={(event) => {
        event.preventDefault()
        event.stopPropagation()
        onOver(index)
      }}
      onDragLeave={() => onOver(null)}
      onDrop={(event) => onDrop(index, event)}
    />
  )
}

function ConditionRow({
  rule,
  refs,
  indicators,
  removable,
  onChange,
  onRemove,
  onDragStart,
  onDropAfter,
  onOverAfter,
}: {
  rule: ConditionDraft
  refs: string[]
  indicators: IndicatorSpec[]
  removable: boolean
  onChange: (patch: Partial<ConditionDraft>) => void
  onRemove: () => void
  onDragStart: (event: DragEvent<HTMLButtonElement>) => void
  onDropAfter: (event: DragEvent<HTMLDivElement>) => void
  onOverAfter: () => void
}) {
  return (
    <div
      className="row expr-cond"
      onDragOver={(event) => {
        event.preventDefault()
        event.stopPropagation()
        onOverAfter()
      }}
      onDrop={onDropAfter}
    >
      <button
        type="button"
        className="expr-handle"
        draggable
        aria-label={t('拖动')}
        title={t('拖动')}
        onDragStart={onDragStart}
      >
        ⋮⋮
      </button>
      <RefSelect
        label={t('比较对象')}
        value={rule.left}
        refs={refs}
        indicators={indicators}
        onChange={(left) => onChange({ left })}
      />
      <Select
        label={t('关系')}
        value={rule.type}
        options={RULE_TYPES.map((type) => ({ value: type.value, label: t(type.label) }))}
        onChange={(type) => onChange({ type })}
      />
      {rule.type === 'rising' || rule.type === 'falling' ? null : (
        <>
          <RefSelect
            label={t('比较目标')}
            value={rule.rightKind === 'ref' ? rule.rightRef : ''}
            refs={refs}
            indicators={indicators}
            fixedOption={t('固定数值')}
            onChange={(value) => onChange(value ? { rightKind: 'ref', rightRef: value } : { rightKind: 'value' })}
          />
          {rule.rightKind === 'value' ? (
            <input
              className="num"
              aria-label={t('数值')}
              inputMode="decimal"
              value={rule.rightValue}
              onChange={(event) => onChange({ rightValue: event.target.value })}
            />
          ) : null}
        </>
      )}
      {removable ? <RemoveButton label={t('删除条件')} onClick={onRemove} /> : null}
    </div>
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
    <button type="button" className="icon-btn remove-corner" aria-label={label} title={label} onClick={onClick}>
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

function pruneBroken(indicators: IndicatorSpec[], removed: IndicatorSpec | null | undefined): IndicatorSpec[] {
  if (!removed?.id) {
    return indicators
  }
  let current = indicators
  const gone = new Set([removed.id])
  let changed = true
  while (changed) {
    changed = false
    current = current.filter((item) => {
      if (item.type !== 'FORMULA' || !item.formula) {
        return true
      }
      for (const id of gone) {
        if (new RegExp(`\\b${id}\\b`).test(item.formula)) {
          if (item.id) {
            gone.add(item.id)
          }
          changed = true
          return false
        }
      }
      return true
    })
  }
  return current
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
