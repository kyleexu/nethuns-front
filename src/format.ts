import { getLang } from './i18n'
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

const SYMBOL_NAMES: Record<string, string> = {
  QQQUSD: '纳指100',
  TQQQUSD: '三倍做多纳指',
  SQQQUSD: '三倍做空纳指',
  SPYUSD: '标普500',
  AAPLUSD: '苹果',
  MSFTUSD: '微软',
  NVDAUSD: '英伟达',
  TSLAUSD: '特斯拉',
  AMZNUSD: '亚马逊',
  GOOGLUSD: '谷歌',
  METAUSD: 'Meta',
  HK00700HKD: '腾讯控股',
  HK09988HKD: '阿里巴巴',
  HK03690HKD: '美团',
  HK01810HKD: '小米集团',
  HK00005HKD: '汇丰控股',
  HK00941HKD: '中国移动',
  HK01299HKD: '友邦保险',
  HK02318HKD: '中国平安',
  HK02800HKD: '盈富基金',
}

const SYMBOL_NAMES_EN: Record<string, string> = {
  QQQUSD: 'Nasdaq-100',
  TQQQUSD: 'UltraPro',
  SQQQUSD: 'UltraPro Short',
  SPYUSD: 'S&P 500',
  AAPLUSD: 'Apple',
  MSFTUSD: 'Microsoft',
  NVDAUSD: 'NVIDIA',
  TSLAUSD: 'Tesla',
  AMZNUSD: 'Amazon',
  GOOGLUSD: 'Alphabet',
  METAUSD: 'Meta',
  HK00700HKD: 'Tencent',
  HK09988HKD: 'Alibaba',
  HK03690HKD: 'Meituan',
  HK01810HKD: 'Xiaomi',
  HK00005HKD: 'HSBC',
  HK00941HKD: 'China Mobile',
  HK01299HKD: 'AIA',
  HK02318HKD: 'Ping An',
  HK02800HKD: 'Tracker Fund',
}

function stockCode(symbol: string): string {
  if (symbol.startsWith('HK') && symbol.endsWith('HKD') && symbol.length > 5) {
    return symbol.slice(2, 7)
  }
  if (symbol.endsWith('USD') && !symbol.endsWith('USDT') && symbol.length > 3) {
    return symbol.slice(0, -3)
  }
  return symbol
}

/** Splits a symbol into a primary label and a secondary code or quote currency. */
export function symbolParts(symbol: string): { name: string; code: string } {
  const name = SYMBOL_NAMES[symbol]
  if (name) {
    return { name: getLang() === 'en' ? SYMBOL_NAMES_EN[symbol] : name, code: stockCode(symbol) }
  }
  const quote = ['USDT', 'USD', 'HKD'].find((item) => symbol.endsWith(item) && symbol.length > item.length)
  return quote ? { name: symbol.slice(0, -quote.length), code: `/${quote}` } : { name: symbol, code: '' }
}

export function displaySymbol(symbol: string | null | undefined): string {
  if (!symbol) {
    return ''
  }
  const { name, code } = symbolParts(symbol)
  if (!SYMBOL_NAMES[symbol]) {
    return `${name}${code}`
  }
  return !code || name.toUpperCase().endsWith(code.toUpperCase()) ? name : `${name} ${code}`
}

export const MARKETS = ['美股', '港股', '加密货币'] as const

export function marketOf(item: SymbolInfo): string {
  if (item.source === 'BINANCE') {
    return '加密货币'
  }
  return item.quote === 'HKD' ? '港股' : '美股'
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
