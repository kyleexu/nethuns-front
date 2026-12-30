export const PERIODS = ['1m', '15m', '30m', '1h', '4h', '1d'] as const

export function yyyymmdd(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}${month}${day}`
}

export function defaultRange(period: string): { start: string; end: string } {
  const end = new Date()
  const start = new Date(end)
  if (period === '1d') {
    start.setDate(end.getDate() - 180)
  } else if (period === '4h') {
    start.setDate(end.getDate() - 30)
  } else if (period.endsWith('h')) {
    start.setDate(end.getDate() - 14)
  } else {
    start.setDate(end.getDate() - 2)
  }
  return { start: yyyymmdd(start), end: yyyymmdd(end) }
}

export function quotePollMs(source: string | undefined): number {
  if (source === 'BINANCE') {
    return 2000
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

export function toApiDate(value: string): string {
  return value.replaceAll('-', '')
}
