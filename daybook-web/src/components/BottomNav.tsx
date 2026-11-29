import type { ReactElement } from 'react'
import { haptic } from '../lib/haptics'
import { useT } from '../i18n'

export type Tab = 'home' | 'month' | 'search' | 'settings'

interface NavProps {
  tab: Tab
  onTab: (t: Tab) => void
  onAdd: () => void
}

const icons: Record<Tab, ReactElement> = {
  home: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5 9.5V21h14V9.5" />
      <path d="M9.5 21v-6h5v6" />
    </svg>
  ),
  month: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3.5" y="5" width="17" height="16" rx="3" />
      <path d="M8 3v4M16 3v4M3.5 10h17" />
      <path d="M8 14.5h2M14 14.5h2M8 18h2" />
    </svg>
  ),
  search: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4.5 4.5" />
    </svg>
  ),
  settings: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3" />
      <path d="M19 12a7 7 0 0 0-.1-1.2l2-1.5-2-3.4-2.4.9a7 7 0 0 0-2-1.2L14 3h-4l-.5 2.6a7 7 0 0 0-2 1.2l-2.4-.9-2 3.4 2 1.5A7 7 0 0 0 5 12c0 .4 0 .8.1 1.2l-2 1.5 2 3.4 2.4-.9a7 7 0 0 0 2 1.2L10 21h4l.5-2.6a7 7 0 0 0 2-1.2l2.4.9 2-3.4-2-1.5c.06-.4.1-.8.1-1.2Z" />
    </svg>
  ),
}

export function BottomNav({ tab, onTab, onAdd }: NavProps) {
  const t = useT()
  const pick = (t2: Tab) => {
    if (t2 !== tab) {
      haptic(6)
      onTab(t2)
    }
  }
  return (
    <nav className="bottom-nav">
      <div className="inner">
        <button className={`nav-item ${tab === 'home' ? 'active' : ''}`} onClick={() => pick('home')} aria-label={t('nav.home')}>
          {icons.home}
          <span>{t('nav.home')}</span>
        </button>
        <button className={`nav-item ${tab === 'month' ? 'active' : ''}`} onClick={() => pick('month')} aria-label={t('nav.month')}>
          {icons.month}
          <span>{t('nav.month')}</span>
        </button>
        <button className="fab" onClick={onAdd} aria-label={t('entry.title.new')}>
          +
        </button>
        <button className={`nav-item ${tab === 'search' ? 'active' : ''}`} onClick={() => pick('search')} aria-label={t('nav.search')}>
          {icons.search}
          <span>{t('nav.search')}</span>
        </button>
        <button className={`nav-item ${tab === 'settings' ? 'active' : ''}`} onClick={() => pick('settings')} aria-label={t('nav.settings')}>
          {icons.settings}
          <span>{t('nav.settings')}</span>
        </button>
      </div>
    </nav>
  )
}
