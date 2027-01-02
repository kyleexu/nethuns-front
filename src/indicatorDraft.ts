import { t } from './i18n'
import { formulaValid, parseFormula, type FormulaRef } from './formulaExpr'
import { INDICATOR_TYPES, PRICE_LABELS, defaultIndicator, defaultPeriod, indicatorLabel } from './strategyDraft'
import type { IndicatorInput, IndicatorWrite, SavedIndicator } from './types'

export type IndicatorDraft = {
  name: string
  kind: 'RAW' | 'COMBO'
  type: string
  source: string
  period: string
  fast: string
  slow: string
  signal: string
  multiplier: string
  line: string
  formula: string
  inputs: IndicatorInput[]
}

const RESERVED_ALIASES = new Set(['close', 'open', 'high', 'low', 'volume', 'score'])

export function emptyIndicatorDraft(kind: 'RAW' | 'COMBO' = 'COMBO'): IndicatorDraft {
  const spec = defaultIndicator('rsi', 'RSI')
  return {
    name: '',
    kind,
    type: spec.type,
    source: spec.source ?? 'close',
    period: String(spec.period ?? defaultPeriod(spec.type)),
    fast: '12',
    slow: '26',
    signal: '9',
    multiplier: '2',
    line: '',
    formula: '',
    inputs: [{ alias: 'a', indicatorId: '' }],
  }
}

export function draftFromIndicator(indicator: SavedIndicator): IndicatorDraft {
  return {
    name: indicator.name,
    kind: indicator.kind === 'COMBO' ? 'COMBO' : 'RAW',
    type: indicator.type ?? 'RSI',
    source: indicator.source ?? (indicator.type === 'PRICE' ? 'CLOSE' : 'close'),
    period: String(indicator.period ?? defaultPeriod(indicator.type ?? 'RSI')),
    fast: String(indicator.fast ?? (indicator.type === 'KDJ' ? 3 : 12)),
    slow: String(indicator.slow ?? (indicator.type === 'KDJ' ? 3 : 26)),
    signal: String(indicator.signal ?? 9),
    multiplier: String(indicator.multiplier ?? 2),
    line: indicator.line ?? '',
    formula: indicator.formula ?? '',
    inputs: indicator.inputs?.length ? indicator.inputs : [{ alias: 'a', indicatorId: '' }],
  }
}

export function toIndicatorWrite(draft: IndicatorDraft): IndicatorWrite {
  if (draft.kind === 'COMBO') {
    return {
      name: draft.name.trim(),
      kind: 'COMBO',
      formula: draft.formula.trim(),
      inputs: draft.inputs.map((item) => ({ alias: item.alias.trim(), indicatorId: item.indicatorId })),
    }
  }
  const write: IndicatorWrite = {
    name: draft.name.trim(),
    kind: 'RAW',
    type: draft.type,
  }
  if (draft.type === 'MACD') {
    write.fast = Number(draft.fast)
    write.slow = Number(draft.slow)
    write.signal = Number(draft.signal)
    if (draft.line) {
      write.line = draft.line
    }
    return write
  }
  if (draft.type === 'PRICE') {
    write.source = draft.source.toUpperCase()
    return write
  }
  if (draft.type === 'OBV') {
    return write
  }
  write.period = Number(draft.period)
  if (draft.type === 'BOLL') {
    write.multiplier = Number(draft.multiplier)
    if (draft.line) {
      write.line = draft.line
    }
  }
  if (draft.type === 'SMA' || draft.type === 'EMA') {
    write.source = draft.source || 'close'
  }
  if (draft.type === 'KDJ') {
    write.fast = Number(draft.fast)
    write.slow = Number(draft.slow)
  }
  if (draft.line) {
    write.line = draft.line
  }
  return write
}

export function validateIndicatorDraft(draft: IndicatorDraft, selfId?: string, refs: FormulaRef[] = []): string | null {
  if (!draft.name.trim()) {
    return t('请填写指标名称')
  }
  if (draft.kind === 'RAW') {
    if (!INDICATOR_TYPES.some((item) => item.value === draft.type)) {
      return t('请选择指标类型')
    }
    if (draft.type === 'MACD') {
      for (const [label, raw] of [
        [t('快线'), draft.fast],
        [t('慢线'), draft.slow],
        [t('信号'), draft.signal],
      ] as const) {
        if (!/^\d+$/.test(raw.trim()) || Number(raw) < 1) {
          return t('{0} 的周期需要是大于 0 的整数', label)
        }
      }
      return null
    }
    if (draft.type === 'KDJ') {
      for (const [label, raw] of [
        [t('指标周期'), draft.period],
        [t('K 平滑'), draft.fast],
        [t('D 平滑'), draft.slow],
      ] as const) {
        if (!/^\d+$/.test(raw.trim()) || Number(raw) < 1) {
          return t('{0} 的周期需要是大于 0 的整数', label)
        }
      }
      return null
    }
    if (draft.type !== 'PRICE' && draft.type !== 'OBV' && (!/^\d+$/.test(draft.period.trim()) || Number(draft.period) < 1)) {
      return t('{0} 的周期需要是大于 0 的整数', t('指标周期'))
    }
    if (draft.type === 'BOLL' && !(Number(draft.multiplier) > 0)) {
      return t('布林带倍数需要大于 0')
    }
    return null
  }
  if (!draft.formula.trim()) {
    return t('请填写组合公式')
  }
  const tokens = parseFormula(draft.formula)
  if (!tokens || !formulaValid(tokens, refs)) {
    return t('计算式不合法')
  }
  if (draft.inputs.length === 0) {
    return t('组合指标至少需要一个输入')
  }
  const aliases = new Set<string>()
  for (const input of draft.inputs) {
    const alias = input.alias.trim()
    if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(alias)) {
      return t('输入别名需要以字母开头')
    }
    if (RESERVED_ALIASES.has(alias.toLowerCase())) {
      return t('输入别名不能使用 {0}', alias)
    }
    if (aliases.has(alias)) {
      return t('输入别名重复：{0}', alias)
    }
    aliases.add(alias)
    if (!input.indicatorId) {
      return t('请选择输入指标')
    }
    if (selfId && input.indicatorId === selfId) {
      return t('组合指标不能引用自己')
    }
  }
  return null
}

export function indicatorKindLabel(kind: string): string {
  return kind === 'COMBO' ? t('组合指标') : t('原始指标')
}

export function savedIndicatorSummary(indicator: SavedIndicator): string {
  if (indicator.kind === 'COMBO') {
    return indicator.formula?.trim() || t('未设置公式')
  }
  return indicatorLabel({
    id: indicator.id,
    type: indicator.type ?? 'RSI',
    source: indicator.source,
    period: indicator.period,
    fast: indicator.fast,
    slow: indicator.slow,
    signal: indicator.signal,
    multiplier: indicator.multiplier,
    name: indicator.name,
  })
}

export function rawSourceOptions(type: string): { value: string; label: string }[] {
  if (type === 'PRICE') {
    return Object.entries(PRICE_LABELS).map(([value, label]) => ({ value: value.toUpperCase(), label: t(label) }))
  }
  return Object.entries(PRICE_LABELS).map(([value, label]) => ({ value, label: t(label) }))
}

export function nextAlias(inputs: IndicatorInput[]): string {
  for (let index = 0; index < 26; index += 1) {
    const alias = String.fromCharCode(97 + index)
    if (!inputs.some((item) => item.alias === alias)) {
      return alias
    }
  }
  return `v${inputs.length + 1}`
}
