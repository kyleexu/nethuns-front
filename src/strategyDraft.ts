import { t, type MessageKey } from './i18n'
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
  buyPct: string
  addPct: string
  sellPct: string
  maxPositionPct: string
  trailStopPct: string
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

export const PRICE_LABELS: Record<string, MessageKey> = {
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
    buyPct: '100',
    addPct: '100',
    sellPct: '100',
    maxPositionPct: '100',
    trailStopPct: '',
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
    buyPct: strategy.buyPct == null ? '100' : String(strategy.buyPct),
    addPct: strategy.addPct == null ? (strategy.buyPct == null ? '100' : String(strategy.buyPct)) : String(strategy.addPct),
    sellPct: strategy.sellPct == null ? '100' : String(strategy.sellPct),
    maxPositionPct: strategy.maxPositionPct == null ? '100' : String(strategy.maxPositionPct),
    trailStopPct: strategy.trailStopPct == null ? '' : String(strategy.trailStopPct),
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
    buyPct: optionalNumber(draft.buyPct) ?? 100,
    addPct: optionalNumber(draft.addPct) ?? 100,
    sellPct: optionalNumber(draft.sellPct) ?? 100,
    maxPositionPct: optionalNumber(draft.maxPositionPct) ?? 100,
    trailStopPct: optionalNumber(draft.trailStopPct),
  }
}

export function draftKey(draft: StrategyDraft): string {
  return JSON.stringify(toStrategyWrite(draft))
}

export function applyPreset(name: PresetName, currentName = ''): StrategyDraft {
  if (name === 'rsi') {
    return {
      ...emptyDraft(),
      name: currentName || t('RSI 下穿30买、上穿70卖'),
    }
  }
  if (name === 'sma') {
    return {
      name: currentName || t('SMA5 上穿 SMA20'),
      indicators: [defaultIndicator('fast', 'SMA', 5), defaultIndicator('slow', 'SMA', 20)],
      entryOp: 'all',
      exitOp: 'all',
      entry: [defaultCondition('crossUp', 'fast', undefined, 'slow')],
      exit: [defaultCondition('crossDown', 'fast', undefined, 'slow')],
      stopLossPct: '',
      takeProfitPct: '',
      buyPct: '100',
      addPct: '100',
      sellPct: '100',
      maxPositionPct: '100',
      trailStopPct: '',
    }
  }
  return {
    name: currentName || t('MACD 上穿信号线'),
    indicators: [defaultIndicator('macd', 'MACD')],
    entryOp: 'all',
    exitOp: 'all',
    entry: [defaultCondition('crossUp', 'macd', undefined, 'macd.signal')],
    exit: [defaultCondition('crossDown', 'macd', undefined, 'macd.signal')],
    stopLossPct: '',
    takeProfitPct: '',
    buyPct: '100',
    addPct: '100',
    sellPct: '100',
    maxPositionPct: '100',
    trailStopPct: '',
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
    return t('请填写策略名称')
  }
  if (draft.indicators.length === 0) {
    return t('请至少添加一个指标')
  }
  for (const item of draft.indicators) {
    const periods = [item.period, item.fast, item.slow, item.signal].filter((value) => value != null)
    if (periods.some((value) => !Number.isInteger(value) || value < 1)) {
      return t('{0} 的周期需要是大于 0 的整数', indicatorLabel(item))
    }
    if (item.multiplier != null && !(item.multiplier > 0)) {
      return t('布林带倍数需要大于 0')
    }
  }
  const refs = indicatorRefs(draft.indicators)
  for (const [index, item] of draft.indicators.entries()) {
    if ((item.type === 'SMA' || item.type === 'EMA') && item.source) {
      const allowed = indicatorRefs(draft.indicators.slice(0, index))
      if (!allowed.includes(item.source)) {
        return t('{0} 的计算来源需要排在它前面', indicatorLabel(item))
      }
    }
  }
  for (const [label, rules] of [
    [t('买入'), draft.entry],
    [t('卖出'), draft.exit],
  ] as const) {
    if (rules.length === 0) {
      return t('请至少添加一个{0}条件', label)
    }
    for (const rule of rules) {
      if (!refs.includes(rule.left)) {
        return t('{0}条件引用了不存在的指标', label)
      }
      if (rule.type === 'rising' || rule.type === 'falling') {
        continue
      }
      if (rule.rightKind === 'ref' && !refs.includes(rule.rightRef)) {
        return t('{0}条件引用了不存在的指标', label)
      }
      if (rule.rightKind === 'value' && (!rule.rightValue.trim() || !Number.isFinite(Number(rule.rightValue)))) {
        return t('请填写{0}条件的数值', label)
      }
    }
  }
  for (const [label, raw] of [
    [t('止损'), draft.stopLossPct],
    [t('止盈'), draft.takeProfitPct],
    [t('移动止损'), draft.trailStopPct],
  ]) {
    if (raw.trim() && !(Number(raw) > 0)) {
      return t('{0}需要是大于 0 的数字', label)
    }
  }
  for (const [label, raw] of [
    [t('买入仓位'), draft.buyPct],
    [t('加仓比例'), draft.addPct],
    [t('卖出仓位'), draft.sellPct],
    [t('仓位上限'), draft.maxPositionPct],
  ] as const) {
    const value = Number(raw)
    if (!raw.trim() || !Number.isInteger(value) || value < 5 || value > 100 || value % 5 !== 0) {
      return t('{0}需要是 5 到 100 且为 5 的倍数', label)
    }
  }
  return null
}

