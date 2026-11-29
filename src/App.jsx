import React, { useState, useEffect, useCallback, useRef } from 'react'
import Header from './components/Header'
import Footer from './components/Footer'
import Skeleton from './components/Skeleton'
import Auth from './Auth'
import { supabase } from './supabase'
import AdminPanel from './admin/AdminPanel'
import Dashboard from './components/Dashboard'

const PAGE_SIZE = 20
const positionWord = (count) => count % 10 === 1 && count % 100 !== 11 ? 'позиция' : count % 10 >= 2 && count % 10 <= 4 && (count % 100 < 12 || count % 100 > 14) ? 'позиции' : 'позиций'
const CACHE_KEY = 'ucg_locations_cache'
const CACHE_TTL = 5 * 60 * 1000

function getCachedLocations(){
  if (typeof localStorage === 'undefined') return null
  try {
    const cached = localStorage.getItem(CACHE_KEY)
    if (!cached) return null
    const parsed = JSON.parse(cached)
    if (!parsed?.data || !parsed?.timestamp) return null
    if (Date.now() - parsed.timestamp > CACHE_TTL) return null
    return parsed.data
  } catch (err) {
    return null
  }
}

function setCachedLocations(data){
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ data, timestamp: Date.now() }))
  } catch (err) {
    // ignore localStorage write failures
  }
}

function ScrollToTopButton() {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const handleScroll = () => setVisible(window.scrollY > 200)
    window.addEventListener('scroll', handleScroll, { passive: true })
    handleScroll()
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  if (!visible) return null
  return (
    <button
      type="button"
      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      aria-label="Наверх"
      className="fixed bottom-5 right-5 z-20 flex h-10 w-10 items-center justify-center rounded border border-[var(--border-color)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-lg transition hover:-translate-y-1"
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19V5m-6 6 6-6 6 6" /></svg>
    </button>
  )
}

