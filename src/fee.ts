import { t } from './i18n'
import type { FeeTemplate, SymbolInfo } from './types'

export function marketOf(symbol?: SymbolInfo | null): string {
  if (!symbol) {
    return 'US'
  }
  if (symbol.source === 'BINANCE' || symbol.quote === 'USDT') {
    return 'CRYPTO'
  }
  if (symbol.quote === 'HKD' || symbol.symbol.startsWith('HK')) {
    return 'HK'
  }
  return 'US'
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

export function defaultTemplate(templates: FeeTemplate[], market: string): FeeTemplate | undefined {
  return templates.find((item) => item.market === market) ?? templates[0]
}

export function defaultFee(templates: FeeTemplate[], market: string): { feeMode: string; feeInput: string } {
  const template = defaultTemplate(templates, market)
  if (!template) {
    return { feeMode: 'RATE', feeInput: '0.1' }
  }
  return {
    feeMode: template.feeMode === 'FIXED' ? 'FIXED' : 'RATE',
    feeInput: template.feeMode === 'FIXED' ? String(template.feeValue) : String(rateToPercent(template.feeValue)),
  }
}

export function parseFeeValue(feeMode: string, feeInput: string): number | null {
  const value = Number(feeInput)
  if (!Number.isFinite(value) || value < 0) {
    return null
  }
  if (feeMode === 'RATE' && value > 100) {
    return null
  }
  return feeMode === 'FIXED' ? value : percentToRate(value)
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
