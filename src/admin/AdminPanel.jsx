import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import * as ReactDOM from 'react-dom'
import { supabase } from '../supabase'

function sanitizeInput(str) {
  return String(str).replace(/[<>]/g, '').trim()
}

function formatPriceInput(value) {
  const digits = String(value ?? '').replace(/\s+/g, '').replace(/\D/g, '')
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
}

function useDebounce(value, delay) {
  const [debouncedValue, setDebouncedValue] = useState(value)

  useEffect(() => {
    const handler = setTimeout(() => setDebouncedValue(value), delay)
    return () => clearTimeout(handler)
  }, [value, delay])

  return debouncedValue
}

async function adminRequest(url, options = {}) {
  const headers = options.body === undefined ? options.headers : { 'Content-Type': 'application/json', ...options.headers }
  const response = await fetch(url, { credentials: 'include', ...options, headers })
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) {
    const message = [payload.error, payload.details, payload.hint].filter(Boolean).join(' — ')
    console.error('Admin API error:', { url, status: response.status, payload })
    throw new Error(message || `HTTP ${response.status} ${response.statusText}`)
  }
  return payload
}

function Icon({ name, className = 'h-4 w-4' }) {
  const paths = {
    settings: <><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.5.9l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.5-.9l-1.7.7-1.4-2.4L7.7 15a7 7 0 0 1 0-1.8l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.5-.9l.3-1.8H14l.3 1.8a8 8 0 0 1 1.5.9l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1-.1 1.8Z" /></>,
    search: <><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4 4" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    trash: <><path d="M4 7h16M10 11v6m4-6v6M6 7l1 13h10l1-13M9 7V4h6v3" /></>,
    location: <><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></>,
    laptop: <><rect x="4" y="5" width="16" height="11" rx="1" /><path d="M2.5 19h19" /></>,
    equipment: <><path d="M4 20V8l8-4 8 4v12M2 20h20M8 20v-5h8v5" /></>,
    upload: <><path d="M12 16V4m-4 4 4-4 4 4" /><path d="M4 15v5h16v-5" /></>,
    save: <><path d="M5 4h12l3 3v13H4V4h1Z" /><path d="M8 4v6h8V4M8 20v-6h8v6" /></>,
    edit: <><path d="m4 16-.8 4.8L8 20l11-11-4-4L4 16Z" /><path d="m13.5 6.5 4 4" /></>,
    photo: <><rect x="3" y="4" width="18" height="16" rx="1" /><circle cx="8.5" cy="9" r="1.5" /><path d="m21 15-5-5L5 20" /></>,
    close: <><path d="m6 6 12 12M18 6 6 18" /></>,
    chevron: <><path d="m6 9 6 6 6-6" /></>
  }
  return <svg aria-hidden="true" className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>
}