export function strategySummary(strategy: SavedStrategy): string {
  const indicators = (strategy.indicators ?? []).map(indicatorLabel).join(t('、'))
  return indicators || t('未设置指标')
}

export function strategyDescription(strategy: SavedStrategy): string {
  return [
    strategySummary(strategy),
    `${t('买入')}：${ruleSummary(strategy.entry, strategy.indicators)}`,
    `${t('卖出')}：${ruleSummary(strategy.exit, strategy.indicators)}`,
    riskSummary(strategy),
  ].join(t('。'))
}

export function ruleSummary(spec: RuleSpec | null | undefined, indicators: IndicatorSpec[] = []): string {
  if (!spec) {
    return t('未设置')
  }
  if (spec.op && spec.rules?.length) {
    const joiner = spec.op === 'any' || spec.op === 'or' ? ` ${t('或')} ` : ` ${t('且')} `
    return spec.rules.map((rule) => ruleSummary(rule, indicators)).join(joiner)
  }
  const known = RULE_TYPES.find((item) => item.value === spec.type)
  const relation = known ? t(known.label) : (spec.type ?? '')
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
    return t(PRICE_LABELS[ref])
  }
  const [id, line] = ref.split('.')
  const item = indicators.find((candidate) => candidate.id === id)
  if (!item) {
    return ref
  }
  const sameLabel = indicators.filter((other) => indicatorLabel(other) === indicatorLabel(item))
  const suffix = sameLabel.length > 1 ? ` #${sameLabel.indexOf(item) + 1}` : ''
  const base = indicatorLabel(item) + suffix
  const lines: Record<string, MessageKey> = { signal: '信号线', hist: '柱', upper: '上轨', lower: '下轨' }
  if (line) {
    return `${base} ${lines[line] ? t(lines[line]) : line}`
  }
  return item.type === 'BOLL' ? `${base} ${t('中轨')}` : base
}

export function indicatorName(item: IndicatorSpec, indicators: IndicatorSpec[]): string {
  return item.type === 'BOLL' ? indicatorLabel(item) : refLabel(item.id, indicators)
}

function indicatorLabel(item: IndicatorSpec): string {
  if (item.type === 'MACD') {
    return `MACD(${item.fast ?? 12},${item.slow ?? 26},${item.signal ?? 9})`
  }
  if (item.type === 'BOLL') {
    return `BOLL(${item.period ?? 20},${item.multiplier ?? 2})`
  }
  if (item.type === 'PRICE') {
    const price = PRICE_LABELS[(item.source ?? 'CLOSE').toLowerCase()]
    return price ? t(price) : (item.source ?? t('价格'))
  }
  const label = `${item.type}(${item.period ?? (item.type === 'RSI' || item.type === 'ATR' ? 14 : 20)})`
  const source = (item.source ?? 'close').toLowerCase()
  return (item.type === 'SMA' || item.type === 'EMA') && source !== 'close'
    ? `${label}·${PRICE_LABELS[source] ? t(PRICE_LABELS[source]) : item.source}`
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
      t('买入仓位 {0}%', strategy.buyPct ?? 100),
      t('加仓比例 {0}%', strategy.addPct ?? strategy.buyPct ?? 100),
      t('卖出仓位 {0}%', strategy.sellPct ?? 100),
      t('仓位上限 {0}%', strategy.maxPositionPct ?? 100),
      strategy.stopLossPct != null ? t('止损 {0}%', strategy.stopLossPct) : '',
      strategy.takeProfitPct != null ? t('止盈 {0}%', strategy.takeProfitPct) : '',
      strategy.trailStopPct != null ? t('移动止损 {0}%', strategy.trailStopPct) : '',
    ]
      .filter(Boolean)
      .join(t('，'))
  )
}

export function stopSummary(strategy: StrategyWrite): string {
  const parts = [
    strategy.stopLossPct != null ? t('止损 {0}%', strategy.stopLossPct) : '',
    strategy.takeProfitPct != null ? t('止盈 {0}%', strategy.takeProfitPct) : '',
  ].filter(Boolean)
  return parts.length > 0 ? parts.join(t('，')) : t('未设置')
}

export function ruleList(spec: RuleSpec | null | undefined, indicators: IndicatorSpec[] = []) {
  const grouped = !!spec?.op && !!spec.rules?.length
  const rules = grouped ? (spec?.rules ?? []) : spec ? [spec] : []
  return {
    any: spec?.op === 'any' || spec?.op === 'or',
    joiner: spec?.op === 'any' || spec?.op === 'or' ? t('或') : t('且'),
    items: rules.map((rule) => ruleSummary(rule, indicators)),
  }
}
