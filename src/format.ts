import { getLang } from './i18n'
import { symbolDisplayName } from './symbolCatalog'
import type { SymbolInfo } from './types'

function missing(value: number | null | undefined): value is null | undefined {
  return value === null || value === undefined || !Number.isFinite(Number(value))
}

export function formatVolume(value: number | null | undefined): string {
  if (missing(value)) {
    return '-'
  }
  const amount = Number(value)
  if (amount >= 1_000_000_000) {
    return `${(amount / 1_000_000_000).toFixed(2)}B`
  }
  if (amount >= 1_000_000) {
    return `${(amount / 1_000_000).toFixed(2)}M`
  }
  if (amount >= 1_000) {
    return `${(amount / 1_000).toFixed(2)}K`
  }
  return formatNumber(amount, amount >= 1 ? 2 : 4)
}

export function formatNumber(value: number | null | undefined, digits = 2): string {
  if (missing(value)) {
    return '-'
  }
  return Number(value).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
}

export function formatSigned(value: number | null | undefined, digits = 2): string {
  if (missing(value)) {
    return '-'
  }
  return `${value > 0 ? '+' : ''}${formatNumber(value, digits)}`
}

export function priceDigits(value: number | null | undefined): number {
  if (value === null || value === undefined || Number.isNaN(value) || value === 0) {
    return 2
  }
  const abs = Math.abs(value)
  if (abs >= 1) {
    return 2
  }
  if (abs >= 0.01) {
    return 4
  }
  if (abs >= 0.0001) {
    return 6
  }
  return 8
}

export function formatDate(raw: string | null | undefined): string {
  const text = String(raw || '')
  if (text.length === 8) {
    return `${text.slice(0, 4)}-${text.slice(4, 6)}-${text.slice(6, 8)}`
  }
  return text || '-'
}

export function formatRange(start: string | null | undefined, end: string | null | undefined): string {
  return `${formatDate(start)} ~ ${formatDate(end)}`
}

export function formatPct(value: number | null | undefined): string {
  if (missing(value)) {
    return '-'
  }
  return `${formatNumber(value)}%`
}

export function formatSignedPct(value: number | null | undefined): string {
  if (missing(value)) {
    return '-'
  }
  return `${formatSigned(value)}%`
}

export function signedClass(value: number | null | undefined): string {
  if (value === null || value === undefined || value === 0) {
    return ''
  }
  return value > 0 ? 'pos' : 'neg'
}

export function symbolShortCode(symbol: string): string {
  if (symbol.toUpperCase().endsWith('.HK')) {
    return symbol.toUpperCase().replace('.HK', '')
  }
  if (symbol.endsWith('USD') && !symbol.endsWith('USDT') && symbol.length > 3) {
    return symbol.slice(0, -3)
  }
  return symbol
}

/** Splits a symbol into a primary label and a secondary code or quote currency. */
export function symbolParts(symbol: string, displayName?: string): { name: string; code: string } {
  const title = (displayName ?? symbolDisplayName(symbol)).trim()
  const code = symbolShortCode(symbol)
  if (title) {
    return { name: getLang() === 'en' ? code : title, code: getLang() === 'en' ? '' : code }
  }
  if (symbol.toUpperCase().endsWith('.HK')) {
    return { name: symbol.toUpperCase(), code: '' }
  }
  const quote = ['USDT'].find((item) => symbol.endsWith(item) && symbol.length > item.length)
  return quote ? { name: symbol.slice(0, -quote.length), code: `/${quote}` } : { name: symbol, code: '' }
}

export function displaySymbol(symbol: string | null | undefined, displayName?: string): string {
  if (!symbol) {
    return ''
  }
  const resolvedName = (displayName ?? symbolDisplayName(symbol)).trim()
  const { name, code } = symbolParts(symbol, resolvedName)
  if (getLang() === 'en') {
    return name
  }
  if (resolvedName && code) {
    return `${resolvedName}·${code}`
  }
  return `${name}${code}`
}

export function displaySymbolFromInfo(item?: SymbolInfo | null): string {
  return item ? displaySymbol(item.symbol, item.displayName) : ''
}

export const MARKETS = ['美股', '港股', '加密货币'] as const

export function marketOf(item: SymbolInfo): string {
  if (item.source === 'BINANCE') {
    return '加密货币'
  }
  if (item.quote === 'HKD' || item.symbol.toUpperCase().endsWith('.HK')) {
    return '港股'
  }
  return '美股'
}

export function groupSymbols(symbols: SymbolInfo[]): { market: string; items: SymbolInfo[] }[] {
  return MARKETS.map((market) => ({ market, items: symbols.filter((item) => marketOf(item) === market) })).filter(
    (group) => group.items.length > 0,
  )
}

export function formatDateTime(t: number | null | undefined): string {
  if (!t) {
    return '-'
  }
  const date = new Date(t)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}
