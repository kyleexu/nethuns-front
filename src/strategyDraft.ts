import type { IndicatorSpec, RuleSpec, SavedStrategy, StrategyWrite } from './types'

export type ConditionDraft = {
  type: string
  left: string
  rightKind: 'ref' | 'value'
  rightRef: string
  rightValue: string
}

export type StrategyDraft = {
  name: string
  indicators: IndicatorSpec[]
  entryOp: string
  exitOp: string
  entry: ConditionDraft[]
  exit: ConditionDraft[]
  stopLossPct: string
  takeProfitPct: string
}

export const INDICATOR_TYPES = ['RSI', 'SMA', 'EMA', 'MACD', 'BOLL', 'ATR', 'PRICE'] as const
export const RULE_TYPES = [
  { value: 'crossDown', label: '下穿' },
  { value: 'crossUp', label: '上穿' },
  { value: 'lt', label: '小于' },
  { value: 'gt', label: '大于' },
  { value: 'lte', label: '小于等于' },
  { value: 'gte', label: '大于等于' },
  { value: 'rising', label: '上升' },
  { value: 'falling', label: '下降' },
] as const

export function emptyDraft(): StrategyDraft {
  return {
    name: '',
    indicators: [defaultIndicator('rsi', 'RSI')],
    entryOp: 'all',
    exitOp: 'all',
    entry: [defaultCondition('crossDown', 'rsi', '30')],
    exit: [defaultCondition('crossUp', 'rsi', '70')],
    stopLossPct: '',
    takeProfitPct: '',
  }
}

export function draftFromStrategy(strategy: SavedStrategy): StrategyDraft {
  const entry = fromRuleGroup(strategy.entry)
  const exit = fromRuleGroup(strategy.exit)
  return {
    name: strategy.name,
    indicators: strategy.indicators?.length ? strategy.indicators : [defaultIndicator('rsi', 'RSI')],
    entryOp: entry.op,
    exitOp: exit.op,
    entry: entry.rules,
    exit: exit.rules,
    stopLossPct: strategy.stopLossPct == null ? '' : String(strategy.stopLossPct),
    takeProfitPct: strategy.takeProfitPct == null ? '' : String(strategy.takeProfitPct),
  }
}

export function toStrategyWrite(draft: StrategyDraft): StrategyWrite {
  return {
    name: draft.name.trim(),
    indicators: draft.indicators,
    entry: toRuleGroup(draft.entryOp, draft.entry),
    exit: toRuleGroup(draft.exitOp, draft.exit),
    stopLossPct: optionalNumber(draft.stopLossPct),
    takeProfitPct: optionalNumber(draft.takeProfitPct),
  }
}

export function draftKey(draft: StrategyDraft): string {
  return JSON.stringify(toStrategyWrite(draft))
}

export function applyPreset(name: 'rsi' | 'sma' | 'macd', currentName = ''): StrategyDraft {
  if (name === 'rsi') {
    return {
      ...emptyDraft(),
      name: currentName || 'RSI 下穿30买、上穿70卖',
    }
  }
  if (name === 'sma') {
    return {
      name: currentName || 'SMA5 上穿 SMA20',
      indicators: [defaultIndicator('fast', 'SMA', 5), defaultIndicator('slow', 'SMA', 20)],
      entryOp: 'all',
      exitOp: 'all',
      entry: [defaultCondition('crossUp', 'fast', undefined, 'slow')],
      exit: [defaultCondition('crossDown', 'fast', undefined, 'slow')],
      stopLossPct: '',
      takeProfitPct: '',
    }
  }
  return {
    name: currentName || 'MACD 上穿信号线',
    indicators: [defaultIndicator('macd', 'MACD')],
    entryOp: 'all',
    exitOp: 'all',
    entry: [defaultCondition('crossUp', 'macd', undefined, 'macd.signal')],
    exit: [defaultCondition('crossDown', 'macd', undefined, 'macd.signal')],
    stopLossPct: '',
    takeProfitPct: '',
  }
}

export function defaultIndicator(id: string, type: string, period?: number): IndicatorSpec {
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

export function defaultPeriod(type: string): number {
  if (type === 'RSI') return 6
  if (type === 'ATR') return 14
  return 20
}

export function defaultCondition(type: string, left: string, rightValue?: string, rightRef?: string): ConditionDraft {
  return {
    type,
    left,
    rightKind: rightRef ? 'ref' : 'value',
    rightRef: rightRef ?? 'close',
    rightValue: rightValue ?? '0',
  }
}

export function indicatorRefs(indicators: IndicatorSpec[]): string[] {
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

export function nextId(indicators: IndicatorSpec[], prefix: string): string {
  let index = indicators.length + 1
  let id = `${prefix}${index}`
  while (indicators.some((item) => item.id === id)) {
    index += 1
    id = `${prefix}${index}`
  }
  return id
}

export function toRuleGroup(op: string, rules: ConditionDraft[]): RuleSpec {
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

export function optionalNumber(raw: string): number | undefined {
  if (!raw.trim()) {
    return undefined
  }
  const value = Number(raw)
  return Number.isFinite(value) ? value : undefined
}

export function strategySummary(strategy: SavedStrategy): string {
  const indicators = (strategy.indicators ?? []).map(indicatorLabel).join('，')
  return indicators || '未设置指标'
}

export function ruleSummary(spec: RuleSpec | null | undefined): string {
  if (!spec) {
    return '未设置'
  }
  if (spec.op && spec.rules?.length) {
    const joiner = spec.op === 'any' || spec.op === 'or' ? ' 或 ' : ' 且 '
    return spec.rules.map(ruleSummary).join(joiner)
  }
  const relation = RULE_TYPES.find((item) => item.value === spec.type)?.label ?? spec.type ?? ''
  if (spec.type === 'rising' || spec.type === 'falling') {
    return `${spec.left ?? ''} ${relation}`
  }
  return `${spec.left ?? ''} ${relation} ${spec.right ?? ''}`
}

function indicatorLabel(item: IndicatorSpec): string {
  if (item.type === 'MACD') {
    return `${item.id} MACD(${item.fast ?? 12},${item.slow ?? 26},${item.signal ?? 9})`
  }
  if (item.type === 'BOLL') {
    return `${item.id} BOLL(${item.period ?? 20},${item.multiplier ?? 2})`
  }
  if (item.type === 'PRICE') {
    return `${item.id} ${item.source ?? 'CLOSE'}`
  }
  return `${item.id} ${item.type}${item.period ? `(${item.period})` : ''}`
}

function fromRuleGroup(spec: RuleSpec | null | undefined): { op: string; rules: ConditionDraft[] } {
  if (!spec) {
    return { op: 'all', rules: [defaultCondition('gt', 'close', '0')] }
  }
  if (spec.op && spec.rules?.length) {
    return {
      op: spec.op === 'any' || spec.op === 'or' ? 'any' : 'all',
      rules: spec.rules.map(fromRule),
    }
  }
  return { op: 'all', rules: [fromRule(spec)] }
}

function fromRule(spec: RuleSpec): ConditionDraft {
  const right = spec.right
  const rightIsRef = typeof right === 'string' && Number.isNaN(Number(right))
  return {
    type: spec.type ?? 'gt',
    left: spec.left == null ? 'close' : String(spec.left),
    rightKind: rightIsRef ? 'ref' : 'value',
    rightRef: rightIsRef ? String(right) : 'close',
    rightValue: right == null || rightIsRef ? '0' : String(right),
  }
}
