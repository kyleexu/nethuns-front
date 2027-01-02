import { useEffect, useState, type FormEvent } from 'react'
import { setLang, t, useLang } from '../i18n'
import { login } from '../api'
import { takeAuthClearReason } from '../auth'

export function LoginPage() {
  const lang = useLang()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const reason = takeAuthClearReason()
    if (reason === 'session_expired') {
      setNotice(t('登录已过期，请重新登录'))
    } else if (reason === 'session_invalid') {
      setNotice(t('登录已在其他设备失效，请重新登录'))
    }
  }, [])

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await login(username, password)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('登录失败'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-top">
          <div className="brand">
            <img className="brand-mark" src="/logo.png" alt="" />
            Nethuns
          </div>
          <div className="lang-switch" role="group" aria-label="Language">
            <button type="button" lang="zh-CN" aria-pressed={lang === 'zh'} onClick={() => setLang('zh')}>
              中文
            </button>
            <button type="button" lang="en" aria-pressed={lang === 'en'} onClick={() => setLang('en')}>
              EN
            </button>
          </div>
        </div>
        <h1>{t('登录')}</h1>
        <form onSubmit={onSubmit}>
          <label className="field">
            <span>{t('账号')}</span>
            <input
              name="username"
              autoComplete="username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
            />
          </label>
          <label className="field">
            <span>{t('密码')}</span>
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>
          {notice ? <div className="login-notice">{notice}</div> : null}
          {error ? <div className="login-error">{error}</div> : null}
          <button className="btn primary" type="submit" disabled={busy || !username.trim() || !password}>
            {busy ? t('登录中…') : t('登录')}
          </button>
        </form>
      </div>
    </div>
  )
}