function CategoryInput({ value, categories, invalid, onChange, className = '' }) {
  const [open, setOpen] = useState(false)
  const [hoveredCategory, setHoveredCategory] = useState('')
  const rootRef = useRef(null)
  const inputRef = useRef(null)
  const menuRef = useRef(null)
  const [menuStyle, setMenuStyle] = useState(null)
  const isDarkTheme = typeof document !== 'undefined' && (document.documentElement.classList.contains('dark') || document.documentElement.dataset.theme === 'dark')
  const matches = categories.filter(category => category.toLocaleLowerCase('ru-RU').includes(String(value || '').trim().toLocaleLowerCase('ru-RU')))

  useEffect(() => {
    const handleOutsideClick = event => {
      if (!rootRef.current?.contains(event.target) && !menuRef.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('mousedown', handleOutsideClick)
    return () => document.removeEventListener('mousedown', handleOutsideClick)
  }, [])

  useEffect(() => {
    if (!open || matches.length === 0) return undefined
    const updateMenuPosition = () => {
      if (!inputRef.current) return
      const rect = inputRef.current.getBoundingClientRect()
      const viewportWidth = window.innerWidth
      const viewportHeight = window.innerHeight
      const shouldOpenUp = viewportHeight - rect.bottom < 160
      const availableHeight = shouldOpenUp ? rect.top - 12 : viewportHeight - rect.bottom - 12
      const maxHeight = Math.max(40, Math.min(208, availableHeight))
      const maxMenuWidth = Math.min(320, viewportWidth - 24)
      const width = Math.min(Math.max(200, rect.width), maxMenuWidth)
      const left = Math.max(12, Math.min(rect.left, viewportWidth - width - 12))
      const position = shouldOpenUp
        ? { bottom: viewportHeight - rect.top + 4 }
        : { top: rect.bottom + 4 }
      setMenuStyle({ position: 'fixed', left, width, maxHeight, zIndex: 9999, ...position })
    }
    updateMenuPosition()
    window.addEventListener('resize', updateMenuPosition)
    window.addEventListener('scroll', updateMenuPosition, true)
    return () => {
      window.removeEventListener('resize', updateMenuPosition)
      window.removeEventListener('scroll', updateMenuPosition, true)
    }
  }, [open, matches.length])

  return (
    <div ref={rootRef} className="relative w-full" style={{ minWidth: 165 }}>
      <input ref={inputRef} type="text" required value={value || ''} onChange={event => { onChange(event.target.value); setOpen(true) }} onFocus={() => setOpen(true)} onKeyDown={event => { if (event.key === 'Escape') setOpen(false) }} aria-label="Категория" aria-invalid={invalid} aria-autocomplete="list" aria-expanded={open && matches.length > 0} placeholder="Категория" className={`${className || 'w-full'} appearance-none`} style={{ minWidth: 165 }} />
      {open && matches.length > 0 && menuStyle && typeof document !== 'undefined' && ReactDOM.createPortal(
        <div ref={menuRef} role="listbox" className="category-suggestions-menu fixed min-w-[200px] overflow-y-auto rounded-[10px] py-1" style={{ ...menuStyle, backgroundColor: isDarkTheme ? '#161618' : '#FFFFFF', border: `1px solid ${isDarkTheme ? '#26262A' : '#E2E8F0'}`, color: isDarkTheme ? '#F5F5F7' : '#0F172A', boxShadow: '0 10px 25px rgba(15, 23, 42, 0.08)' }}>
          {matches.map(category => <button key={category} type="button" role="option" aria-selected={category === value} onMouseDown={event => event.preventDefault()} onMouseEnter={() => setHoveredCategory(category)} onMouseLeave={() => setHoveredCategory('')} onClick={() => { onChange(category); setOpen(false) }} className="block w-full px-3 py-2 text-left text-sm transition-colors duration-150" style={{ backgroundColor: hoveredCategory === category ? (isDarkTheme ? '#242429' : '#EFF6FF') : 'transparent', color: hoveredCategory === category && !isDarkTheme ? '#1D4ED8' : (isDarkTheme ? '#F5F5F7' : '#0F172A') }}>{category}</button>)}
        </div>,
        document.body
      )}
    </div>
  )
}

function AssetEditorTable({ type, rows, categories, invalidRows, invalidCategoryRows, onCellChange, onDelete, onPhotoUpload, onPhotoDelete, onOpenImage }) {
  return (
    <div className="overflow-x-auto">
      <table className="asset-editor-table w-full text-sm">
        <thead>
          <tr>
            <th style={{ minWidth: 165 }}>Категория</th><th>Модель</th><th>Серийный номер</th><th>Кол-во</th><th>Цена</th><th>Комментарий</th><th>Фото</th><th aria-label="Удалить" />
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={row._tempKey || row.id}>
              <td style={{ minWidth: 165 }}><CategoryInput value={row.category} categories={categories} invalid={invalidCategoryRows.includes(row.id)} onChange={value => onCellChange(type, row._tempKey || row.id, 'category', value)} /></td>
              <td><input type="text" value={row.model || ''} onChange={event => onCellChange(type, row._tempKey || row.id, 'model', event.target.value)} placeholder="Модель" /></td>
              <td><input type="text" value={row.serial || ''} onChange={event => onCellChange(type, row._tempKey || row.id, 'serial', event.target.value)} aria-invalid={invalidRows.includes(row.id)} placeholder="Серийный номер" /></td>
              <td><input type="number" min="0" step="1" value={row.quantity ?? ''} placeholder="Кол-во" onChange={event => onCellChange(type, row._tempKey || row.id, 'quantity', event.target.value)} /></td>
              <td><div className="flex items-center gap-1"><input type="text" inputMode="numeric" value={row.price ?? ''} placeholder="Цена" onChange={event => onCellChange(type, row._tempKey || row.id, 'price', event.target.value)} onBlur={event => onCellChange(type, row._tempKey || row.id, 'price', formatPriceInput(event.target.value))} aria-label="Цена в рублях" /></div></td>
              <td><input type="text" value={row.comment || ''} onChange={event => onCellChange(type, row._tempKey || row.id, 'comment', event.target.value)} placeholder="Комментарий" /></td>
              <td>
                {row.photo_url ? (
                  <div className="relative inline-flex group">
                    <button type="button" className="p-0" onClick={() => onOpenImage(row.photo_url)} aria-label="Открыть фото"><img src={row.photo_url} alt="" className="h-10 w-10 object-cover" /></button>
                    <button type="button" onClick={() => onPhotoDelete(type, index, row.photo_url)} className="delete-action absolute -right-2 -top-2 opacity-0 group-hover:opacity-100" aria-label="Удалить фото"><Icon name="close" /></button>
                  </div>
                ) : (
                  <label className="secondary-action inline-flex cursor-pointer items-center gap-1 px-2 py-1 text-xs"><Icon name="upload" />Фото<input type="file" accept="image/*" onChange={event => onPhotoUpload(type, index, event.target.files[0])} className="hidden" /></label>
                )}
              </td>
              <td><button type="button" onClick={() => onDelete(type, row.id)} className="delete-action" title="Удалить строку" aria-label="Удалить строку"><Icon name="trash" /></button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function getUserInitials(user) {
  const name = String(user?.display_name || user?.sam_account_name || '').trim()
  const parts = name.split(/\s+/).filter(Boolean)
  return (parts.length > 1 ? `${parts[0][0]}${parts[1][0]}` : name.slice(0, 2) || 'U').toUpperCase()
}

function ConfirmModal({ open, title, onCancel, onConfirm }){
  if(!open) return null
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center">
      <div onClick={onCancel} className="absolute inset-0 bg-black/40" />
      <div className="confirm-modal-card bg-white rounded p-6 z-50 max-w-md w-full">
        <h3 className="font-semibold mb-4">{title}</h3>
        <div className="flex justify-end gap-2">
          <button onClick={onCancel} className="px-3 py-1 border rounded">Отмена</button>
          <button onClick={onConfirm} className="secondary-action px-3 py-1">Удалить</button>
        </div>
      </div>
    </div>
  )
}

export default function AdminPanel({ locations: initialLocations, currentUser, onLocationDeleted }){
  const [locations, setLocations] = useState(initialLocations || [])
  const [filteredLocations, setFilteredLocations] = useState(initialLocations || [])
  const [itAssets, setItAssets] = useState([])
  const [nonItAssets, setNonItAssets] = useState([])
  const [assetCategories, setAssetCategories] = useState([])
  const [invalidCategoryRows, setInvalidCategoryRows] = useState([])
  const [showAdd, setShowAdd] = useState(false)
  const [newLoc, setNewLoc] = useState({name:'', address:'', id:''})
  const [confirm, setConfirm] = useState({open:false, loc:null})

  // Active tab for tables: 'it' or 'equipment'
  const [activeTab, setActiveTab] = useState('it')

  const [editLocation, setEditLocation] = useState(null)
  const [locationSearch, setLocationSearch] = useState('')
  const debouncedLocationSearch = useDebounce(locationSearch, 100)
  const [showLocationDropdown, setShowLocationDropdown] = useState(false)
  const locationDropdownRef = useRef(null)

  const [loadingLocations, setLoadingLocations] = useState(false)
  const [loadingAssets, setLoadingAssets] = useState(false)
  const [saving, setSaving] = useState(false)
  const [statusMessage, setStatusMessage] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [invalidRows, setInvalidRows] = useState([])
  const [selectedImage, setSelectedImage] = useState(null)
  const [appUsers, setAppUsers] = useState([])
  const [usersLoading, setUsersLoading] = useState(false)
  const [usersError, setUsersError] = useState('')
  const [usersExpanded, setUsersExpanded] = useState(false)
  const [userSearch, setUserSearch] = useState('')

  const filteredAppUsers = useMemo(() => {
    const query = userSearch.trim().toLowerCase()
    if (!query) return appUsers
    return appUsers.filter((employee) => [employee.display_name, employee.sam_account_name, employee.department]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(query)))
  }, [appUsers, userSearch])

  const loadAppUsers = useCallback(async () => {
    setUsersLoading(true)
    setUsersError('')
    try {
      const response = await fetch('/api/admin/users', { credentials: 'include' })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(payload.error || 'Не удалось загрузить пользователей')
      setAppUsers(payload.users || [])
    } catch (error) {
      setUsersError(error.message)
    } finally {
      setUsersLoading(false)
    }
  }, [])

  const changeUserRole = async (employee, nextRole) => {
    if (employee.role === nextRole || (employee.id === currentUser?.id && nextRole === 'user')) return
    try {
      const response = await fetch(`/api/admin/users/${employee.id}/role`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ role: nextRole })
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(payload.error || 'Не удалось изменить роль')
      setAppUsers((users) => users.map((user) => user.id === employee.id ? payload.user : user))
    } catch (error) {
      setUsersError(error.message)
    }
  }

  const deleteUser = async (employee) => {
    if (currentUser?.role !== 'super_admin' || employee.id === currentUser?.id || employee.role === 'super_admin') return
    if (!window.confirm(`Удалить сотрудника «${employee.display_name || employee.sam_account_name}» из списка пользователей?`)) return
    try {
      const response = await fetch(`/api/admin/users/${employee.id}`, { method: 'DELETE', credentials: 'include' })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(payload.error || 'Не удалось удалить пользователя')
      setAppUsers((users) => users.filter((user) => user.id !== employee.id))
    } catch (error) {
      setUsersError(error.message)
    }
  }

  useEffect(() => {
    loadAppUsers()
  }, [loadAppUsers])

  useEffect(() => {
    function handleClickOutside(event) {
      if (locationDropdownRef.current && !locationDropdownRef.current.contains(event.target)) {
        setShowLocationDropdown(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // Загрузка списка объектов при старте
  useEffect(()=>{
    async function loadLocations(){
      console.log('Loading locations...')
      setLoadingLocations(true)
      setErrorMessage('')
      try {
        const { data, error } = await supabase
          .from('locations')
          .select('id,name,address')
          .order('name')

        console.log('Locations loaded:', data, error)

        if (error) {
          console.error('Load locations error:', error)
          if (error.status === 401 || error.status === 403) {
            setErrorMessage(
              'Ошибка доступа к таблице locations. Запустите в Supabase: GRANT ALL ON locations TO anon;'
            )
          } else if (error.message?.includes('does not exist')) {
            setErrorMessage(
              'Таблица locations не найдена. Проверьте схему или создайте таблицу вручную.'
            )
          } else {
            setErrorMessage('Не удалось загрузить объекты')
          }
          setLocations([])
          return
        }

        if (!data || data.length === 0) {
          setLocations([])
          return
        }

        setLocations(data)
        setFilteredLocations(data)
      } catch (err) {
        console.error('Load locations error:', err)
        const message = err?.message || String(err)
        if (message.includes('permission') || message.includes('401') || message.includes('403')) {
          setErrorMessage(
            'Ошибка доступа: выполните в Supabase: GRANT ALL ON locations TO anon;'
          )
        } else if (message.includes('does not exist')) {
          setErrorMessage(
            'Таблица locations не найдена. Создайте её в Supabase или проверьте имя таблицы.'
          )
        } else {
          setErrorMessage('Не удалось загрузить объекты')
        }
        setLocations([])
      } finally {
        setLoadingLocations(false)
      }
    }
    loadLocations()
  },[])

  // Загрузка техники при выборе объекта
  const loadAssets = async (locationId) => {
    if (!locationId) return;

    setAssetCategories([])
    console.log('Loading assets for location_id:', locationId)
    setLoadingAssets(true)
    setErrorMessage('')
    try {
      const { itAssets: itData, equipmentAssets: eqData } = await adminRequest(`/api/locations/${locationId}/assets`)
      
      const cleanItData = itData || []
      const cleanEqData = eqData || []
      setItAssets(cleanItData)
      setNonItAssets(cleanEqData)
      setAssetCategories([...new Set([...cleanItData, ...cleanEqData].map(row => String(row?.category || '').trim()).filter(Boolean))])
      
      console.log('IT assets loaded:', cleanItData.length || 0)
      console.log('Equipment assets loaded:', cleanEqData.length || 0)
    } catch (error) {
      console.error('Load assets error:', error)
      setErrorMessage(error.message || 'Не удалось загрузить технику')
    } finally {
      setLoadingAssets(false)
    }
  }

  useEffect(()=>{
    console.log('Edit location changed:', editLocation?.id, editLocation?.name)
    if(!editLocation?.id){
      setItAssets([])
      setNonItAssets([])
      setAssetCategories([])
      return
    }
    loadAssets(editLocation.id)
  },[editLocation])

  // Создание нового объекта
  async function createLocation(){
    console.log('createLocation called with:', newLoc)
    
    // Валидация полей
    if(!newLoc.name.trim()){
      console.error('Validation error: name is empty')
      setErrorMessage('Название объекта обязательно')
      return
    }
    
    if(newLoc.name.trim().length < 2){
      console.error('Validation error: name too short')
      setErrorMessage('Название объекта должно содержать минимум 2 символа')
      return
    }
    
    setSaving(true)
    setErrorMessage('')
    setStatusMessage('')
    
    try {
      const payload = { 
        name: sanitizeInput(newLoc.name), 
        address: sanitizeInput(newLoc.address)
      }
      // Supabase генерирует id автоматически, не добавляем его в payload
      
      const { location: data } = await adminRequest('/api/admin/locations', { method: 'POST', body: JSON.stringify(payload) })
      
      setLocations(prev => [data, ...prev])
      setFilteredLocations(prev => [data, ...prev])
      setNewLoc({name:'', address:'', id:''})
      setShowAdd(false)
      setStatusMessage('Объект создан')
      console.log('Location created successfully:', data)
    } catch (err) {
      console.error('Create location error:', err)
      const errorMsg = err?.message || String(err)
      
      if(errorMsg.includes('duplicate key') || errorMsg.includes('unique constraint')){
        setErrorMessage('Объект с таким ID уже существует')
      } else if(errorMsg.includes('permission') || errorMsg.includes('401') || errorMsg.includes('403')){
        setErrorMessage('Ошибка доступа: недостаточно прав для создания объекта')
      } else if(errorMsg.includes('does not exist')){
        setErrorMessage('Таблица locations не найдена')
      } else {
        setErrorMessage(`Ошибка создания объекта: ${errorMsg}`)
      }
    } finally {
      setSaving(false)
    }
  }

  // Удаление объекта и всей его техники
  async function deleteLocation(loc){
    if(!loc) return
    setSaving(true)
    setErrorMessage('')
    try {
      await adminRequest(`/api/admin/locations/${loc.id}`, { method: 'DELETE' })
      
      setLocations(prev => prev.filter(l => l.id !== loc.id))
      onLocationDeleted?.(loc.id)
      setItAssets(prev => prev.filter(a => a.location_id !== loc.id))
      setNonItAssets(prev => prev.filter(a => a.location_id !== loc.id))
      
      if(editLocation?.id === loc.id){
        setEditLocation(null)
        setLocationSearch('')
      }
      setConfirm({open:false, loc:null})
      setStatusMessage('Объект удалён')
    } catch (err) {
      console.error('Delete location error:', err)
      setErrorMessage(`Ошибка удаления объекта: ${err.message}`)
    } finally {
      setSaving(false)
    }
  }

  const selectLocation = useCallback((loc) => {
    console.log('Dropdown selected location:', loc?.id, loc?.name)
    if (!loc) {
      setEditLocation(null)
      return
    }
    setEditLocation(loc)
  }, [])

  // Изменение ячейки в таблице
  const handleCellChange = useCallback((type, id, field, value) => {
    const updateRow = row => {
      // Ищем по _tempKey для новых строк, по id для существующих
      if (row._tempKey === id || row.id === id) {
        return {...row, [field]: value}
      }
      return row
    }

    if (type === 'it') {
      setItAssets(prev => prev.map(updateRow))
    } else {
      setNonItAssets(prev => prev.map(updateRow))
    }

    if (field === 'serial' && String(value).trim() !== '') {
      setInvalidRows(prev => prev.filter(item => item !== id))
    }
    if (field === 'category' && String(value).trim() !== '') {
      setInvalidCategoryRows(prev => prev.filter(item => item !== id))
    }
  }, [])

  // Добавление строки в IT таблицу
  function addItRow(){
    if(!editLocation?.id) return
    setItAssets(prev => [
      ...prev,
      {
        _tempKey: crypto.randomUUID(), // Уникальный ключ для React (НЕ для БД!)
        serial: "",
        category: "",
        model: "",
        quantity: "",
        price: 0,
        comment: "",
        notes: "",
        photo_url: null,
        location_id: Number(editLocation.id)
      }
    ])
  }

  // Добавление строки в таблицу оборудования
  function addNonItRow(){
    if(!editLocation?.id) return
    setNonItAssets(prev => [
      ...prev,
      {
        _tempKey: crypto.randomUUID(), // Уникальный ключ для React
        serial: "",
        category: "",
        model: "",
        quantity: "",
        price: 0,
        comment: "",
        notes: "",
        photo_url: null,
        location_id: Number(editLocation.id)
      }
    ])
  }

  // Удаление строки
  async function deleteRow(type, id){
    if (type === 'it') {
      setItAssets(prev => prev.filter(r => r.id !== id))
    } else {
      setNonItAssets(prev => prev.filter(r => r.id !== id))
    }
    
    if(!id || String(id).startsWith('new-')){
      setStatusMessage('Строка удалена')
      return
    }
    
    try {
      const tableName = type === 'it' ? 'it_assets' : 'equipment_assets'
      await adminRequest(`/api/admin/assets/${tableName}/${id}`, { method: 'DELETE' })
      setStatusMessage('Строка удалена из базы')
    } catch (err) {
      console.error('Delete row error:', err)
      setErrorMessage(`Ошибка удаления строки: ${err.message}`)
      loadAssets(editLocation.id)
    }
  }

  // Загрузка фото
  const handlePhotoUpload = async (type, rowIndex, file) => {
    if (!file) return
    const fileExt = file.name.split('.').pop()
    const fileName = `${Date.now()}-${Math.random().toString(36).substring(7)}.${fileExt}`
    const fileData = await new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(reader.result)
      reader.onerror = reject
      reader.readAsDataURL(file)
    })
    const tableName = type === 'it' ? 'it_assets' : 'equipment_assets'
    const rows = type === "it" ? itAssets : nonItAssets
    const setRows = type === "it" ? setItAssets : setNonItAssets
    const row = rows[rowIndex]
    try {
      const { publicUrl } = await adminRequest('/api/admin/assets/photo', {
        method: 'POST',
        body: JSON.stringify({ table: row?.id ? tableName : undefined, id: row?.id, fileName, fileData, contentType: file.type })
      })

      setRows(prev => {
        const updated = [...prev]
        if (updated[rowIndex]) updated[rowIndex] = { ...updated[rowIndex], photo_url: publicUrl }
        return updated
      })
      setStatusMessage(row?.id ? ' Фото успешно загружено' : ' Фото загружено (сохранится при сохранении записи)')
    } catch (error) {
      setErrorMessage(`Ошибка загрузки фото: ${error.message}`)
    }
  }

  // Удаление фото
  const handlePhotoDelete = async (type, rowIndex, currentUrl) => {
    if (!currentUrl) return
    const fileName = currentUrl.split('/').pop()
    const tableName = type === 'it' ? 'it_assets' : 'equipment_assets'
    const rows = type === "it" ? itAssets : nonItAssets
    const setRows = type === "it" ? setItAssets : setNonItAssets
    
    const row = rows[rowIndex]
    
    try {
      await adminRequest('/api/admin/assets/photo', {
        method: 'DELETE',
        body: JSON.stringify({ table: row?.id ? tableName : undefined, id: row?.id, fileName })
      })
      setRows(prev => {
        const updated = [...prev]
        if (updated[rowIndex]) updated[rowIndex] = { ...updated[rowIndex], photo_url: null }
        return updated
      })
      setStatusMessage('Фото удалено')
    } catch (error) {
      setErrorMessage(`Ошибка удаления фото: ${error.message}`)
    }
  }

  // Сохранение изменений в базу
  const handleSave = async () => {
    if(!editLocation?.id) {
      setErrorMessage("Выберите объект для редактирования")
      return
    }
    
    setSaving(true)
    setErrorMessage(null)
    setStatusMessage("")
    setInvalidRows([])
    setInvalidCategoryRows([])
    
    try {
      const invalidCategoryIds = [...itAssets, ...nonItAssets].filter(r => !String(r.category || '').trim()).map(r => r.id)

      if (invalidCategoryIds.length > 0) {
        setInvalidCategoryRows(invalidCategoryIds)
        setErrorMessage("Выберите категорию у всех строк перед сохранением.")
        setSaving(false)
        return
      }

      // === IT ТЕХНИКА ===
      // Фильтруем пустые строки перед сохранением
      const hasMeaningfulData = (row) => {
        return Boolean(
          String(row?.serial || '').trim() ||
          String(row?.model || '').trim() ||
          String(row?.category || '').trim()
        )
      }
      
      const newITRows = itAssets.filter(row => !row.id && hasMeaningfulData(row))
      const existingITRows = itAssets.filter(row => row.id && hasMeaningfulData(row))
      
      const newITPayload = newITRows.map(({_tempKey, ...row}) => ({
          serial: sanitizeInput(row.serial),
          category: sanitizeInput(row.category),
          model: sanitizeInput(row.model),
          notes: sanitizeInput(row.notes),
          photo_url: row.photo_url || null,
          price: Number(String(row.price ?? 0).replace(/\s+/g, '')) || 0,
          comment: sanitizeInput(row.comment || ''),
          quantity: String(sanitizeInput(row.quantity) || '1'),
          location_id: Number(editLocation.id)
      }))
      const existingITPayload = existingITRows.map(row => ({
          id: Number(row.id),
          serial: sanitizeInput(row.serial),
          category: sanitizeInput(row.category),
          model: sanitizeInput(row.model),
          notes: sanitizeInput(row.notes),
          photo_url: row.photo_url || null,
          price: Number(String(row.price ?? 0).replace(/\s+/g, '')) || 0,
          comment: sanitizeInput(row.comment || ''),
          quantity: String(sanitizeInput(row.quantity) || '1'),
          location_id: Number(editLocation.id)
      }))
      let savedIT = []
      if (newITPayload.length || existingITPayload.length) {
        const result = await adminRequest('/api/admin/assets/batch', {
          method: 'POST',
          body: JSON.stringify({ table: 'it_assets', newRows: newITPayload, existingRows: existingITPayload })
        })
        savedIT = result.rows || []
      }
      
      // === ОБОРУДОВАНИЕ ===
      const newEqRows = nonItAssets.filter(row => !row.id && hasMeaningfulData(row))
      const existingEqRows = nonItAssets.filter(row => row.id && hasMeaningfulData(row))
      
      const newEqPayload = newEqRows.map(({_tempKey, ...row}) => ({
          serial: sanitizeInput(row.serial),
          category: sanitizeInput(row.category),
          model: sanitizeInput(row.model),
          notes: sanitizeInput(row.notes),
          photo_url: row.photo_url || null,
          price: Number(String(row.price ?? 0).replace(/\s+/g, '')) || 0,
          comment: sanitizeInput(row.comment || ''),
          quantity: String(sanitizeInput(row.quantity) || '1'),
          location_id: Number(editLocation.id)
      }))
      const existingEqPayload = existingEqRows.map(row => ({
          id: Number(row.id),
          serial: sanitizeInput(row.serial),
          category: sanitizeInput(row.category),
          model: sanitizeInput(row.model),
          notes: sanitizeInput(row.notes),
          photo_url: row.photo_url || null,
          price: Number(String(row.price ?? 0).replace(/\s+/g, '')) || 0,
          comment: sanitizeInput(row.comment || ''),
          quantity: String(sanitizeInput(row.quantity) || '1'),
          location_id: Number(editLocation.id)
      }))
      let savedEq = []
      if (newEqPayload.length || existingEqPayload.length) {
        const result = await adminRequest('/api/admin/assets/batch', {
          method: 'POST',
          body: JSON.stringify({ table: 'equipment_assets', newRows: newEqPayload, existingRows: existingEqPayload })
        })
        savedEq = result.rows || []
      }

      setItAssets(savedIT || [])
      setNonItAssets(savedEq || [])
      const refreshed = await adminRequest(`/api/locations/${editLocation.id}/assets`)
      const refreshedItAssets = refreshed.itAssets || []
      const refreshedEquipmentAssets = refreshed.equipmentAssets || []
      setItAssets(refreshedItAssets)
      setNonItAssets(refreshedEquipmentAssets)
      setAssetCategories([...new Set([...refreshedItAssets, ...refreshedEquipmentAssets].map(row => String(row?.category || '').trim()).filter(Boolean))])
      setStatusMessage('Изменения сохранены')
      
    } catch (error) {
      console.error("Save error:", error)
      setErrorMessage(`Ошибка сохранения: ${error.message}`)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-page)] text-[var(--text-primary)]">
      <main className="admin-page mx-auto w-full max-w-[1120px] px-4 py-8 md:px-8">
        <h1 className="mb-6 flex items-center gap-2 text-2xl font-semibold tracking-wide text-[var(--text-primary)]">ПАНЕЛЬ АДМИНИСТРАТОРА</h1>

        <section className="admin-users mb-8 w-full overflow-hidden rounded-md border border-[var(--border-color)] bg-[var(--bg-surface)]">
          <button
            type="button"
            onClick={() => setUsersExpanded((expanded) => !expanded)}
            className="users-toggle flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-slate-50"
            aria-expanded={usersExpanded}
          >
            <div className="min-w-0">
              <h2 className="font-semibold text-slate-800">Пользователи</h2>
              <div className="mt-0.5 text-xs text-slate-500">Всего: {appUsers.length} · Админов: {appUsers.filter((employee) => ['admin', 'super_admin'].includes(employee.role)).length}</div>
            </div>
            <span className="inline-flex shrink-0 items-center gap-2 text-sm text-slate-500">{usersExpanded ? 'Свернуть' : 'Развернуть'}<Icon name="chevron" className={`h-4 w-4 transition-transform ${usersExpanded ? 'rotate-180' : ''}`} /></span>
          </button>

          {usersExpanded && (
            <div className="border-t border-slate-100 px-4 py-3">
              <div className="mb-3 flex flex-col gap-2 sm:flex-row">
                <input
                  type="search"
                  value={userSearch}
                  onChange={(event) => setUserSearch(event.target.value)}
                  placeholder="Поиск по ФИО, логину или отделу"
                  className="min-w-0 flex-1 rounded-md border border-slate-200 px-3 py-2 text-sm focus:border-slate-400 focus:outline-none"
                />
                <button onClick={loadAppUsers} disabled={usersLoading} className="rounded-md border border-slate-200 px-3 py-2 text-sm hover:bg-slate-50 disabled:opacity-50">Обновить</button>
              </div>
              {usersError && <div className="mb-3 rounded bg-red-50 px-3 py-2 text-sm text-red-700">{usersError}</div>}
              {usersLoading ? <div className="py-3 text-sm text-slate-500">Загрузка пользователей...</div> : (
                <div className="admin-user-list space-y-2">
                  {filteredAppUsers.length === 0 && <div className="py-3 text-sm text-slate-500">Сотрудники не найдены</div>}
                  {filteredAppUsers.map((employee) => {
                    const isSelfAdmin = employee.id === currentUser?.id
                    const canChangeRole = !isSelfAdmin && employee.role !== 'super_admin' && (currentUser?.role === 'super_admin' || employee.role === 'user')
                    return (
                      <div key={employee.id} className="flex flex-col gap-3 rounded-lg border border-slate-100 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-700">{getUserInitials(employee)}</span>
                          <div className="min-w-0">
                            <div className="truncate text-sm font-medium text-slate-800">{employee.display_name || employee.sam_account_name}</div>
                            <div className="truncate text-xs text-slate-500">@{employee.sam_account_name}</div>
                            {employee.title && <div className="truncate text-xs text-slate-500">{employee.title}</div>}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-2 sm:pl-3">
                          <span className={`rounded-md px-2 py-1 text-xs font-medium ${employee.role === 'super_admin' ? 'bg-amber-100 text-amber-800' : employee.role === 'admin' ? 'bg-violet-100 text-violet-700' : 'bg-slate-100 text-slate-600'}`}>{employee.role === 'super_admin' ? 'Главный админ' : employee.role}</span>
                          <select value={employee.role} disabled={!canChangeRole} onChange={(event) => changeUserRole(employee, event.target.value)} title={isSelfAdmin ? 'Нельзя изменить собственную роль' : employee.role === 'super_admin' ? 'Главный администратор защищён' : !canChangeRole ? 'Только главный администратор может менять роль администратора' : 'Изменить роль'} className="rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-700 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:opacity-60">
                            <option value="user">user</option>
                            <option value="admin">admin</option>
                          </select>
                          {currentUser?.role === 'super_admin' && !isSelfAdmin && employee.role !== 'super_admin' && (
                            <button type="button" onClick={() => deleteUser(employee)} title="Удалить сотрудника" className="delete-action rounded-md p-1.5"><Icon name="trash" /></button>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )}
        </section>

        {errorMessage && <div className="mb-4 rounded border border-red-200 bg-red-50 p-3 text-red-700 dark:text-[#FCA5A5]">{errorMessage}</div>}
        {statusMessage && <div className="admin-toast mb-4 flex items-center gap-2" role="status"><svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 4 4L19 6" /></svg>{statusMessage}</div>}

        <section className="admin-workspace w-full rounded-md border border-[var(--border-color)] bg-[var(--bg-surface)] p-8 text-[var(--text-primary)]">
          <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold"><Icon name="edit" />Редактор техники</h2>
          
          <div className="flex flex-col md:flex-row gap-2 md:gap-4 mb-6">
            <div className="relative flex-1" ref={locationDropdownRef}>
              <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Поиск объекта..."
                value={locationSearch}
                onChange={(e) => {
                  setLocationSearch(e.target.value)
                  const filtered = locations.filter(loc =>
                    loc.name.toLowerCase().includes(e.target.value.toLowerCase()) ||
                    loc.address?.toLowerCase().includes(e.target.value.toLowerCase())
                  )
                  setFilteredLocations(filtered)
                  setShowLocationDropdown(true)
                }}
                onFocus={() => setShowLocationDropdown(true)}
                onBlur={() => setTimeout(() => setShowLocationDropdown(false), 200)}
                className="w-full border border-gray-300 rounded py-2 pl-9 pr-4 focus:ring-2 focus:ring-orange-500 focus:border-transparent focus:outline-none transition"
              />
              
              {showLocationDropdown && (
                <div className="absolute mt-1 max-h-60 overflow-y-auto rounded shadow-lg border border-gray-200 w-full bg-white z-50">
                  {filteredLocations.map(loc => (
                      <div
                        key={loc.id}
                        onClick={() => {
                          setEditLocation(loc)
                          setLocationSearch(loc.name)
                          setShowLocationDropdown(false)
                        }}
                        className="admin-location-option px-4 py-2 cursor-pointer border-b last:border-b-0 transition"
                      >
                        <div className="font-medium text-gray-800">{loc.name}</div>
                        {loc.address && (
                          <div className="text-sm text-gray-500">{loc.address}</div>
                        )}
                      </div>
                    ))}
                  
                  {filteredLocations.length === 0 && (
                    <div className="px-4 py-3 text-gray-500 text-center text-sm">
                      Ничего не найдено
                    </div>
                  )}
                </div>
              )}
            </div>

            <button 
              onClick={() => setShowAdd(true)}
              className="secondary-action w-full md:w-auto px-4 py-2 transition"
              disabled={saving}
            >
              <span className="inline-flex items-center gap-2"><Icon name="plus" />Добавить</span>
            </button>

            {editLocation && (
              <button
                onClick={() => setConfirm({open:true, loc: editLocation})}
                className="secondary-action w-full md:w-auto px-4 py-2 transition"
                disabled={saving}
              >
                <span className="inline-flex items-center gap-2"><Icon name="trash" />Удалить</span>
              </button>
            )}
          </div>

          {!editLocation ? (
            <div className="text-center py-10 text-gray-500 bg-gray-50 rounded-lg">
              <p className="text-lg">Выберите объект, чтобы начать редактирование</p>
            </div>
          ) : (
            <div>
              <div className="mb-6 border-b border-[var(--border-color)] bg-transparent py-4">
                <div className="edit-location-label text-sm text-[var(--text-primary)]">
                  <strong className="inline-flex items-center gap-1.5 leading-6"><Icon name="location" className="h-4 w-4" />Редактируете:</strong>
                  <span className="leading-6">{editLocation.name}</span>
                  {editLocation.address && <span className="leading-6 text-[var(--text-secondary)]">• {editLocation.address}</span>}
                </div>
              </div>

              {loadingAssets ? (
                <div className="p-8 text-center text-gray-600">Загрузка техники...</div>
              ) : (
                <div>
                  <div className="inventory-tabs mb-5 flex gap-6 border-b border-[var(--border-color)]" data-ignore-autocomplete="true">
                    <button
                      onClick={(e) => { e.stopPropagation(); setActiveTab('it'); setShowLocationDropdown(false); }}
                      onMouseDown={(e) => e.preventDefault()}
                      className={`inventory-tab border-b-2 py-3 text-sm font-medium transition-colors ${activeTab === 'it' ? 'is-active' : ''}`}
                    >
                      <span className="inline-flex items-center gap-2"><Icon name="laptop" />IT ТЕХНИКА</span>
                    </button>
                    <button
                      onClick={(e) => { e.stopPropagation(); setActiveTab('equipment'); setShowLocationDropdown(false); }}
                      onMouseDown={(e) => e.preventDefault()}
                      className={`inventory-tab border-b-2 py-3 text-sm font-medium transition-colors ${activeTab === 'equipment' ? 'is-active' : ''}`}
                    >
                      <span className="inline-flex items-center gap-2"><Icon name="equipment" />ОБОРУДОВАНИЕ</span>
                    </button>
                  </div>

                  {activeTab === 'it' && (
                    <div className="asset-editor-table mb-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between p-4 border-b bg-gray-50 rounded-t-lg">
                        <div className="flex items-center gap-2">
                          <button 
                            onClick={addItRow} 
                            disabled={saving}
                            className="secondary-action px-3 py-1.5 text-sm transition disabled:opacity-50"
                          >
                            <span className="inline-flex items-center gap-2"><Icon name="plus" />Добавить</span>
                          </button>
                        </div>
                      </div>

                      {itAssets.length === 0 ? (
                        <div className="p-8 text-center text-gray-500">Нет IT техники для этого объекта</div>
                      ) : (
                        <>
                          <div className="editor-mobile-list md:hidden space-y-4">
                            {itAssets.map((r, index) => (
                              <div key={r._tempKey || r.id} className="editor-mobile-row border rounded-lg p-4 bg-white shadow-sm space-y-4">
                                <div className="editor-row-actions flex items-center justify-between">
                                  <span className="text-sm font-semibold text-gray-600">Запись #{index + 1}</span>
                                  <button
                                    type="button"
                                    onClick={() => deleteRow("it", r.id)}
                                    className="delete-action p-2 rounded"
                                  >
                                    <Icon name="trash" />
                                  </button>
                                </div>

                                <div className="editor-model">
                                  <label className="block text-xs font-semibold text-gray-600 mb-1">Модель</label>
                                  <input
                                    type="text"
                                    value={r.model || ""}
                                    onChange={(e) => handleCellChange("it", r._tempKey || r.id, "model", e.target.value)}
                                    className="w-full px-3 py-2 border rounded focus:ring-2 focus:ring-blue-500 focus:outline-none"
                                  />
                                </div>

                                <div className="editor-photo">
                                  <label className="block text-xs font-semibold text-gray-600 mb-1">Изображение устройства</label>
                                  {r.photo_url ? (
                                    <div className="relative group w-24 h-24">
                                      <img 
                                        src={r.photo_url} 
                                        alt="Equipment" 
                                        className="w-full h-full object-cover rounded cursor-pointer"
                                        onClick={() => setSelectedImage(r.photo_url)}
                                      />
                                      <button
                                        onClick={() => handlePhotoDelete("it", index, r.photo_url)}
                                        className="delete-action absolute -top-2 -right-2 rounded-full p-1 opacity-0 group-hover:opacity-100 transition-opacity"
                                      >
                                        <Icon name="close" />
                                      </button>
                                    </div>
                                  ) : (
                                    <label className="flex items-center justify-center w-24 h-24 border-2 border-dashed border-gray-300 rounded cursor-pointer hover:bg-gray-50 text-blue-500 text-sm">
                                      <span className="inline-flex items-center gap-2"><Icon name="upload" />Загрузить</span>
                                      <input
                                        type="file"
                                        accept="image/*"
                                        onChange={(e) => handlePhotoUpload("it", index, e.target.files[0])}
                                        className="hidden"
                                      />
                                    </label>
                                  )}
                                </div>

                                <div className="editor-serial">
                                  <label className="block text-xs font-semibold text-gray-600 mb-1">Серийник</label>
                                  <input
                                    type="text"
                                    value={r.serial || ""}
                                    onChange={(e) => handleCellChange("it", r._tempKey || r.id, "serial", e.target.value)}
                                    className={`w-full px-3 py-2 border rounded focus:ring-2 focus:ring-blue-500 focus:outline-none ${invalidRows.includes(r.id) ? "ring-2 ring-red-500 border-red-500" : ""}`}
                                    placeholder="Введите серийный номер"
                                  />
                                </div>

                                <div className="editor-category">
                                  <label className="block text-xs font-semibold text-gray-600 mb-1">Категория</label>
                                  <CategoryInput value={r.category} categories={assetCategories} invalid={invalidCategoryRows.includes(r.id)} onChange={value => handleCellChange("it", r._tempKey || r.id, "category", value)} className="w-full px-3 py-2 border rounded focus:ring-2 focus:ring-blue-500 focus:outline-none" />
                                </div>

                                <div className="editor-quantity">
                                  <label className="block text-xs font-semibold text-gray-600 mb-1">Кол-во</label>
                                  <input
                                    type="text"
                                    value={r.quantity ?? ''}
                                    placeholder="Кол-во"
                                    onChange={(e) => handleCellChange("it", r._tempKey || r.id, "quantity", e.target.value)}
                                    className="w-full px-3 py-2 border rounded w-20"
                                  />
                                </div>
                                <div className="editor-price">
                                  <label className="block text-xs font-semibold text-gray-600 mb-1">Цена, ₽</label>
                                  <input type="text" inputMode="numeric" value={r.price ?? ''} placeholder="Цена" onChange={(e) => handleCellChange("it", r._tempKey || r.id, "price", e.target.value)} onBlur={e => handleCellChange("it", r._tempKey || r.id, "price", formatPriceInput(e.target.value))} className="w-full px-3 py-2 border rounded" />
                                </div>
                                <div className="editor-comment"><label className="block text-xs font-semibold text-gray-600 mb-1">Комментарий</label><input type="text" value={r.comment || ''} onChange={e => handleCellChange("it", r._tempKey || r.id, "comment", e.target.value)} className="w-full px-3 py-2 border rounded" /></div>
                              </div>
                            ))}
                          </div>

                          <div className="editor-desktop-table hidden md:block">
                            <AssetEditorTable type="it" rows={itAssets} categories={assetCategories} invalidRows={invalidRows} invalidCategoryRows={invalidCategoryRows} onCellChange={handleCellChange} onDelete={deleteRow} onPhotoUpload={handlePhotoUpload} onPhotoDelete={handlePhotoDelete} onOpenImage={setSelectedImage} />
                          </div>
                          <div className="hidden">
                            <table className="w-full text-sm">
                              <thead className="bg-gray-50">
                                <tr className="text-left text-gray-600 border-b">
                                  <th className="px-3 py-2">Модель</th>
                                  <th className="px-3 py-2">Фото</th>
                                  <th className="px-3 py-2">Серийник</th>
                                  <th className="px-3 py-2">Категория</th>
                                  <th className="px-3 py-2 w-16">Кол-во</th>
                                  <th className="px-3 py-2 w-10"></th>
                                </tr>
                              </thead>
                              <tbody>
                                {itAssets.map((r, index) => (
                                  <tr key={r._tempKey || r.id} className="border-t hover:bg-gray-50">
                                    <td className="px-3 py-2">
                                      <input
                                        type="text"
                                        value={r.model || ""}
                                        onChange={(e) => handleCellChange("it", r._tempKey || r.id, "model", e.target.value)}
                                        className="px-3 py-2 border rounded"
                                      />
                                    </td>
                                    <td className="px-3 py-2">
                                      {r.photo_url ? (
                                        <div className="relative group">
                                          <img 
                                            src={r.photo_url} 
                                            alt="Equipment" 
                                            className="w-12 h-12 object-cover rounded cursor-pointer"
                                            onClick={() => setSelectedImage(r.photo_url)}
                                          />
                                          <button
                                            onClick={() => handlePhotoDelete("it", index, r.photo_url)}
                                            className="delete-action absolute -top-2 -right-2 rounded-full p-1 opacity-0 group-hover:opacity-100"
                                          >
                                            <Icon name="close" />
                                          </button>
                                        </div>
                                      ) : (
                                        <label className="cursor-pointer text-blue-500 text-sm">
                                          <span className="inline-flex items-center gap-2"><Icon name="upload" />Загрузить</span>
                                          <input
                                            type="file"
                                            accept="image/*"
                                            onChange={(e) => handlePhotoUpload("it", index, e.target.files[0])}
                                            className="hidden"
                                          />
                                        </label>
                                      )}
                                    </td>
                                    <td className="px-3 py-2">
                                      <input 
                                        value={r.serial || ""} 
                                        onChange={e => handleCellChange("it", r._tempKey || r.id, "serial", e.target.value)} 
                                        className={`border rounded px-2 py-1 w-full md:w-32 min-w-[60px] focus:ring-1 focus:ring-orange-600 focus:outline-none ${invalidRows.includes(r.id) ? "ring-2 ring-red-500 border-red-500" : ""}`}
                                        placeholder="DV-001"
                                      />
                                    </td>
                                    <td className="px-3 py-2">
                                      <input 
                                        type="text" 
                                        required 
                                        placeholder="Ноутбук" 
                                        value={r.category || ""} 
                                        onChange={e => handleCellChange("it", r._tempKey || r.id, "category", e.target.value)} 
                                        className="border rounded px-2 py-1 w-full md:w-36 min-w-[60px] focus:ring-1 focus:ring-orange-600 focus:outline-none"
                                      />
                                      <div className="text-[10px] text-gray-400 mt-0.5">IT: Ноутбук, ПК...</div>
                                    </td>
                                    <td className="px-3 py-2">
                                      <input 
                                        type="text"
                                        value={r.quantity ?? ''} 
                                        onChange={e => handleCellChange("it", r._tempKey || r.id, "quantity", e.target.value)} 
                                        className="border rounded px-2 py-1 w-full md:w-16 min-w-[60px] text-center focus:ring-1 focus:ring-orange-600 focus:outline-none"
                                      />
                                    </td>
                                    <td className="px-3 py-2 text-center">
                                      <button 
                                        onClick={() => deleteRow("it", r.id)} 
                                        className="delete-action p-1 rounded transition"
                                        title="Удалить строку"
                                      >
                                        <Icon name="trash" />
                                      </button>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </>
                      )}
                    </div>
                  )}

                  {activeTab === 'equipment' && (
                    <div className="asset-editor-table">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between p-4 border-b bg-gray-50 rounded-t-lg">
                        <div className="flex items-center gap-2">
                          <button 
                            onClick={addNonItRow} 
                            disabled={saving}
                            className="secondary-action px-3 py-1.5 text-sm transition disabled:opacity-50"
                          >
                            <span className="inline-flex items-center gap-2"><Icon name="plus" />Добавить</span>
                          </button>
                        </div>
                      </div>

                      {nonItAssets.length === 0 ? (
                        <div className="p-8 text-center text-gray-500">Нет оборудования для этого объекта</div>
                      ) : (
                        <>
                          <div className="editor-mobile-list md:hidden space-y-4">
                            {nonItAssets.map((r, index) => (
                              <div key={r._tempKey || r.id} className="editor-mobile-row border rounded-lg p-4 bg-white shadow-sm space-y-4">
                                <div className="editor-row-actions flex items-center justify-between">
                                  <span className="text-sm font-semibold text-gray-600">Запись #{index + 1}</span>
                                  <button
                                    type="button"
                                    onClick={() => deleteRow("eq", r.id)}
                                    className="delete-action p-2 rounded"
                                  >
                                    <Icon name="trash" />
                                  </button>
                                </div>

                                <div className="editor-model">
                                  <label className="block text-xs font-semibold text-gray-600 mb-1">Модель</label>
                                  <input
                                    type="text"
                                    value={r.model || ""}
                                    onChange={(e) => handleCellChange("eq", r._tempKey || r.id, "model", e.target.value)}
                                    className="w-full px-3 py-2 border rounded focus:ring-2 focus:ring-blue-500 focus:outline-none"
                                  />
                                </div>

                                <div className="editor-photo">
                                  <label className="block text-xs font-semibold text-gray-600 mb-1">Изображение устройства</label>
                                  {r.photo_url ? (
                                    <div className="relative group w-24 h-24">
                                      <img 
                                        src={r.photo_url} 
                                        alt="Equipment" 
                                        className="w-full h-full object-cover rounded cursor-pointer"
                                        onClick={() => setSelectedImage(r.photo_url)}
                                      />
                                      <button
                                        onClick={() => handlePhotoDelete("eq", index, r.photo_url)}
                                        className="delete-action absolute -top-2 -right-2 rounded-full p-1 opacity-0 group-hover:opacity-100 transition-opacity"
                                      >
                                        <Icon name="close" />
                                      </button>
                                    </div>
                                  ) : (
                                    <label className="flex items-center justify-center w-24 h-24 border-2 border-dashed border-gray-300 rounded cursor-pointer hover:bg-gray-50 text-blue-500 text-sm">
                                      <span className="inline-flex items-center gap-2"><Icon name="upload" />Загрузить</span>
                                      <input
                                        type="file"
                                        accept="image/*"
                                        onChange={(e) => handlePhotoUpload("eq", index, e.target.files[0])}
                                        className="hidden"
                                      />
                                    </label>
                                  )}
                                </div>

                                <div className="editor-serial">
                                  <label className="block text-xs font-semibold text-gray-600 mb-1">Серийник</label>
                                  <input
                                    type="text"
                                    value={r.serial || ""}
                                    onChange={(e) => handleCellChange("eq", r._tempKey || r.id, "serial", e.target.value)}
                                    className={`w-full px-3 py-2 border rounded focus:ring-2 focus:ring-blue-500 focus:outline-none ${invalidRows.includes(r.id) ? "ring-2 ring-red-500 border-red-500" : ""}`}
                                    placeholder="Введите серийный номер"
                                  />
                                </div>

                                <div className="editor-category">
                                  <label className="block text-xs font-semibold text-gray-600 mb-1">Категория</label>
                                  <CategoryInput value={r.category} categories={assetCategories} invalid={invalidCategoryRows.includes(r.id)} onChange={value => handleCellChange("eq", r._tempKey || r.id, "category", value)} className="w-full px-3 py-2 border rounded focus:ring-2 focus:ring-blue-500 focus:outline-none" />
                                </div>

                                <div className="editor-quantity">
                                  <label className="block text-xs font-semibold text-gray-600 mb-1">Кол-во</label>
                                  <input
                                    type="text"
                                    value={r.quantity ?? ''}
                                    placeholder="Кол-во"
                                    onChange={(e) => handleCellChange("eq", r._tempKey || r.id, "quantity", e.target.value)}
                                    className="w-full px-3 py-2 border rounded w-20"
                                  />
                                </div>
                                <div className="editor-price">
                                  <label className="block text-xs font-semibold text-gray-600 mb-1">Цена, ₽</label>
                                  <input type="text" inputMode="numeric" value={r.price ?? ''} placeholder="Цена" onChange={(e) => handleCellChange("eq", r._tempKey || r.id, "price", e.target.value)} onBlur={e => handleCellChange("eq", r._tempKey || r.id, "price", formatPriceInput(e.target.value))} className="w-full px-3 py-2 border rounded" />
                                </div>
                                <div className="editor-comment"><label className="block text-xs font-semibold text-gray-600 mb-1">Комментарий</label><input type="text" value={r.comment || ''} onChange={e => handleCellChange("eq", r._tempKey || r.id, "comment", e.target.value)} className="w-full px-3 py-2 border rounded" /></div>
                              </div>
                            ))}
                          </div>

                          <div className="editor-desktop-table hidden md:block">
                            <AssetEditorTable type="eq" rows={nonItAssets} categories={assetCategories} invalidRows={invalidRows} invalidCategoryRows={invalidCategoryRows} onCellChange={handleCellChange} onDelete={deleteRow} onPhotoUpload={handlePhotoUpload} onPhotoDelete={handlePhotoDelete} onOpenImage={setSelectedImage} />
                          </div>
                          <div className="hidden">
                            <table className="w-full text-sm">
                              <thead className="bg-gray-50">
                                <tr className="text-left text-gray-600 border-b">
                                  <th className="px-3 py-2">Модель</th>
                                  <th className="px-3 py-2">Фото</th>
                                  <th className="px-3 py-2">Серийник</th>
                                  <th className="px-3 py-2">Категория</th>
                                  <th className="px-3 py-2 w-16">Кол-во</th>
                                  <th className="px-3 py-2 w-10"></th>
                                </tr>
                              </thead>
                              <tbody>
                                {nonItAssets.map((r, index) => (
                                  <tr key={r._tempKey || r.id} className="border-t hover:bg-gray-50">
                                    <td className="px-3 py-2">
                                      <input
                                        type="text"
                                        value={r.model || ""}
                                        onChange={(e) => handleCellChange("eq", r._tempKey || r.id, "model", e.target.value)}
                                        className="px-3 py-2 border rounded"
                                      />
                                    </td>
                                    <td className="px-3 py-2">
                                      {r.photo_url ? (
                                        <div className="relative group">
                                          <img 
                                            src={r.photo_url} 
                                            alt="Equipment" 
                                            className="w-12 h-12 object-cover rounded cursor-pointer"
                                            onClick={() => setSelectedImage(r.photo_url)}
                                          />
                                          <button
                                            onClick={() => handlePhotoDelete("eq", index, r.photo_url)}
                                            className="delete-action absolute -top-2 -right-2 rounded-full p-1 opacity-0 group-hover:opacity-100"
                                          >
                                            <Icon name="close" />
                                          </button>
                                        </div>
                                      ) : (
                                        <label className="cursor-pointer text-blue-500 text-sm">
                                          <span className="inline-flex items-center gap-2"><Icon name="upload" />Загрузить</span>
                                          <input
                                            type="file"
                                            accept="image/*"
                                            onChange={(e) => handlePhotoUpload("eq", index, e.target.files[0])}
                                            className="hidden"
                                          />
                                        </label>
                                      )}
                                    </td>
                                    <td className="px-3 py-2">
                                      <input 
                                        value={r.serial || ""} 
                                        onChange={e => handleCellChange("eq", r._tempKey || r.id, "serial", e.target.value)} 
                                        className={`border rounded px-2 py-1 w-full md:w-32 min-w-[60px] focus:ring-1 focus:ring-orange-600 focus:outline-none ${invalidRows.includes(r.id) ? "ring-2 ring-red-500 border-red-500" : ""}`}
                                        placeholder="FR-001"
                                      />
                                    </td>
                                    <td className="px-3 py-2">
                                      <input 
                                        type="text" 
                                        required 
                                        placeholder="Холодильник" 
                                        value={r.category || ""} 
                                        onChange={e => handleCellChange("eq", r._tempKey || r.id, "category", e.target.value)} 
                                        className="border rounded px-2 py-1 w-full md:w-36 min-w-[60px] focus:ring-1 focus:ring-orange-600 focus:outline-none"
                                      />
                                      <div className="text-[10px] text-gray-400 mt-0.5">Оборуд.: Стол, Стул...</div>
                                    </td>
                                    <td className="px-3 py-2">
                                      <input 
                                        type="text"
                                        value={r.quantity ?? ''} 
                                        onChange={e => handleCellChange("eq", r._tempKey || r.id, "quantity", e.target.value)} 
                                        className="border rounded px-2 py-1 w-full md:w-16 min-w-[60px] text-center focus:ring-1 focus:ring-orange-600 focus:outline-none"
                                      />
                                    </td>
                                    <td className="px-3 py-2 text-center">
                                      <button 
                                        onClick={() => deleteRow("eq", r.id)} 
                                        className="delete-action p-1 rounded transition"
                                        title="Удалить строку"
                                      >
                                        <Icon name="trash" />
                                      </button>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>
              )}

              {editLocation && (itAssets.length > 0 || nonItAssets.length > 0) && (
                <div className="mt-6">
                  <button 
                    onClick={handleSave} 
                    disabled={saving}
                    className="primary-action w-full md:w-auto sticky bottom-4 z-20 px-6 py-3 font-medium transition disabled:opacity-50"
                  >
                    {saving ? (
                      <>
                        <span className="inline-block animate-spin"><Icon name="save" /></span> Сохранение...
                      </>
                    ) : (
                      <span className="inline-flex items-center gap-2"><Icon name="save" />Сохранить все изменения</span>
                    )}
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      </main>

      {selectedImage && (
        <div 
          className="fixed inset-0 bg-black bg-opacity-75 z-50 flex items-center justify-center p-4"
          onClick={() => setSelectedImage(null)}
        >
          <img 
            src={selectedImage} 
            alt="Full size" 
            className="max-w-full max-h-[90vh] rounded"
          />
        </div>
      )}

      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div onClick={()=>setShowAdd(false)} className="absolute inset-0 bg-black/50 backdrop-blur-sm" />
          <div className="bg-white rounded-xl shadow-2xl z-50 max-w-md w-full p-6">
            <h3 className="mb-4 flex items-center gap-2 text-lg font-semibold"><Icon name="plus" />Добавить объект</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Название объекта *</label>
                <input 
                  value={newLoc.name} 
                  onChange={e => setNewLoc(s => ({...s, name: e.target.value}))} 
                  className="border rounded px-3 py-2 w-full focus:ring-2 focus:ring-orange-600 focus:outline-none"
                  placeholder="Например: Офис Москва"
                  autoFocus
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Адрес</label>
                <input 
                  value={newLoc.address} 
                  onChange={e => setNewLoc(s => ({...s, address: e.target.value}))} 
                  className="border rounded px-3 py-2 w-full focus:ring-2 focus:ring-orange-600 focus:outline-none"
                  placeholder="г. Москва, ул. Примерная, д. 1"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Идентификатор <span className="text-gray-400 font-normal">(опционально)</span></label>
                <input 
                  value={newLoc.id} 
                  onChange={e => setNewLoc(s => ({...s, id: e.target.value}))} 
                  className="border rounded px-3 py-2 w-full focus:ring-2 focus:ring-orange-600 focus:outline-none"
                  placeholder="МСК001 (авто, если пусто)"
                />
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-6">
              <button 
                onClick={()=>setShowAdd(false)} 
                className="px-4 py-2 border rounded-lg hover:bg-gray-50 transition"
                disabled={saving}
              >
                Отмена
              </button>
              <button 
                onClick={createLocation} 
                disabled={saving || !newLoc.name.trim()}
                className="secondary-action px-4 py-2 transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {saving ? 'Создание...' : 'Создать объект'}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal 
        open={confirm.open} 
        title={confirm.loc ? `Удалить объект "${confirm.loc.name}" и всю его технику?` : ''} 
        onCancel={()=>setConfirm({open:false, loc:null})} 
        onConfirm={()=>deleteLocation(confirm.loc)} 
      />
    </div>
  )
}
