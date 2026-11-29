import { useEffect, useMemo, useState } from 'react'
import type { Entry } from '../types'
import { useDb, activeEntries, expenseEntries, updateSettings } from '../store/db'
import { useT, tr } from '../i18n'
import { formatAmount } from '../lib/money'
import { currentStreak } from '../lib/nl'
import { dayKey, dayLabel, entryDayKey, entryMonthKey, monthKey, last7DayKeys, daysLeftInMonth } from '../lib/dates'
import { WeekBars } from '../components/WeekBars'
import { EntryRow } from '../components/EntryRow'
import { AnimatedNumber } from '../components/AnimatedNumber'
import { Modal } from '../components/Modal'
import { showToast } from '../components/toast'

const PAGE = 14
const MILESTONES = [7, 21, 100]

export function Home({ onEditEntry }: { onEditEntry: (e: Entry) => void }) {
  const db = useDb()
  const t = useT()
  const [limit, setLimit] = useState(PAGE)
  const [budgetOpen, setBudgetOpen] = useState(false)
  const [budgetInput, setBudgetInput] = useState('')
  const [bannerDismissed, setBannerDismissed] = useState(false)

  const lang = db.settings.lang
  const active = useMemo(() => activeEntries(db.entries), [db.entries])
  const expenses = useMemo(() => expenseEntries(db.entries), [db.entries])

  const today = dayKey(new Date())
  const thisMonth = monthKey(new Date())

  // PRD FR-7.3: streak + one-time milestone celebration
  const streak = useMemo(() => currentStreak(db.entries), [db.entries])
  useEffect(() => {
    if (!MILESTONES.includes(streak)) return
    const celebrated = db.settings.streakCelebrated ?? []
    if (celebrated.includes(streak)) return
    updateSettings({ streakCelebrated: [...celebrated, streak] })
    showToast({ message: t('streak.milestone', { n: streak }), duration: 6000 })
  }, [streak, db.settings.streakCelebrated, t])

  const todayTotal = useMemo(() => expenses.filter((e) => entryDayKey(e.occurredAt) === today).reduce((s, e) => s + e.amount, 0), [expenses, today])

  const weekTotals = useMemo(() => {
    const keys = last7DayKeys()
    const map = new Map(keys.map((k) => [k, 0]))
    for (const e of expenses) {
      const k = entryDayKey(e.occurredAt)
      if (map.has(k)) map.set(k, (map.get(k) ?? 0) + e.amount)
    }
    return keys.map((k) => ({ key: k, cents: map.get(k) ?? 0 }))
  }, [expenses])

  const monthTotal = useMemo(
    () => expenses.filter((e) => entryMonthKey(e.occurredAt) === thisMonth).reduce((s, e) => s + e.amount, 0),
    [expenses, thisMonth]
  )

  const budget = db.settings.budgetCents
  const spentPct = budget ? Math.min(1, monthTotal / budget) : 0
  const now = new Date()
  const dayOfMonth = now.getDate()
  const daysIn = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()
  const monthPct = dayOfMonth / daysIn
  const daysLeft = daysLeftInMonth()
  const over80 = budget != null && monthTotal >= budget * 0.8

  const grouped = useMemo(() => {
    const byDay = new Map<string, Entry[]>()
    for (const e of active) {
      const k = entryDayKey(e.occurredAt)
      const arr = byDay.get(k) ?? []
      arr.push(e)
      byDay.set(k, arr)
    }
    return [...byDay.entries()]
      .sort((a, b) => b[0].localeCompare(a[0]))
      .slice(0, limit)
      .map(([k, list]) => ({
        key: k,
        entries: list.sort((a, b) => b.occurredAt.localeCompare(a.occurredAt)),
        total: list.filter((e) => !e.transfer).reduce((s, e) => s + e.amount, 0),
      }))
  }, [active, limit])

  const totalDays = useMemo(() => new Set(expenses.map((e) => entryDayKey(e.occurredAt))).size, [expenses])
  const monthEntryCount = useMemo(() => expenses.filter((e) => entryMonthKey(e.occurredAt) === thisMonth).length, [expenses, thisMonth])

  const fmt = (c: number) => formatAmount(c, db.settings.currency, lang)

  const dateLine = dayLabel(today, t, lang)

  return (
    <div className="fade-in">
      <div className="home-date">
        <h1 className="page-title">{dateLine}</h1>
        <span className="d">
          {tr(lang, 'date.month', { m: now.getMonth() + 1 })} · {t('home.monthCount', { n: monthEntryCount })}
          {streak > 0 && (
            <span className="streak-pill" title={t('streak.hint')}>
              🔥 {streak}
            </span>
          )}
        </span>
      </div>

      <div className="today-total">
        <div className="label">{t('home.todayTotal')}</div>
        <div className="amount">
          <AnimatedNumber value={todayTotal} format={(v) => fmt(Math.round(v))} />
        </div>
      </div>

      {budget != null ? (
        <div className="card budget">
          <div className="row1">
            <span className="name">{t('home.budget')}</span>
            <span className="figures">
              <b>{fmt(monthTotal)}</b> / {fmt(budget)}
            </span>
          </div>
          <div className="bar">
            <div
              className={`fill ${monthTotal >= budget ? 'over' : monthTotal >= budget * 0.8 ? 'warn' : ''}`}
              style={{ width: `${spentPct * 100}%` }}
            />
            <span className="pace" style={{ left: `${monthPct * 100}%` }} title="pace" />
          </div>
          <div className="figures">
            {monthTotal > budget
              ? t('home.budget.overspend', { over: fmt(monthTotal - budget) })
              : t('home.budget.remaining', { remaining: fmt(budget - monthTotal), days: daysLeft })}
          </div>
        </div>
      ) : (
        <button className="card budget unset" onClick={() => setBudgetOpen(true)}>
          <span>
            <span className="name">{t('home.budget')}</span>
            <div className="hint">{t('home.budget.unset')}</div>
          </span>
          <span className="chev" style={{ fontSize: 22, color: 'var(--text-3)' }}>
            ›
          </span>
        </button>
      )}

      {over80 && !bannerDismissed && (
        <div className={`banner ${monthTotal >= budget! ? 'danger' : 'warn'}`}>
          <span>{monthTotal >= budget! ? t('home.budget.alert100') : t('home.budget.alert80')}</span>
          <button className="x" onClick={() => setBannerDismissed(true)} aria-label="dismiss">
            ✕
          </button>
        </div>
      )}

      <div className="card">
        <div className="muted" style={{ marginBottom: 8, fontWeight: 600, fontSize: 12.5 }}>
          {t('home.weekTrend')}
        </div>
        <WeekBars totals={weekTotals} />
      </div>

      {todayTotal === 0 && (
        <div className="card empty">
          <div className="big">📝</div>
          <div className="title">{t('home.noRecordToday')}</div>
          <div>{t('home.noRecordTodaySub')}</div>
        </div>
      )}

      {grouped.map((g) => (
        <div key={g.key} className="day-group">
          <div className="head">
            <span className="d">{dayLabel(g.key, t, lang)}</span>
            <span className="t">{fmt(g.total)}</span>
          </div>
          {g.entries.map((e) => (
            <EntryRow key={e.id} entry={e} onClick={() => onEditEntry(e)} />
          ))}
        </div>
      ))}

      {active.length > limit && (
        <button className="load-more" onClick={() => setLimit((l) => l + PAGE)}>
          {t('home.loadMore')}
        </button>
      )}

      {budgetOpen && (
        <Modal
          title={t('settings.budgetMonthly')}
          actions={
            <>
              <button className="btn btn-ghost" onClick={() => setBudgetOpen(false)}>
                {t('common.cancel')}
              </button>
              <button
                className="btn btn-primary"
                onClick={() => {
                  const v = parseFloat(budgetInput)
                  updateSettings({ budgetCents: Number.isFinite(v) && v > 0 ? Math.round(v * 100) : null })
                  setBudgetOpen(false)
                }}
              >
                {t('common.save')}
              </button>
            </>
          }
        >
          <div className="field">
            <input
              type="number"
              inputMode="decimal"
              autoFocus
              placeholder={t('settings.budgetPlaceholder')}
              value={budgetInput}
              onChange={(e) => setBudgetInput(e.target.value)}
            />
            <div className="hint">{tr(lang, 'onboarding.budget.hint')}</div>
          </div>
        </Modal>
      )}
    </div>
  )
}
