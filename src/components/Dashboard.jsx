import React, { useEffect, useState } from 'react'
import * as XLSX from 'xlsx'

const EMPTY_ASSETS = []
const rublesRounded = (value) => `${Math.round(Number(value) || 0).toLocaleString('ru-RU')} р.`
const amount = (row) => {
  const quantity = row?.quantity === '' || row?.quantity === null || row?.quantity === undefined ? 1 : Number(row.quantity)
  const price = Number(String(row?.price ?? 0).replace(/\s+/g, '')) || 0
  return price * (Number.isFinite(quantity) ? quantity : 0)
}

function Icon({ name }) {
  const paths = {
    summary: <><path d="M4 19V5m0 14h16" /><path d="m7 15 4-4 3 2 5-6" /></>,
    list: <><path d="M9 6h11M9 12h11M9 18h11" /><path d="M4 6h.01M4 12h.01M4 18h.01" /></>,
    download: <><path d="M12 3v12m-4-4 4 4 4-4" /><path d="M4 17v4h16v-4" /></>,
    filter: <path d="M4 5h16l-6.5 7.5V19l-3 1v-7.5L4 5Z" />
  }
  return <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>
}

function categoryHue(value = '') {
  return [...String(value)].reduce((hue, char) => (hue * 31 + char.charCodeAt(0)) % 360, 0)
}

