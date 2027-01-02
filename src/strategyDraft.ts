import { t, type MessageKey } from './i18n'
import {
  conditionsOf,
  exprValid,
  singleExpr,
  specFromTokens,
  tokensFromSpec,
  type ExprToken,
} from './ruleExpr'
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
  entry: ExprToken[]
  exit: ExprToken[]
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
  { value: 'DONCHIAN', label: '区间高低' },
  { value: 'KDJ', label: 'KDJ' },
  { value: 'ROC', label: '变动率' },
  { value: 'CCI', label: 'CCI' },
  { value: 'OBV', label: 'OBV' },
  { value: 'ADX', label: 'ADX' },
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
    indicators: [],
    entry: [],
    exit: [],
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
  return {
    name: strategy.name,
    indicators: strategy.indicators ?? [],
    entry: tokensFromSpec(strategy.entry, defaultCondition('gt', 'close', '0')),
    exit: tokensFromSpec(strategy.exit, defaultCondition('gt', 'close', '0')),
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
    entry: specFromTokens(draft.entry),
    exit: specFromTokens(draft.exit),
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
  try {
    return JSON.stringify(toStrategyWrite(draft))
  } catch {
    return JSON.stringify(draft)
  }
}

export const PRESET_LIBRARY_IDS: Record<PresetName, string[]> = {
  rsi: ['sysrsi14'],
  sma: ['sysema20', 'syssma20'],
  macd: ['sysmacd', 'sysmacdsignal'],
}

