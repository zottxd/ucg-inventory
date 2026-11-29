import React, { useEffect, useRef, useState } from 'react'

function getInitials(user) {
  const name = String(user?.display_name || user?.sam_account_name || '').trim()
  const parts = name.split(/\s+/).filter(Boolean)
  if (parts.length > 1) return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
  return name.slice(0, 2).toUpperCase() || 'U'
}

export default function Header({ user, userRole, onLogout, onHome }){
  const [profileOpen, setProfileOpen] = useState(false)
  const [darkTheme, setDarkTheme] = useState(() => typeof localStorage !== 'undefined' && localStorage.getItem('ucg-theme') === 'dark')
  const [currentHash, setCurrentHash] = useState(() => window.location.hash || '#/')
  const profileRef = useRef(null)

  useEffect(() => {
    const meta = document.createElement('meta')
    meta.httpEquiv = 'Cache-Control'
    meta.content = 'no-cache, no-store, must-revalidate'
    document.head.appendChild(meta)
    return () => meta.remove()
  }, [])

  useEffect(() => {
    const handleHashChange = () => setCurrentHash(window.location.hash || '#/')
    window.addEventListener('hashchange', handleHashChange)
    return () => window.removeEventListener('hashchange', handleHashChange)
  }, [])

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkTheme)
    document.documentElement.dataset.theme = darkTheme ? 'dark' : 'light'
    localStorage.setItem('ucg-theme', darkTheme ? 'dark' : 'light')
  }, [darkTheme])

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (!profileRef.current?.contains(event.target)) setProfileOpen(false)
    }
    document.addEventListener('mousedown', handleOutsideClick)
    return () => document.removeEventListener('mousedown', handleOutsideClick)
  }, [])

  return (
    <header className="border-b px-4 py-3 md:px-8" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-color)', color: 'var(--text-primary)' }}>
      <div className="mx-auto flex max-w-[1120px] items-center justify-between gap-4">
        <div className="flex min-w-0 items-center">
          <a href="#/" onClick={(event) => { event.preventDefault(); onHome?.() }} className="transition hover:scale-[1.02]" aria-label="Открыть каталог">
            <span className={`whitespace-nowrap text-lg tracking-tight ${darkTheme ? 'text-white' : 'text-[#111111]'}`}>
              <span className="font-semibold">UCG</span> <span className="mx-1 text-slate-400">|</span> <span className={`font-normal tracking-[0.08em] ${darkTheme ? 'text-white' : 'text-[#111111]'}`}>INVENTORY</span>
            </span>
          </a>
        </div>

        <div className="flex shrink-0 items-center gap-4 whitespace-nowrap">
          <nav aria-label="Основная навигация" className="header-nav flex items-center gap-5 text-xs tracking-[0.12em]">
            <a href="#/" className={`header-nav-link border-b-2 py-2 transition-colors ${currentHash !== '#/admin' ? 'is-active' : ''}`}>
              КАТАЛОГ
            </a>
            {['admin', 'super_admin'].includes(userRole) && (
              <a href="#/admin" className={`header-nav-link border-b-2 py-2 transition-colors ${currentHash === '#/admin' ? 'is-active' : ''}`}>
                АДМИН
              </a>
            )}
          </nav>

          <button
            type="button"
            onClick={() => setDarkTheme((dark) => !dark)}
            aria-label={darkTheme ? 'Включить светлую тему' : 'Включить тёмную тему'}
            className="theme-toggle flex h-9 w-9 items-center justify-center rounded-[10px] transition-colors active:scale-95"
          >
            {darkTheme ? (
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="4" fill="currentColor" stroke="none" /><path d="M12 2.5v2m0 15v2M2.5 12h2m15 0h2M5.3 5.3l1.4 1.4m10.6 10.6 1.4 1.4m0-13.4-1.4 1.4M6.7 17.3l-1.4 1.4" /></svg>
            ) : (
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="currentColor" stroke="none"><path d="M21 14.4A8.7 8.7 0 0 1 9.6 3 8.7 8.7 0 1 0 21 14.4Z" /></svg>
            )}
          </button>

          {user && (
            <div ref={profileRef} className="relative">
              <button
                type="button"
                onClick={() => setProfileOpen((open) => !open)}
                aria-expanded={profileOpen}
                aria-haspopup="menu"
                className={`flex max-w-[220px] items-center gap-2 rounded border border-transparent px-1.5 py-1 text-left transition focus:outline-none focus:ring-2 focus:ring-slate-200 active:scale-95 ${darkTheme ? 'hover:border-slate-700 hover:bg-slate-800' : 'hover:border-slate-200 hover:bg-slate-50'}`}
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-slate-800 text-xs font-semibold text-white">
                  {getInitials(user)}
                </span>
                <span className="profile-display-name block max-w-[180px] truncate text-sm font-medium text-slate-800">
                  {user.display_name || user.sam_account_name}
                </span>
                <svg aria-hidden="true" viewBox="0 0 24 24" className={`h-4 w-4 text-slate-500 transition-transform ${profileOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
              </button>

              {profileOpen && (
                <div role="menu" className="profile-menu absolute right-0 z-30 mt-2 w-[280px] max-w-[90vw] min-w-0 rounded-xl border border-slate-200 bg-white p-3 shadow-lg dark:border-slate-700 dark:bg-slate-900">
                  <div className="min-w-0 px-2 py-1">
                    <div className="profile-name whitespace-normal break-words text-sm font-semibold text-slate-900 dark:text-slate-100">{user.display_name || user.sam_account_name}</div>
                    <div className="profile-login mt-0.5 break-all text-xs text-slate-500 dark:text-slate-400">{user.sam_account_name}</div>
                  </div>
                  {(user.department || user.title) && (
                    <div className="profile-logout-divider mt-3 space-y-2 whitespace-normal break-words border-t border-slate-100 px-2 pt-3 text-sm text-slate-700 dark:border-slate-700 dark:text-slate-200 [overflow-wrap:break-word] [word-break:break-word]">
                      {user.department && <div className="whitespace-normal break-words"><div className="profile-meta-label text-xs uppercase tracking-wide text-slate-400">Отдел</div><div className="profile-meta-value break-words">{user.department}</div></div>}
                      {user.title && <div className="whitespace-normal break-words"><div className="profile-meta-label text-xs uppercase tracking-wide text-slate-400">Должность</div><div className="profile-meta-value break-words">{user.title}</div></div>}
                    </div>
                  )}
                  <div className="profile-logout-divider mt-3 border-t border-slate-100 pt-3">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => { setProfileOpen(false); onLogout() }}
                      className="profile-logout w-full rounded px-3 py-2 text-left text-sm font-medium text-[var(--text-secondary)] transition-colors"
                    >
                      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M10 17l5-5-5-5M15 12H3"/><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6"/></svg>Выйти
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
