const HK_SUFFIX = '.HK'

export function isHongKongSymbol(symbol: string): boolean {
  const upper = symbol.toUpperCase()
  if (upper.endsWith(HK_SUFFIX)) {
    return true
  }
  return upper.startsWith('HK') && upper.endsWith('HKD') && upper.length > 5
}

export function isListedStock(source: string): boolean {
  return source === 'FUTU'
}

function formatHongKongDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '')
  if (!digits) {
    return ''
  }
  const value = Number.parseInt(digits, 10)
  let minimal = String(value)
  if (minimal.length < 3) {
    minimal = String(value).padStart(3, '0')
  }
  return minimal
}

/** Client-side draft normalization before save (stocks only). */
export function normalizeStockSymbol(raw: string, source: string): string {
  const trimmed = raw.trim()
  if (!trimmed) {
    return ''
  }
  if (source !== 'FUTU') {
    return trimmed.toUpperCase()
  }
  const upper = trimmed.toUpperCase()
  if (isHongKongSymbol(upper)) {
    if (upper.endsWith(HK_SUFFIX)) {
      const digits = upper.slice(0, -HK_SUFFIX.length)
      return `${formatHongKongDigits(digits)}${HK_SUFFIX}`
    }
    const legacy = upper.slice(2, -3)
    return `${formatHongKongDigits(legacy)}${HK_SUFFIX}`
  }
  if (upper.endsWith('USD') && !upper.endsWith('USDT')) {
    return upper.slice(0, -3)
  }
  return upper
}

export function stockQuoteForSymbol(symbol: string): 'USD' | 'HKD' {
  return isHongKongSymbol(symbol) ? 'HKD' : 'USD'
}