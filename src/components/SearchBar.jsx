import React from 'react'

export default function SearchBar({ value, onChange }){
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:p-6">
      <input
        value={value}
        onChange={e=>onChange(e.target.value)}
        placeholder="Поиск актива (например, DVINTSEV)..."
        className="w-full rounded-lg border border-gray-200 bg-white px-4 py-3 text-gray-900 shadow-sm placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-ucg-accent"
      />
    </div>
  )
}
