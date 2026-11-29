import React, { useState } from 'react'

const MAX_LOGIN_ATTEMPTS = 5
const LOCK_DURATION = 60000

export default function Auth({ onAuthSuccess }) {
  const [login, setLogin] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [loginAttempts, setLoginAttempts] = useState(0)
  const [lockUntil, setLockUntil] = useState(null)

  const handleSignIn = async (event) => {
    event.preventDefault()
    setError('')
    if (lockUntil && Date.now() < lockUntil) {
      setError(`Слишком много неудачных попыток. Подождите ${Math.ceil((lockUntil - Date.now()) / 1000)} сек`)
      return
    }
    setLoading(true)
    const controller = new AbortController()
    const timeoutId = window.setTimeout(() => controller.abort(), 10000)
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        signal: controller.signal,
        body: JSON.stringify({ login: login.trim(), password })
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(payload.error || 'Не удалось войти в систему')
      setLoginAttempts(0)
      setLockUntil(null)
      onAuthSuccess?.(payload.user)
    } catch (requestError) {
      if (requestError.name === 'AbortError') {
        setLoginAttempts(0)
        setError('Сервер авторизации не отвечает, проверьте подключение к сети')
        return
      }
      const attempts = loginAttempts + 1
      if (attempts >= MAX_LOGIN_ATTEMPTS) {
        setLockUntil(Date.now() + LOCK_DURATION)
        setLoginAttempts(0)
        setError(`Слишком много неудачных попыток. Вход заблокирован на ${LOCK_DURATION / 1000} сек`)
      } else {
        setLoginAttempts(attempts)
        setError(`${requestError.message}. Осталось попыток: ${MAX_LOGIN_ATTEMPTS - attempts}`)
      }
    } finally {
      window.clearTimeout(timeoutId)
      setLoading(false)
    }
  }

  return (
    <div className="auth-card w-full max-w-md rounded-[20px] border-0 bg-white p-8 shadow-sm dark:bg-[#1A1A1E]">
      <div className="text-center mb-6">
        <h2 className="auth-title text-3xl font-semibold tracking-tight">UCG Inventory</h2>
        <p className="auth-subtitle mt-2">Корпоративная система учета техники</p>
      </div>
      {error && <div className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      <form onSubmit={handleSignIn} className="space-y-4">
        <label className="block">
          <span className="auth-label text-sm">Логин</span>
          <input type="text" value={login} onChange={(event) => setLogin(event.target.value)} placeholder="zottoff или zottoff@ucg.ru" required autoComplete="username" className="mt-2 w-full rounded border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-400 focus:outline-none dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100" />
        </label>
        <label className="block">
          <span className="auth-label text-sm">Пароль</span>
          <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} required autoComplete="current-password" className="mt-2 w-full rounded border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-400 focus:outline-none dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100" />
        </label>
        <button type="submit" disabled={loading} className="primary-action w-full px-4 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-60">
          {loading ? 'Проверка...' : 'Войти'}
        </button>
      </form>
    </div>
  )
}