export function applyPreset(name: PresetName, indicators: IndicatorSpec[], currentName = ''): StrategyDraft {
  const base = {
    ...emptyDraft(),
    name: currentName,
    indicators,
  }
  if (name === 'rsi') {
    const rsi = indicators.find((item) => item.libraryId === 'sysrsi14')?.id ?? indicators[0]?.id ?? 'close'
    return {
      ...base,
      name: currentName || t('RSI 下穿30买、上穿70卖'),
      entry: singleExpr(defaultCondition('crossDown', rsi, '30')),
      exit: singleExpr(defaultCondition('crossUp', rsi, '70')),
    }
  }
  if (name === 'sma') {
    const fast = indicators.find((item) => item.libraryId === 'sysema20')?.id ?? indicators[0]?.id ?? 'close'
    const slow = indicators.find((item) => item.libraryId === 'syssma20')?.id ?? indicators[1]?.id ?? 'close'
    return {
      ...base,
      name: currentName || t('EMA20 上穿 SMA20'),
      entry: singleExpr(defaultCondition('crossUp', fast, undefined, slow)),
      exit: singleExpr(defaultCondition('crossDown', fast, undefined, slow)),
    }
  }
  const macd = indicators.find((item) => item.libraryId === 'sysmacd')?.id ?? indicators[0]?.id ?? 'close'
  const signal = indicators.find((item) => item.libraryId === 'sysmacdsignal')?.id ?? indicators[1]?.id ?? 'close'
  return {
    ...base,
    name: currentName || t('MACD 上穿信号线'),
    entry: singleExpr(defaultCondition('crossUp', macd, undefined, signal)),
    exit: singleExpr(defaultCondition('crossDown', macd, undefined, signal)),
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
  if (type === 'DONCHIAN') {
    return { id, type, period: period ?? 20 }
  }
  if (type === 'KDJ') {
    return { id, type, period: period ?? 9, fast: 3, slow: 3 }
  }
  if (type === 'ROC') {
    return { id, type, period: period ?? 12 }
  }
  if (type === 'CCI') {
    return { id, type, period: period ?? 20 }
  }
  if (type === 'OBV') {
    return { id, type }
  }
  if (type === 'ADX') {
    return { id, type, period: period ?? 14 }
  }
  return { id, type: 'RSI', period: period ?? 6 }
}

export function defaultPeriod(type: string): number {
  if (type === 'RSI') return 6
  if (type === 'ATR' || type === 'ADX') return 14
  if (type === 'KDJ') return 9
  if (type === 'ROC') return 12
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
    if (!item.line && item.type === 'MACD') {
      refs.push(`${item.id}.signal`, `${item.id}.hist`)
    }
    if (!item.line && item.type === 'BOLL') {
      refs.push(`${item.id}.upper`, `${item.id}.lower`)
    }
    if (!item.line && item.type === 'DONCHIAN') {
      refs.push(`${item.id}.low`)
    }
    if (!item.line && item.type === 'KDJ') {
      refs.push(`${item.id}.d`, `${item.id}.j`)
    }
    if (!item.line && item.type === 'ADX') {
      refs.push(`${item.id}.plus`, `${item.id}.minus`)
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
    if (item.type === 'FORMULA') {
      if (!item.formula?.trim()) {
        return t('{0} 缺少公式', indicatorLabel(item))
      }
      continue
    }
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
  for (const [label, tokens] of [
    [t('买入'), draft.entry],
    [t('卖出'), draft.exit],
  ] as const) {
    if (!exprValid(tokens)) {
      return t('表达式不合法')
    }
    for (const rule of conditionsOf(tokens)) {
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

export function ruleSummary(spec: RuleSpec | null | undefined, indicators: IndicatorSpec[] = []): string {
  if (!spec) {
    return t('未设置')
  }
  return summarizeSpec(spec, 0, indicators)
}

function summarizeSpec(spec: RuleSpec, parentPrec: number, indicators: IndicatorSpec[]): string {
  const op = (spec.op ?? '').toLowerCase()
  if ((op === 'all' || op === 'and' || op === 'any' || op === 'or') && spec.rules?.length) {
    const kind = op === 'any' || op === 'or' ? 'or' : 'and'
    const prec = kind === 'or' ? 1 : 2
    const text = spec.rules.map((child) => summarizeSpec(child, prec, indicators)).join(` ${kind} `)
    return prec < parentPrec ? `(${text})` : text
  }
  if (spec.type) {
    return leafSummary(spec, indicators)
  }
  return t('未设置')
}

function leafSummary(spec: RuleSpec, indicators: IndicatorSpec[]): string {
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
  const lines: Record<string, MessageKey> = {
    signal: '信号线',
    hist: '柱',
    upper: '上轨',
    lower: '下轨',
    high: '最高',
    low: '最低',
    k: 'K',
    d: 'D',
    j: 'J',
    adx: 'ADX',
    plus: '+DI',
    minus: '-DI',
  }
  if (line) {
    return `${base} ${lines[line] ? t(lines[line]) : line}`
  }
  return item.type === 'BOLL' ? `${base} ${t('中轨')}` : base
}

export function indicatorName(item: IndicatorSpec, indicators: IndicatorSpec[]): string {
  return item.type === 'BOLL' ? indicatorLabel(item) : refLabel(item.id, indicators)
}

export function indicatorLabel(item: IndicatorSpec): string {
  if (item.name?.trim()) {
    return item.name.trim()
  }
  if (item.type === 'FORMULA') {
    return item.formula?.trim() || t('组合指标')
  }
  if (item.type === 'MACD') {
    return `MACD(${item.fast ?? 12},${item.slow ?? 26},${item.signal ?? 9})`
  }
  if (item.type === 'BOLL') {
    return `BOLL(${item.period ?? 20},${item.multiplier ?? 2})`
  }
  if (item.type === 'KDJ') {
    return `KDJ(${item.period ?? 9},${item.fast ?? 3},${item.slow ?? 3})`
  }
  if (item.type === 'OBV') {
    return 'OBV'
  }
  if (item.type === 'PRICE') {
    const price = PRICE_LABELS[(item.source ?? 'CLOSE').toLowerCase()]
    return price ? t(price) : (item.source ?? t('价格'))
  }
  const label = `${item.type}(${item.period ?? defaultPeriod(item.type)})`
  const source = (item.source ?? 'close').toLowerCase()
  return (item.type === 'SMA' || item.type === 'EMA') && source !== 'close'
    ? `${label}·${PRICE_LABELS[source] ? t(PRICE_LABELS[source]) : item.source}`
    : label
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

