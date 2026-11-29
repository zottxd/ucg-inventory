import React from 'react'

export default function Footer(){
  return (
    <footer className="site-footer px-4 py-8">
      <div className="mx-auto grid max-w-[1120px] grid-cols-1 gap-8 md:grid-cols-4">
        <div>
          <h4 className="font-semibold">UCG</h4>
          <p className="text-sm text-[var(--text-secondary)]">Корпоративный инвентарь</p>
        </div>
        <div>
          <h4 className="font-semibold">Ссылки</h4>
          <ul className="mt-2 space-y-1 text-sm text-[var(--text-secondary)]">
            <li>Документы</li>
            <li>Поддержка</li>
          </ul>
        </div>
        <div>
          <h4 className="font-semibold">Контакты</h4>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">info@ucg.ru</p>
        </div>
        <div>
          <h4 className="font-semibold">Юридическая информация</h4>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">© UCG {new Date().getFullYear()}</p>
        </div>
      </div>
    </footer>
  )
}
