const KEY = 'nethuns.auth'
const REASON_KEY = 'nethuns.auth.reason'
const LOGIN_NOTICE_KEY = 'nethuns.auth.loginNotice'
const listeners = new Set<() => void>()

export type AuthClearReason = 'session_invalid' | 'session_expired'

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
      if (parsed?.expiresAt && parsed.expiresAt <= Date.now()) {
        window.sessionStorage.setItem(REASON_KEY, 'session_expired')
      }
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

export function clearAuth(reason?: AuthClearReason) {
  if (reason) {
    window.sessionStorage.setItem(REASON_KEY, reason)
  }
  window.localStorage.removeItem(KEY)
  emit()
}

export function takeAuthClearReason(): AuthClearReason | null {
  const reason = window.sessionStorage.getItem(REASON_KEY) as AuthClearReason | null
  if (reason) {
    window.sessionStorage.removeItem(REASON_KEY)
  }
  return reason
}

export function setLoginNotice(message: string) {
  window.sessionStorage.setItem(LOGIN_NOTICE_KEY, message)
}

export function takeLoginNotice(): string | null {
  const message = window.sessionStorage.getItem(LOGIN_NOTICE_KEY)
  if (message) {
    window.sessionStorage.removeItem(LOGIN_NOTICE_KEY)
  }
  return message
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
