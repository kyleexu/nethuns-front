import type { SelectOption } from './components/Select'

export function filterOptions<T>(
  allLabel: string,
  items: T[],
  pick: (item: T) => [string, string] | null,
): SelectOption[] {
  const counts = new Map<string, { label: string; count: number }>()
  for (const item of items) {
    const picked = pick(item)
    if (picked) {
      const entry = counts.get(picked[0]) ?? { label: picked[1], count: 0 }
      entry.count += 1
      counts.set(picked[0], entry)
    }
  }
  const options: SelectOption[] = [{ value: '', label: allLabel }]
  counts.forEach((entry, value) => options.push({ value, label: entry.label, hint: String(entry.count) }))
  return options
}

export function updateSearchParams(params: URLSearchParams, key: string, value: string) {
  const next = new URLSearchParams(params)
  if (value) {
    next.set(key, value)
  } else {
    next.delete(key)
  }
  return next
}

export function matchesSearch(query: string, parts: Array<string | null | undefined>) {
  const needle = query.trim().toLowerCase()
  if (!needle) {
    return true
  }
  return parts.some((part) => part != null && part.toLowerCase().includes(needle))
}