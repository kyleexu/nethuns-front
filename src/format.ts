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
