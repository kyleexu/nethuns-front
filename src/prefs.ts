export function readPref<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(`nethuns.${key}`)
    return raw == null ? fallback : (JSON.parse(raw) as T)
  } catch {
    return fallback
  }
}

export function writePref(key: string, value: unknown) {
  try {
    window.localStorage.setItem(`nethuns.${key}`, JSON.stringify(value))
  } catch {
    // Preferences are optional.
  }
}