function App(){
  useEffect(() => {
    const dark = typeof localStorage !== 'undefined' && localStorage.getItem('ucg-theme') === 'dark'
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', dark)
      document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    }
  }, [])
  const [query, setQuery] = useState('')
  const [selectedLocation, setSelectedLocation] = useState(null)
  const [locationPickerOpen, setLocationPickerOpen] = useState(false)
  const [locations, setLocations] = useState([])
  const [itAssets, setItAssets] = useState([])
  const [equipmentAssets, setEquipmentAssets] = useState([])
  const [itCount, setItCount] = useState(0)
  const [equipmentCount, setEquipmentCount] = useState(0)
  const [page, setPage] = useState({ it: 0, equipment: 0 })
  const [loadingLocations, setLoadingLocations] = useState(false)
  const [loadingAssets, setLoadingAssets] = useState(false)
  const [error, setError] = useState('')
  const [activeTab, setActiveTab] = useState('it') // 'it' или 'equipment'

  const [user, setUser] = useState(null)
  const [userRole, setUserRole] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)
  const handleLogout = async () => {
    setAuthLoading(true)
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' })
    setUser(null)
    setUserRole(null)
    setIsAdminView(false)
    window.location.hash = '#/'
    setAuthLoading(false)
  }

  const handleAuthSuccess = (signedUser) => {
    setUser(signedUser)
    setUserRole(signedUser.role)
  }

  const handleHome = () => {
    setSelectedLocation(null)
    setQuery('')
    setActiveTab('it')
    setLocationPickerOpen(false)
    setIsAdminView(false)
    window.location.hash = '#/'
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  useEffect(() => {
    const initAuth = async () => {
      setAuthLoading(true)
      try {
        const response = await fetch('/api/auth/me', { credentials: 'include' })
        const payload = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(payload.error || 'Не удалось получить сессию')
        setUser(payload.user)
        setUserRole(payload.user?.role || null)
      } catch {
        setUser(null)
        setUserRole(null)
      } finally {
        setAuthLoading(false)
      }
    }

    initAuth()
  }, [])

  // Определяем текущий вид (Каталог или Админка) по хешу в URL
  const [isAdminView, setIsAdminView] = useState(window.location.hash === '#/admin')
  const previousAdminView = useRef(isAdminView)

  // Слушаем изменения хеша (#/admin или #/) для переключения страниц
  useEffect(()=>{
    const handleHash = () => setIsAdminView(window.location.hash === '#/admin')
    window.addEventListener('hashchange', handleHash)
    handleHash() // проверка при первой загрузке
    return ()=> window.removeEventListener('hashchange', handleHash)
  },[])

  // Загрузка списка объектов (локаций) при старте
  useEffect(() => {
    async function loadLocations(){
      setLoadingLocations(true)
      setError('')
      const cachedLocations = getCachedLocations()
      if (cachedLocations && cachedLocations.length) {
        setLocations(cachedLocations)
        setLoadingLocations(false)
        return
      }

      try {
        const { data, error } = await supabase
          .from('locations')
          .select('id, name, address')
          .order('name')
        
        if(error) throw error
        setLocations(data || [])
        setCachedLocations(data || [])
      } catch (err) {
        console.error('Ошибка загрузки объектов:', err)
        setError('Не удалось загрузить список объектов')
      } finally {
        setLoadingLocations(false)
      }
    }
    loadLocations()
  }, [])

  const loadAssets = useCallback(async (locationId) => {
    if (!locationId) {
      setItAssets([])
      setEquipmentAssets([])
      setItCount(0)
      setEquipmentCount(0)
      setPage({ it: 0, equipment: 0 })
      return
    }

    setLoadingAssets(true)
    setError('')
    setItAssets([])
    setEquipmentAssets([])
    setItCount(0)
    setEquipmentCount(0)
    setPage({ it: 0, equipment: 0 })

    try {
      const response = await fetch(`/api/locations/${locationId}/assets`, { credentials: 'include' })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(payload.error || 'Не удалось загрузить технику')

      const nextITAssets = payload.itAssets || []
      const nextEquipmentAssets = payload.equipmentAssets || []
      setItAssets(nextITAssets)
      setItCount(nextITAssets.length)
      setEquipmentAssets(nextEquipmentAssets)
      setEquipmentCount(nextEquipmentAssets.length)
      setPage({ it: 0, equipment: 0 })

      console.log('IT assets loaded:', nextITAssets.length)
      console.log('Equipment assets loaded:', nextEquipmentAssets.length)
    } catch (err) {
      console.error('Ошибка загрузки техники:', err)
      setError('Не удалось загрузить технику для этого объекта')
    } finally {
      setLoadingAssets(false)
    }
  }, [])

  const loadAssetPage = useCallback((type, pageIndex) => {
    if (!selectedLocation?.id) return

    setPage(prev => ({ ...prev, [type]: pageIndex }))
  }, [selectedLocation?.id])

  useEffect(() => {
    if (selectedLocation?.id) {
      loadAssets(selectedLocation.id)
    } else {
      setItAssets([])
      setEquipmentAssets([])
      setItCount(0)
      setEquipmentCount(0)
      setPage({ it: 0, equipment: 0 })
    }
  }, [selectedLocation, loadAssets])

  useEffect(() => {
    const returnedToCatalog = previousAdminView.current && !isAdminView
    previousAdminView.current = isAdminView
    if (returnedToCatalog && selectedLocation?.id) {
      loadAssets(selectedLocation.id)
    }
  }, [isAdminView, selectedLocation?.id, loadAssets])

  const handleLocationSelect = useCallback((location) => {
    setSelectedLocation(location)
    setQuery(location.name)
    setLocationPickerOpen(false)
  }, [])

  const handleLocationDeleted = useCallback((locationId) => {
    setLocations(previous => {
      const updated = previous.filter(location => String(location.id) !== String(locationId))
      setCachedLocations(updated)
      return updated
    })
    if (String(selectedLocation?.id) === String(locationId)) {
      setSelectedLocation(null)
      setQuery('')
    }
  }, [selectedLocation?.id])

  const handleQueryChange = useCallback((value) => {
    setQuery(value)
    setLocationPickerOpen(true)
    if (!value) setSelectedLocation(null)
  }, [])

  const pageSuspenseFallback = (
    <Skeleton rows={10} cols={5} />
  )

  // Фильтрация техники на IT и Не-IT
  const itRows = itAssets.slice(page.it * PAGE_SIZE, (page.it + 1) * PAGE_SIZE)
  const nonItRows = equipmentAssets.slice(page.equipment * PAGE_SIZE, (page.equipment + 1) * PAGE_SIZE)

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg-page)] px-4">
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <div className="text-xl font-semibold text-slate-900">Загрузка...</div>
          <p className="mt-2 text-sm text-slate-500">Пожалуйста, подождите.</p>
        </div>
      </div>
    )
  }

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg-page)] px-4">
        <Auth onAuthSuccess={handleAuthSuccess} />
      </div>
    )
  }

  if (isAdminView && !['admin', 'super_admin'].includes(user?.role || userRole)) {
    return (
      <div className="min-h-screen flex flex-col bg-[var(--bg-page)]">
        <Header user={user} userRole={userRole} onLogout={handleLogout} onHome={handleHome} />
        <main className="flex-1">
          <div className="app-container mx-auto w-full max-w-[1120px] p-4 md:p-8">
            <div className="catalog-workspace border border-[var(--border-color)] bg-[var(--bg-surface)] p-8">
              <h2 className="flex items-center gap-2 text-2xl font-bold text-red-700"><svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><circle cx="12" cy="12" r="9" /><path d="M12 7v6m0 4h.01" /></svg>Доступ запрещён</h2>
              <p className="mt-4 text-red-600">
                Только администраторы имеют доступ к этой странице.
              </p>
              <a
                href="#/"
                className="mt-6 inline-flex secondary-action px-4 py-2 text-sm font-medium"
              >
                Вернуться в каталог
              </a>
            </div>
          </div>
        </main>
        <ScrollToTopButton />
        <Footer />
      </div>
    )
  }

  // Если открыта Админка и пользователь — админ
  if (isAdminView) {
    return (
      <div className="min-h-screen flex flex-col bg-[var(--bg-page)]">
        <Header user={user} userRole={userRole} onLogout={handleLogout} onHome={handleHome} />
        <main className="flex-1">
          <AdminPanel locations={locations} currentUser={user} onLocationDeleted={handleLocationDeleted} />
        </main>
        <ScrollToTopButton />
        <Footer />
      </div>
    )
  }

  // Если открыт Каталог — показываем поиск и таблицы
  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-page)]">
      <Header user={user} userRole={userRole} onLogout={handleLogout} onHome={handleHome} />

      <main className="flex-1">
        <div className="app-container mx-auto w-full max-w-[1120px] p-4 md:p-8">
            <div className={`catalog-workspace ${selectedLocation ? 'has-location' : ''} border border-[var(--border-color)] bg-[var(--bg-surface)] p-4 md:p-8`}>
              
              {/* Выбор объекта */}
              {!selectedLocation && (
                <div className="location-picker mx-auto max-w-2xl py-8">
                  <h2 className="mb-2 text-xl font-semibold tracking-tight">Введите название объекта, чтобы посмотреть инвентарь</h2>
                  <p className="mb-5 text-sm text-[var(--text-secondary)]">Выберите объект из списка, чтобы открыть его каталог.</p>
                  <div className="relative">
                    <svg aria-hidden="true" viewBox="0 0 24 24" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m16 16 4 4" /></svg>
                    <input type="search" value={query} onChange={event => handleQueryChange(event.target.value)} onFocus={() => setLocationPickerOpen(true)} onBlur={() => setTimeout(() => setLocationPickerOpen(false), 120)} placeholder="Название или адрес объекта" className="w-full border border-[var(--border-color)] bg-[var(--bg-surface)] py-3 pl-10 pr-4 text-sm text-[var(--text-primary)]" />
                    {locationPickerOpen && (
                      <div className="location-dropdown absolute z-20 mt-1 max-h-64 w-full overflow-y-auto border border-[var(--border-color)] bg-[var(--bg-surface)] shadow-lg">
                        {locations.filter(location => `${location.name} ${location.address || ''}`.toLowerCase().includes(query.trim().toLowerCase())).map(location => (
                          <button key={location.id} type="button" onMouseDown={event => event.preventDefault()} onClick={() => handleLocationSelect(location)} className="location-option block w-full border-b border-[var(--border-color)] px-4 py-3 text-left text-sm text-[var(--text-primary)] transition-colors">{location.name}{location.address && <span className="mt-1 block text-xs text-[var(--text-secondary)]">{location.address}</span>}</button>
                        ))}
                        {locations.filter(location => `${location.name} ${location.address || ''}`.toLowerCase().includes(query.trim().toLowerCase())).length === 0 && <p className="px-4 py-3 text-sm text-[var(--text-secondary)]">Объекты не найдены.</p>}
                      </div>
                    )}
                  </div>
                </div>
              )}

            {/* Сообщения об ошибках и загрузке */}
            {error && <div className="mt-4 p-3 bg-red-50 text-red-700 rounded text-sm">{error}</div>}
            
            {loadingLocations && <div className="mt-4 text-sm text-gray-600">Загрузка объектов...</div>}
            {loadingAssets && selectedLocation && <div className="mt-4 text-sm text-gray-600">Обновление данных...</div>}

            <div className="mt-6">
              {selectedLocation && (
                <div>
                  {/* Заголовок выбранного объекта */}
                  <div className="catalog-location-heading mb-6 flex flex-col justify-between border-b border-[var(--border-color)] bg-transparent py-4 sm:flex-row sm:items-center">
                    <div>
                      <div className="flex flex-wrap items-center gap-3"><h2 className="flex items-center gap-2 text-xl font-bold text-blue-800"><svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></svg>{selectedLocation.name}</h2><span className="location-count">{itCount + equipmentCount} {positionWord(itCount + equipmentCount)}</span></div>
                      {selectedLocation.address && (
                        <p className="text-sm text-gray-500 mt-1">{selectedLocation.address}</p>
                      )}
                    </div>
                    <button
                      onClick={()=>{ setSelectedLocation(null); setQuery(''); }}
                      className="secondary-action mt-3 px-4 py-2 text-sm transition sm:mt-0"
                    >
                      Сбросить выбор
                    </button>
                  </div>

                  {/* Табы: показываем только активную таблицу */}
                  <div>
                    <div className="inventory-tabs mb-5 flex gap-6 border-b border-[var(--border-color)]" data-ignore-autocomplete="true">
                      <button
                        onClick={(e) => { e.stopPropagation(); setActiveTab('it'); try { document.activeElement && document.activeElement.blur(); } catch{} }}
                        onMouseDown={(e) => e.preventDefault()}
                        className={`inventory-tab border-b-2 py-3 text-sm font-medium transition-colors ${activeTab === 'it' ? 'is-active' : ''}`}
                      >
                        <span className="inline-flex items-center gap-2"><svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="5" width="16" height="11" rx="1" /><path d="M2.5 19h19" /></svg>IT ТЕХНИКА</span>
                      </button>
                      <button
                        onClick={(e) => { e.stopPropagation(); setActiveTab('equipment'); try { document.activeElement && document.activeElement.blur(); } catch{} }}
                        onMouseDown={(e) => e.preventDefault()}
                        className={`inventory-tab border-b-2 py-3 text-sm font-medium transition-colors ${activeTab === 'equipment' ? 'is-active' : ''}`}
                      >
                        <span className="inline-flex items-center gap-2"><svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M4 20V8l8-4 8 4v12M2 20h20M8 20v-5h8v5" /></svg>ОБОРУДОВАНИЕ</span>
                      </button>
                    </div>

                    {activeTab === 'it' && (
                      <div className="mb-4">
                        {loadingAssets ? (
                          <Skeleton rows={6} cols={5} />
                        ) : (
                          <Dashboard assets={itRows} summaryAssets={itAssets} />
                        )}
                        <div className={`flex flex-col sm:flex-row sm:items-center sm:justify-center gap-2 mt-4 ${Math.ceil(itCount / PAGE_SIZE) <= 1 ? 'hidden' : ''}`}>
                          <button
                            onClick={() => loadAssetPage('it', Math.max(0, page.it - 1))}
                            disabled={page.it === 0}
                            className="secondary-action px-3 py-2 text-sm disabled:opacity-50"
                          >
                            Назад
                          </button>
                          <span className="px-3 py-1 text-sm text-[var(--text-primary)]">
                            Страница {page.it + 1} из {Math.max(1, Math.ceil(itCount / PAGE_SIZE))}
                          </span>
                          <button
                            onClick={() => loadAssetPage('it', page.it + 1)}
                            disabled={(page.it + 1) * PAGE_SIZE >= itCount}
                            className="secondary-action px-3 py-2 text-sm disabled:opacity-50"
                          >
                            Вперёд
                          </button>
                        </div>
                      </div>
                    )}

                    {activeTab === 'equipment' && (
                      <div className="mb-4">
                        {loadingAssets ? (
                          <Skeleton rows={6} cols={5} />
                        ) : (
                          <Dashboard assets={nonItRows} summaryAssets={equipmentAssets} />
                        )}
                        <div className={`flex flex-col sm:flex-row sm:items-center sm:justify-center gap-2 mt-4 ${Math.ceil(equipmentCount / PAGE_SIZE) <= 1 ? 'hidden' : ''}`}>
                          <button
                            onClick={() => loadAssetPage('equipment', Math.max(0, page.equipment - 1))}
                            disabled={page.equipment === 0}
                            className="secondary-action px-3 py-2 text-sm disabled:opacity-50"
                          >
                            Назад
                          </button>
                          <span className="px-3 py-1 text-sm text-[var(--text-primary)]">
                            Страница {page.equipment + 1} из {Math.max(1, Math.ceil(equipmentCount / PAGE_SIZE))}
                          </span>
                          <button
                            onClick={() => loadAssetPage('equipment', page.equipment + 1)}
                            disabled={(page.equipment + 1) * PAGE_SIZE >= equipmentCount}
                            className="secondary-action px-3 py-2 text-sm disabled:opacity-50"
                          >
                            Вперёд
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>

      <ScrollToTopButton />
      <Footer />
    </div>
  )
}

// ЕДИНСТВЕННЫЙ экспорт (исправляет ошибку "Only one default export allowed")
export default App;
