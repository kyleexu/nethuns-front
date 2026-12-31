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

export const INDICATOR_TYPES = [
  { value: 'RSI', label: 'RSI 相对强弱' },
  { value: 'SMA', label: 'SMA 简单均线' },
  { value: 'EMA', label: 'EMA 指数均线' },
  { value: 'MACD', label: 'MACD' },
  { value: 'BOLL', label: 'BOLL 布林带' },
  { value: 'ATR', label: 'ATR 真实波幅' },
  { value: 'PRICE', label: '价格' },
] as const

export const PRICE_LABELS: Record<string, string> = {
  close: '收盘价',
  open: '开盘价',
  high: '最高价',
  low: '最低价',
  volume: '成交量',
}

export const PRESETS = [
  { value: 'rsi', label: 'RSI 超买超卖' },
  { value: 'sma', label: '均线交叉' },
  { value: 'macd', label: 'MACD 金叉死叉' },
] as const

export type PresetName = (typeof PRESETS)[number]['value']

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

export function applyPreset(name: PresetName, currentName = ''): StrategyDraft {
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
  let index = 1
  let id = prefix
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

export function validateDraft(draft: StrategyDraft): string | null {
  if (!draft.name.trim()) {
    return '请填写策略名称'
  }
  if (draft.indicators.length === 0) {
    return '请至少添加一个指标'
  }
  for (const item of draft.indicators) {
    const periods = [item.period, item.fast, item.slow, item.signal].filter((value) => value != null)
    if (periods.some((value) => !Number.isInteger(value) || value < 1)) {
      return `${indicatorLabel(item)} 的周期需要是大于 0 的整数`
    }
    if (item.multiplier != null && !(item.multiplier > 0)) {
      return '布林带倍数需要大于 0'
    }
  }
  const refs = indicatorRefs(draft.indicators)
  for (const [index, item] of draft.indicators.entries()) {
    if ((item.type === 'SMA' || item.type === 'EMA') && item.source) {
      const allowed = indicatorRefs(draft.indicators.slice(0, index))
      if (!allowed.includes(item.source)) {
        return `${indicatorLabel(item)} 的计算来源需要排在它前面`
      }
    }
  }
  for (const [label, rules] of [
    ['买入', draft.entry],
    ['卖出', draft.exit],
  ] as const) {
    if (rules.length === 0) {
      return `请至少添加一个${label}条件`
    }
    for (const rule of rules) {
      if (!refs.includes(rule.left)) {
        return `${label}条件引用了不存在的指标`
      }
      if (rule.type === 'rising' || rule.type === 'falling') {
        continue
      }
      if (rule.rightKind === 'ref' && !refs.includes(rule.rightRef)) {
        return `${label}条件引用了不存在的指标`
      }
      if (rule.rightKind === 'value' && (!rule.rightValue.trim() || !Number.isFinite(Number(rule.rightValue)))) {
        return `请填写${label}条件的数值`
      }
    }
  }
  for (const [label, raw] of [
    ['止损', draft.stopLossPct],
    ['止盈', draft.takeProfitPct],
  ]) {
    if (raw.trim() && !(Number(raw) > 0)) {
      return `${label}需要是大于 0 的数字`
    }
  }
  return null
}

export function strategySummary(strategy: SavedStrategy): string {
  const indicators = (strategy.indicators ?? []).map(indicatorLabel).join('、')
  return indicators || '未设置指标'
}

export function ruleSummary(spec: RuleSpec | null | undefined, indicators: IndicatorSpec[] = []): string {
  if (!spec) {
    return '未设置'
  }
  if (spec.op && spec.rules?.length) {
    const joiner = spec.op === 'any' || spec.op === 'or' ? ' 或 ' : ' 且 '
    return spec.rules.map((rule) => ruleSummary(rule, indicators)).join(joiner)
  }
  const relation = RULE_TYPES.find((item) => item.value === spec.type)?.label ?? spec.type ?? ''
  const left = operandLabel(spec.left, indicators)
  if (spec.type === 'rising' || spec.type === 'falling') {
    return `${left} ${relation}`
  }
  return `${left} ${relation} ${operandLabel(spec.right, indicators)}`
}

function operandLabel(value: string | number | null | undefined, indicators: IndicatorSpec[]): string {
  if (value == null) {
    return ''
  }
  if (typeof value === 'number' || !Number.isNaN(Number(value))) {
    return String(value)
  }
  return refLabel(value, indicators)
}

export function refLabel(ref: string, indicators: IndicatorSpec[]): string {
  if (PRICE_LABELS[ref]) {
    return PRICE_LABELS[ref]
  }
  const [id, line] = ref.split('.')
  const item = indicators.find((candidate) => candidate.id === id)
  if (!item) {
    return ref
  }
  const sameLabel = indicators.filter((other) => indicatorLabel(other) === indicatorLabel(item))
  const suffix = sameLabel.length > 1 ? ` #${sameLabel.indexOf(item) + 1}` : ''
  const base = indicatorLabel(item) + suffix
  const lines: Record<string, string> = { signal: '信号线', hist: '柱', upper: '上轨', lower: '下轨' }
  if (line) {
    return `${base} ${lines[line] ?? line}`
  }
  return item.type === 'BOLL' ? `${base} 中轨` : base
}

function indicatorLabel(item: IndicatorSpec): string {
  if (item.type === 'MACD') {
    return `MACD(${item.fast ?? 12},${item.slow ?? 26},${item.signal ?? 9})`
  }
  if (item.type === 'BOLL') {
    return `BOLL(${item.period ?? 20},${item.multiplier ?? 2})`
  }
  if (item.type === 'PRICE') {
    return PRICE_LABELS[(item.source ?? 'CLOSE').toLowerCase()] ?? item.source ?? '价格'
  }
  const label = `${item.type}(${item.period ?? (item.type === 'RSI' || item.type === 'ATR' ? 14 : 20)})`
  const source = (item.source ?? 'close').toLowerCase()
  return (item.type === 'SMA' || item.type === 'EMA') && source !== 'close'
    ? `${label}·${PRICE_LABELS[source] ?? item.source}`
    : label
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

export function riskSummary(strategy: StrategyWrite): string {
  return (
    [
      strategy.stopLossPct != null ? `止损 ${strategy.stopLossPct}%` : '',
      strategy.takeProfitPct != null ? `止盈 ${strategy.takeProfitPct}%` : '',
    ]
      .filter(Boolean)
      .join('，') || '未设置'
  )
}

export function ruleList(spec: RuleSpec | null | undefined, indicators: IndicatorSpec[] = []) {
  const grouped = !!spec?.op && !!spec.rules?.length
  const rules = grouped ? (spec?.rules ?? []) : spec ? [spec] : []
  return {
    joiner: spec?.op === 'any' || spec?.op === 'or' ? '或' : '且',
    items: rules.map((rule) => ruleSummary(rule, indicators)),
  }
}
