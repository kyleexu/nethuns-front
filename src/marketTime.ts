import { getLang } from './i18n'

export const SYMBOL_PERIOD_OPTIONS = ['1m', '15m', '30m', '1h', '4h', '1d', '1w', '1M'] as const

const PERIOD_LABELS: Record<string, string> = {
  '1m': '1分',
  '15m': '15分',
  '30m': '30分',
  '1h': '1小时',
  '4h': '4小时',
  '1d': '1日',
  '1w': '1周',
  '1M': '1月',
}

export function yyyymmdd(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}${month}${day}`
}

export function yyyymmddUtc(timestamp: number): string {
  const date = new Date(timestamp)
  const year = date.getUTCFullYear()
  const month = String(date.getUTCMonth() + 1).padStart(2, '0')
  const day = String(date.getUTCDate()).padStart(2, '0')
  return `${year}${month}${day}`
}

export function utcDayStart(yyyymmddValue: string): number {
  const year = Number(yyyymmddValue.slice(0, 4))
  const month = Number(yyyymmddValue.slice(4, 6))
  const day = Number(yyyymmddValue.slice(6, 8))
  return Date.UTC(year, month - 1, day)
}

export function lookbackDays(period: string): number {
  if (period === '1M') {
    return 730
  }
  if (period === '1w') {
    return 365
  }
  if (period === '1d') {
    return 180
  }
  if (period === '4h') {
    return 30
  }
  if (period.endsWith('h')) {
    return 14
  }
  return 2
}

export function defaultRange(period: string): { start: string; end: string } {
  const end = new Date()
  const start = new Date(end)
  start.setDate(end.getDate() - lookbackDays(period))
  return { start: yyyymmdd(start), end: yyyymmdd(end) }
}

export function olderLookbackDays(period: string): number {
  if (period.endsWith('m')) {
    return 1
  }
  return lookbackDays(period)
}

export function olderRange(period: string, oldestTs: number): { start: string; end: string } {
  const endDay = utcDayStart(yyyymmddUtc(oldestTs))
  const startDay = endDay - olderLookbackDays(period) * 86_400_000
  return { start: yyyymmddUtc(startDay), end: yyyymmddUtc(endDay) }
}

export function quotePollMs(source: string | undefined, quote?: string): number {
  if (source === 'BINANCE') {
    return 2000
  }
  if (quote === 'HKD') {
    return isHkCashSession() ? 3000 : 15000
  }
  return isUsCashSession() ? 3000 : 15000
}

export function isUsCashSession(now = new Date()): boolean {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now)
  const weekday = parts.find((part) => part.type === 'weekday')?.value
  const hour = Number(parts.find((part) => part.type === 'hour')?.value)
  const minute = Number(parts.find((part) => part.type === 'minute')?.value)
  if (!weekday || weekday === 'Sat' || weekday === 'Sun') {
    return false
  }
  const minutes = hour * 60 + minute
  return minutes >= 9 * 60 + 30 && minutes < 16 * 60
}

export function isHkCashSession(now = new Date()): boolean {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Hong_Kong',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now)
  const weekday = parts.find((part) => part.type === 'weekday')?.value
  const hour = Number(parts.find((part) => part.type === 'hour')?.value)
  const minute = Number(parts.find((part) => part.type === 'minute')?.value)
  if (!weekday || weekday === 'Sat' || weekday === 'Sun') {
    return false
  }
  const minutes = hour * 60 + minute
  const morning = minutes >= 9 * 60 + 30 && minutes < 12 * 60
  const afternoon = minutes >= 13 * 60 && minutes < 16 * 60
  return morning || afternoon
}

export function toApiDate(value: string): string {
  return value.replaceAll('-', '')
}

export function periodLabel(period: string | null | undefined): string {
  const label = period ? PERIOD_LABELS[period] : undefined
  if (!label) {
    return period ?? ''
  }
  return getLang() === 'en' ? String(period).toUpperCase().replace('M', 'm') : label
}

export function isoDay(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function recentRange(days: number): { start: string; end: string } {
  const end = new Date()
  const start = new Date(end)
  start.setDate(end.getDate() - days)
  return { start: isoDay(start), end: isoDay(end) }
}
