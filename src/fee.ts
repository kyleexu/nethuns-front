import { t } from './i18n'
import type { FeeTemplate, SymbolInfo } from './types'

export function marketOf(symbol?: SymbolInfo | null): string {
  if (!symbol) {
    return 'US'
  }
  if (symbol.source === 'BINANCE' || symbol.quote === 'USDT') {
    return 'CRYPTO'
  }
  if (symbol.quote === 'HKD' || symbol.symbol.toUpperCase().endsWith('.HK')) {
    return 'HK'
  }
  return 'US'
}

export function marketLabel(market: string): string {
  if (market === 'HK') {
    return t('港股')
  }
  if (market === 'CRYPTO') {
    return t('加密货币')
  }
  return t('美股')
}

export function feeModeLabel(mode: string): string {
  return mode === 'FIXED' ? t('按笔') : t('按比例')
}

export function feeValueLabel(mode: string, value: number | null | undefined): string {
  if (value == null) {
    return '-'
  }
  if (mode === 'FIXED') {
    return String(value)
  }
  return `${trimNumber(value * 100)}%`
}

export function templatesForMarket(templates: FeeTemplate[], market: string): FeeTemplate[] {
  return templates.filter((item) => item.market === market)
}

export function defaultTemplate(templates: FeeTemplate[], market: string): FeeTemplate | undefined {
  const matched = templatesForMarket(templates, market)
  return matched.find((item) => item.id.endsWith('-default')) ?? matched[0]
}

export function feeSummary(template: Pick<FeeTemplate, 'name' | 'feeMode' | 'feeValue'>): string {
  return `${template.name} · ${feeModeLabel(template.feeMode)} ${feeValueLabel(template.feeMode, template.feeValue)}`
}

export function percentToRate(percent: number): number {
  return percent / 100
}

export function rateToPercent(rate: number): number {
  return rate * 100
}

function trimNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(4).replace(/0+$/, '').replace(/\.$/, '')
}