export default function Dashboard({ assets = EMPTY_ASSETS, summaryAssets, locationId }) {
  const [remoteAssets, setRemoteAssets] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [view, setView] = useState('list')
  const [selectedPhoto, setSelectedPhoto] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('')
  const displayedAssets = locationId ? (remoteAssets || []) : assets
  const totalsAssets = summaryAssets || displayedAssets
  const visibleAssets = selectedCategory ? totalsAssets.filter(row => (row.category || 'Без категории') === selectedCategory) : displayedAssets
  const exportAssets = selectedCategory ? visibleAssets : totalsAssets
  const totalCost = exportAssets.reduce((sum, row) => sum + amount(row), 0)
  const categories = Object.values(totalsAssets.reduce((result, row) => {
    const name = row.category || 'Без категории'
    const entry = result[name] || (result[name] = { name, count: 0, quantity: 0, total: 0 })
    entry.count += 1
    entry.quantity += Number(row.quantity) || 1
    entry.total += amount(row)
    return result
  }, {}))

  useEffect(() => {
    if (selectedCategory && !totalsAssets.some(row => (row.category || 'Без категории') === selectedCategory)) setSelectedCategory('')
  }, [selectedCategory, totalsAssets])

  useEffect(() => {
    if (!locationId) {
      setRemoteAssets(null)
      setLoadError('')
      return
    }
    setRemoteAssets(null)
    setLoadError('')
    const controller = new AbortController()
    fetch(`/api/locations/${locationId}/assets`, { credentials: 'include', signal: controller.signal })
      .then(async response => {
        const payload = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(payload.error || 'Не удалось загрузить технику')
        setRemoteAssets([...(payload.itAssets || []), ...(payload.equipmentAssets || [])])
      })
      .catch(error => { if (error.name !== 'AbortError') setLoadError(error.message) })
    return () => controller.abort()
  }, [locationId])

  useEffect(() => {
    if (!selectedPhoto) return undefined
    const handleKeyDown = event => { if (event.key === 'Escape') setSelectedPhoto('') }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [selectedPhoto])

  const downloadExcel = () => {
    const rows = [
      ['Категория', 'Модель', 'Серийный номер', 'Количество', 'Цена (р.)', 'Комментарий', 'Сумма (р.)'],
      ...exportAssets.map(row => {
        const quantity = row.quantity === '' || row.quantity == null ? 1 : Number(row.quantity) || 0
        const price = Number(String(row.price ?? 0).replace(/\s+/g, '')) || 0
        return [row.category || '', row.model || '', row.serial || row.serial_number || '', quantity, price, row.comment || '', price * quantity]
      }),
      ['', '', '', '', '', 'Итоговая сумма затрат', totalCost]
    ]
    const worksheet = XLSX.utils.aoa_to_sheet(rows)
    worksheet['!cols'] = [{ wch: 24 }, { wch: 30 }, { wch: 24 }, { wch: 14 }, { wch: 16 }, { wch: 40 }, { wch: 20 }]
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Инвентарь')
    XLSX.writeFile(workbook, 'inventory.xlsx')
  }

  if (loadError) return <div className="dashboard-empty">{loadError}</div>

  return (
    <>
    <section className="dashboard-view catalog-dashboard">
      <div className="dashboard-toolbar flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-color)] pb-3">
        <div className="dashboard-view-tabs flex items-center gap-5" role="tablist" aria-label="Представление техники">
          <button type="button" role="tab" aria-selected={view === 'summary'} onClick={() => { setSelectedCategory(''); setView('summary') }} className={`dashboard-view-tab ${view === 'summary' ? 'is-active' : ''}`}><Icon name="summary" />Сводка</button>
          <button type="button" role="tab" aria-selected={view === 'list'} onClick={() => setView('list')} className={`dashboard-view-tab ${view === 'list' ? 'is-active' : ''}`}><Icon name="list" />Список</button>
        </div>
        <button type="button" onClick={downloadExcel} className="secondary-action inline-flex items-center gap-2 px-3 py-2 text-sm"><Icon name="download" />Скачать Excel</button>
      </div>

      {view === 'summary' ? (
        <div className="category-summary grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map(category => (
            <button key={category.name} type="button" onClick={() => { setSelectedCategory(category.name); setView('list') }} className="category-summary-item block w-full cursor-pointer border-b border-[var(--border-color)] py-4 text-left transition duration-200 hover:-translate-y-0.5 hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)]">
              <h3 className="text-sm font-medium text-[var(--text-primary)]">{category.name}</h3>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">Позиций: {category.count} · Количество: {category.quantity}</p>
              <p className="mt-2 text-sm font-semibold text-[var(--accent-primary)]">{rublesRounded(category.total)}</p>
            </button>
          ))}
          {categories.length === 0 && <p className="py-6 text-sm text-[var(--text-secondary)]">Нет данных для сводки.</p>}
        </div>
      ) : (
        <div className="dashboard-table-wrap overflow-x-auto">
          {selectedCategory && <div className="category-filter-chip m-4 flex flex-wrap items-center gap-3 rounded-xl px-4 py-3 text-sm">
            <Icon name="filter" />
            <span className="text-[var(--text-secondary)]">Фильтр по категории:</span>
            <span className="filter-category-badge inline-flex items-center rounded-full px-3 py-1 font-semibold">{selectedCategory}</span>
            <button type="button" onClick={() => setSelectedCategory('')} aria-label="Сбросить фильтр категории" className="category-filter-reset ml-auto inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition hover:brightness-95">Сбросить фильтр <span aria-hidden="true">×</span></button>
          </div>}
          {visibleAssets.length === 0 ? <p className="py-8 text-center text-sm text-[var(--text-secondary)]">Нет данных для этого объекта.</p> : (
            <table className="dashboard-table table-fixed w-full text-sm">
              <colgroup><col style={{ width: '19%' }} /><col style={{ width: '20%' }} /><col style={{ width: '17%' }} /><col style={{ width: '8%' }} /><col style={{ width: '11%' }} /><col style={{ width: '17%' }} /><col style={{ width: '8%' }} /></colgroup>
              <thead><tr><th>Категория</th><th>Модель</th><th>Серийный номер</th><th className="quantity-column">Кол-во</th><th>Цена</th><th>Комментарий</th><th className="photo-column">Фото</th></tr></thead>
              <tbody>
                {visibleAssets.map(row => (
                  <tr key={row.id || row._tempKey}>
                    <td data-label="Категория"><div className="mobile-asset-heading"><span className="category-badge" title={row.category || 'Без категории'} style={{ '--category-hue': categoryHue(row.category || 'Без категории') }}><span>{row.category || 'Без категории'}</span></span><strong className="mobile-model-name">{row.model || '—'}</strong></div></td>
                    <td data-label="Модель" className="desktop-model-cell">{row.model || '—'}</td>
                    <td data-label="Серийный номер" className="serial-cell">{row.serial || row.serial_number || '—'}</td>
                    <td data-label="Кол-во" className="quantity-column">{row.quantity ?? 1}</td>
                    <td data-label="Цена" className="price-cell whitespace-nowrap">{rublesRounded(row.price)}</td>
                    <td data-label="Комментарий" className={`comment-cell ${row.comment ? '' : 'comment-cell-empty'}`}>{row.comment ? <span>{row.comment}</span> : <span className="comment-empty">—</span>}</td>
                    <td data-label="Фото" className="photo-column">{row.photo_url ? <button type="button" onClick={() => setSelectedPhoto(row.photo_url)} aria-label={`Показать фото: ${row.model || row.category || 'техника'}`} className="catalog-photo-button"><img src={row.photo_url} alt={row.model || row.category || 'Фото техники'} className="inline-block shrink-0 rounded-md object-cover" style={{ display: 'inline-block', width: 38, height: 38, flexShrink: 0 }} /></button> : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      <div className="dashboard-total mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-color)] pt-4">
        <span className="text-sm text-[var(--text-secondary)]">Общая сумма затрат</span>
        <strong className="text-base font-semibold text-[var(--accent-primary)]">{rublesRounded(totalCost)}</strong>
      </div>
    </section>
    {selectedPhoto && <div className="photo-lightbox fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-5" role="dialog" aria-modal="true" aria-label="Просмотр фотографии" onMouseDown={event => { if (event.target === event.currentTarget) setSelectedPhoto('') }}><button type="button" onClick={() => setSelectedPhoto('')} aria-label="Закрыть просмотр фото" className="absolute right-5 top-5 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"><svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="m6 6 12 12M18 6 6 18" /></svg></button><img src={selectedPhoto} alt="Фото техники" className="max-h-[88vh] max-w-[92vw] rounded-xl object-contain shadow-2xl" /></div>}
    </>
  )
}
