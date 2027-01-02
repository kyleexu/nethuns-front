const KEY = 'nethuns.auth'
const listeners = new Set<() => void>()

export type AuthSession = {
  token: string
  expiresAt: number
}

function emit() {
  listeners.forEach((listener) => listener())
}

export function readAuth(): AuthSession | null {
  try {
    const raw = window.localStorage.getItem(KEY)
    if (!raw) {
      return null
    }
    const parsed = JSON.parse(raw) as AuthSession
    if (!parsed?.token || !parsed.expiresAt || parsed.expiresAt <= Date.now()) {
      window.localStorage.removeItem(KEY)
      return null
    }
    return parsed
  } catch {
    return null
  }
}

export function writeAuth(session: AuthSession) {
  window.localStorage.setItem(KEY, JSON.stringify(session))
  emit()
}

export function clearAuth() {
  window.localStorage.removeItem(KEY)
  emit()
}

export function authToken(): string {
  return readAuth()?.token ?? ''
}

export function subscribeAuth(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function isLoggedIn(): boolean {
  return readAuth() != null
}
