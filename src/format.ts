export function formatNumber(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return '-'
  }
  return Number(value).toFixed(digits)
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

export function formatPct(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return '-'
  }
  return `${formatNumber(value)}%`
}

export function signedClass(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value) || value === 0) {
    return ''
  }
  return value > 0 ? 'pos' : 'neg'
}

export function displayPair(base: string, quote: string): string {
  if (quote === 'HKD' && base.startsWith('HK')) {
    return base.slice(2)
  }
  return `${base}/${quote}`
}

const SYMBOL_NAMES: Record<string, string> = {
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

export function symbolName(symbol: string | null | undefined): string {
  return (symbol && SYMBOL_NAMES[symbol]) || ''
}

export function displaySymbol(symbol: string | null | undefined): string {
  const name = symbolName(symbol)
  return name ? `${name} ${String(symbol).slice(2, 7)}` : symbol || ''
}
