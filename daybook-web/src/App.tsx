import { useEffect, useRef, useState } from 'react'
import type { Entry } from './types'
import { useDb, updateSettings, expenseEntries, storageError, postDueRecurrings } from './store/db'
import { useT } from './i18n'
import { BottomNav, type Tab } from './components/BottomNav'
import { ToastHost, showToast } from './components/toast'
import { LockScreen } from './components/LockScreen'
import { hashPin } from './lib/crypto'
import { dayKey, entryDayKey } from './lib/dates'
import { formatAmount } from './lib/money'
import { Home } from './views/Home'
import { MonthView } from './views/MonthView'
import { Search } from './views/Search'
import { Settings } from './views/Settings'
import { Onboarding } from './views/Onboarding'
import { EntrySheet } from './views/EntrySheet'
import { ImportSheet } from './views/ImportSheet'

const REMINDER_LAST = 'daybook.reminder.last.v1'
const WEEKLY_LAST = 'daybook.weekly.last.v1'

export default function App() {
  const db = useDb()
  const t = useT()
  const [tab, setTab] = useState<Tab>('home')
  const [entryOpen, setEntryOpen] = useState(false)
  const [editOf, setEditOf] = useState<Entry | null>(null)
  const [unlocked, setUnlocked] = useState(false)
  const [importOpen, setImportOpen] = useState(false)

  // PRD FR-5.2: auto-post due recurrings once per session, after gates are passed
  const postedRef = useRef(false)
  useEffect(() => {
    if (postedRef.current) return
    if (db.settings.pinHash && !unlocked) return
    if (!db.settings.onboarded) return
    postedRef.current = true
    const posted = postDueRecurrings()
    if (posted.length) {
      showToast({ message: t('sub.posted', { n: posted.length }), duration: 6000 })
    }
  }, [unlocked, db.settings.pinHash, db.settings.onboarded, t])

  // theme: auto follows the OS
  useEffect(() => {
    const root = document.documentElement
    const apply = () => {
      const dark = db.settings.theme === 'dark' || (db.settings.theme === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches)
      root.dataset.theme = dark ? 'dark' : 'light'
    }
    apply()
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [db.settings.theme])

  // service worker (offline / installable PWA)
  useEffect(() => {
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('/sw.js').catch(() => {})
    }
  }, [])

  // daily reminder: fires while a tab is open (web constraint, noted in settings)
  useEffect(() => {
    if (!db.settings.reminderEnabled) return
    const id = setInterval(() => {
      const now = new Date()
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
      const today = dayKey(now)
      if (hhmm !== db.settings.reminderTime) return
      if (localStorage.getItem(REMINDER_LAST) === today) return
      localStorage.setItem(REMINDER_LAST, today)
      const smartSkip =
        db.settings.reminderSmart &&
        expenseEntries(db.entries).some((e) => entryDayKey(e.occurredAt) === today)
      if (smartSkip) return
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        try {
          const n = new Notification(t('app.name'), { body: t('onboarding.done.title'), tag: 'daybook-reminder' })
          n.onclick = () => {
            window.focus()
            openNewEntry()
          }
        } catch {
          /* notification best-effort */
        }
      }
    }, 20000)
    return () => clearInterval(id)
  }, [db.settings.reminderEnabled, db.settings.reminderTime, db.settings.reminderSmart, db.entries, t])

  // weekly summary (PRD FR-7.4): fires once per ISO week while a tab is open
  useEffect(() => {
    if (!db.settings.weeklySummaryEnabled) return
    const id = setInterval(() => {
      const now = new Date()
      const wantDay = db.settings.weeklySummaryDay ?? 0
      const wantTime = db.settings.weeklySummaryTime ?? '20:00'
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
      if (now.getDay() !== wantDay || hhmm !== wantTime) return
      const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7))
      const weekKey = dayKey(monday)
      if (localStorage.getItem(WEEKLY_LAST) === weekKey) return
      localStorage.setItem(WEEKLY_LAST, weekKey)
      notifyWeeklySummary(monday)
    }, 20000)
    return () => clearInterval(id)
  }, [db.settings.weeklySummaryEnabled, db.settings.weeklySummaryDay, db.settings.weeklySummaryTime, db.entries, t])

  function notifyWeeklySummary(monday: Date) {
    const lastMonday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() - 7)
    const inRange = (iso: string, from: Date, to: Date) => {
      const k = entryDayKey(iso)
      return k >= dayKey(from) && k < dayKey(to)
    }
    const expenses = expenseEntries(db.entries)
    const sum = (from: Date, to: Date) => expenses.filter((e) => inRange(e.occurredAt, from, to)).reduce((s, e) => s + e.amount, 0)
    const thisWeek = sum(monday, new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 7))
    const lastWeek = sum(lastMonday, monday)
    const byCat = new Map<string, number>()
    for (const e of expenses) if (inRange(e.occurredAt, monday, new Date())) byCat.set(e.categoryId, (byCat.get(e.categoryId) ?? 0) + e.amount)
    const topCat = [...byCat.entries()].sort((a, b) => b[1] - a[1])[0]
    const topCatName = topCat ? db.categories.find((c) => c.id === topCat[0])?.name : undefined
    const body = t('weekly.body', {
      total: formatAmount(thisWeek, db.settings.currency, db.settings.lang),
      delta: `${thisWeek >= lastWeek ? '+' : ''}${formatAmount(thisWeek - lastWeek, db.settings.currency, db.settings.lang)}`,
      top: topCatName ?? '—',
    })
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      try {
        new Notification(t('weekly.title'), { body, tag: 'daybook-weekly' })
      } catch {
        /* notification best-effort */
      }
    }
    showToast({ message: `${t('weekly.title')} · ${body}`, duration: 8000 })
  }

  function openNewEntry() {
    setEditOf(null)
    setEntryOpen(true)
  }

  function openEdit(e: Entry) {
    setEditOf(e)
    setEntryOpen(true)
  }

  // gate 1: app lock
  if (db.settings.pinHash && !unlocked) {
    return (
      <>
        <LockScreen
          verify={async (pin) => await hashPin(pin, db.settings.pinSalt ?? '') === db.settings.pinHash}
          onSuccess={() => setUnlocked(true)}
        />
        <ToastHost />
      </>
    )
  }

  // gate 2: onboarding (< 90s, skippable — PRD flow B)
  if (!db.settings.onboarded) {
    return (
      <>
        <Onboarding
          onFinish={(openEntry) => {
            updateSettings({ onboarded: true })
            if (openEntry) openNewEntry()
          }}
        />
        <ToastHost />
      </>
    )
  }

  return (
    <>
      {storageError && <div className="storage-banner">{t('unsaved.banner')}</div>}
      <div className="app">
        {tab === 'home' && <Home onEditEntry={openEdit} />}
        {tab === 'month' && <MonthView />}
        {tab === 'search' && <Search onEditEntry={openEdit} />}
        {tab === 'settings' && <Settings onOpenImport={() => setImportOpen(true)} />}
      </div>
      <BottomNav tab={tab} onTab={setTab} onAdd={openNewEntry} />
      {entryOpen && <EntrySheet editOf={editOf} onClose={() => setEntryOpen(false)} />}
      {importOpen && <ImportSheet onClose={() => setImportOpen(false)} />}
      <ToastHost />
    </>
  )
}
