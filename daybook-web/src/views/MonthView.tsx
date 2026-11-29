import { useMemo, useState } from 'react'
import type { Category } from '../types'
import { useDb, expenseEntries, categoryById } from '../store/db'
import { useT } from '../i18n'
import { formatAmount } from '../lib/money'
import { entryMonthKey, daysInMonth, monthLabel, dayLabel, entryDayKey } from '../lib/dates'
import { renderReportCard, shareOrDownload } from '../lib/report'
import { showToast } from '../components/toast'
import { Donut } from '../components/Donut'
import { Sheet } from '../components/Sheet'

export function MonthView() {
  const db = useDb()
  const t = useT()
  const lang = db.settings.lang
  const now = new Date()
  const [cursor, setCursor] = useState({ y: now.getFullYear(), m: now.getMonth() })
  const [drillCat, setDrillCat] = useState<Category | null>(null)

  const key = `${cursor.y}-${String(cursor.m + 1).padStart(2, '0')}`
  const prevKey = `${cursor.m === 0 ? cursor.y - 1 : cursor.y}-${String(cursor.m === 0 ? 12 : cursor.m).padStart(2, '0')}`

  const active = useMemo(() => expenseEntries(db.entries), [db.entries])

  const monthEntries = useMemo(() => active.filter((e) => entryMonthKey(e.occurredAt) === key), [active, key])
  const prevTotal = useMemo(() => active.filter((e) => entryMonthKey(e.occurredAt) === prevKey).reduce((s, e) => s + e.amount, 0), [active, prevKey])
  const total = monthEntries.reduce((s, e) => s + e.amount, 0)

  const byCat = useMemo(() => {
    const map = new Map<string, number>()
    for (const e of monthEntries) map.set(e.categoryId, (map.get(e.categoryId) ?? 0) + e.amount)
    return [...map.entries()]
      .map(([id, cents]) => ({ cat: categoryById(db.categories, id), cents }))
      .sort((a, b) => b.cents - a.cents)
  }, [monthEntries, db.categories])

  const topSegments = byCat.slice(0, 6)
  const restCents = byCat.slice(6).reduce((s, x) => s + x.cents, 0)
  const segments = [
    ...topSegments.map((x) => ({ label: x.cat.name, value: x.cents, color: x.cat.color })),
    ...(restCents > 0 ? [{ label: t('common.more'), value: restCents, color: 'var(--text-3)' }] : []),
  ]

  const topDays = useMemo(() => {
    const map = new Map<string, number>()
    for (const e of monthEntries) {
      const k = entryDayKey(e.occurredAt)
      map.set(k, (map.get(k) ?? 0) + e.amount)
    }
    return [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5)
  }, [monthEntries])

  const daysWithEntries = new Set(monthEntries.map((e) => entryDayKey(e.occurredAt))).size
  const dim = daysInMonth(cursor.y, cursor.m)
  const avg = daysWithEntries > 0 ? Math.round(total / daysWithEntries) : 0
  const maxDay = topDays[0]?.[1] ?? 1
  const isCurrent = cursor.y === now.getFullYear() && cursor.m === now.getMonth()

  // PRD FR-6.3: daily calendar heatmap
  const heat = useMemo(() => {
    const byDay = new Map<string, number>()
    for (const e of monthEntries) {
      const k = entryDayKey(e.occurredAt)
      byDay.set(k, (byDay.get(k) ?? 0) + e.amount)
    }
    const max = Math.max(1, ...byDay.values())
    const firstWeekday = new Date(cursor.y, cursor.m, 1).getDay() // 0=Sun
    const lead = (firstWeekday + 6) % 7 // Monday-first grid
    const cells: { day: number; cents: number; future: boolean }[] = []
    for (let i = 0; i < lead; i++) cells.push({ day: 0, cents: 0, future: false })
    const todayNum = isCurrent ? now.getDate() : 0
    for (let d = 1; d <= dim; d++) {
      const k = `${key}-${String(d).padStart(2, '0')}`
      cells.push({ day: d, cents: byDay.get(k) ?? 0, future: d > todayNum })
    }
    return { cells, max }
  }, [monthEntries, cursor, key, dim, isCurrent, now])

  const catBudget = (id: string) => db.settings.categoryBudgets?.[id]

  // PRD FR-6.4: drilldown data — 6-month trend + top notes ("merchants")
  const drill = useMemo(() => {
    if (!drillCat) return null
    const catEntries = monthEntries.filter((e) => e.categoryId === drillCat.id)
    const catTotal = catEntries.reduce((s, e) => s + e.amount, 0)
    const months: { key: string; label: string; cents: number }[] = []
    for (let i = 5; i >= 0; i--) {
      const d = new Date(cursor.y, cursor.m - i, 1)
      const mk = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
      months.push({
        key: mk,
        label: lang === 'zh-CN' ? `${d.getMonth() + 1}月` : `${d.getMonth() + 1}`,
        cents: active.filter((e) => e.categoryId === drillCat.id && entryMonthKey(e.occurredAt) === mk).reduce((s, e) => s + e.amount, 0),
      })
    }
    const noteMap = new Map<string, { count: number; cents: number }>()
    for (const e of catEntries) {
      const n = e.note?.trim()
      if (!n) continue
      const slot = noteMap.get(n) ?? { count: 0, cents: 0 }
      slot.count++
      slot.cents += e.amount
      noteMap.set(n, slot)
    }
    const topNotes = [...noteMap.entries()].sort((a, b) => b[1].cents - a[1].cents).slice(0, 5)
    const maxTrend = Math.max(1, ...months.map((m) => m.cents))
    return { catEntries, catTotal, months, topNotes, maxTrend }
  }, [drillCat, monthEntries, active, cursor, lang])

  const mom = prevTotal === 0 ? null : (total - prevTotal) / prevTotal
  const fmt = (c: number) => formatAmount(c, db.settings.currency, lang)

  function shift(delta: number) {
    setCursor((c) => {
      const m = c.m + delta
      if (m < 0) return { y: c.y - 1, m: 11 }
      if (m > 11) return { y: c.y + 1, m: 0 }
      return { y: c.y, m }
    })
  }

  async function makeReportCard() {
    const blob = await renderReportCard({
      monthLabel: monthLabel(cursor.y, cursor.m, lang),
      totalCents: total,
      currency: db.settings.currency,
      lang,
      daysWithEntries,
      entryCount: monthEntries.length,
      topCats: byCat.slice(0, 5).map((x) => ({ cat: x.cat, cents: x.cents, pct: total > 0 ? x.cents / total : 0 })),
    })
    const res = await shareOrDownload(blob, `daybook-report-${key}.png`, `${monthLabel(cursor.y, cursor.m, lang)} · ${fmt(total)}`)
    showToast({ message: res === 'shared' ? t('month.reportCardShared') : t('month.reportCardSaved') })
  }

  return (
    <div className="fade-in">
      <div className="month-nav">
        <button onClick={() => shift(-1)} aria-label={t('month.prev')}>
          ‹
        </button>
        <span className="lbl">{monthLabel(cursor.y, cursor.m, lang)}</span>
        <button onClick={() => shift(1)} disabled={isCurrent} aria-label={t('month.next')}>
          ›
        </button>
      </div>

      <div className="card month-hero" style={{ marginTop: 12 }}>
        <div className="muted" style={{ fontWeight: 600, fontSize: 12.5 }}>
          {t('month.total')}
        </div>
        <div className="amount">{fmt(total)}</div>
        <div className="sub">
          {mom === null ? (
            <span className="muted">{t('month.mom.first')}</span>
          ) : (
            <span className={`mom ${mom > 0 ? 'up' : mom < 0 ? 'down' : ''}`}>
              {mom > 0
                ? t('month.mom.up', { pct: `${Math.round(Math.abs(mom) * 100)}%` })
                : mom < 0
                  ? t('month.mom.down', { pct: `${Math.round(Math.abs(mom) * 100)}%` })
                  : t('month.mom.flat')}
            </span>
          )}
          <span>· {t('month.daysCount', { n: daysWithEntries })}</span>
          <span>· {t('month.avgPerDay', { amount: fmt(avg) })}</span>
        </div>
        {total > 0 && (
          <button className="report-card-btn" onClick={makeReportCard}>
            🖼️ {t('month.reportCard')}
          </button>
        )}
      </div>

      <div className="card">
        <div className="muted" style={{ fontWeight: 600, fontSize: 12.5, marginBottom: 10 }}>
          {t('month.heatmap')}
        </div>
        <div className="heatmap">
          {(lang === 'zh-CN' ? '一二三四五六日' : 'MoTuWeThFrSaSu').split('').map((w, i) => (
            <div key={`wd-${i}`} className="hm-wd">{w}</div>
          ))}
          {heat.cells.map((c, i) =>
            c.day === 0 ? (
              <div key={`blank-${i}`} className="hm-cell blank" />
            ) : (
              <div
                key={c.day}
                className={`hm-cell ${c.future ? 'future' : ''} ${c.cents > 0 ? 'has' : ''}`}
                style={c.cents > 0 ? { background: `color-mix(in srgb, var(--accent) ${8 + (c.cents / heat.max) * 40}%, transparent)` } : undefined}
                title={c.cents > 0 ? fmt(c.cents) : undefined}
              >
                <span className="d">{c.day}</span>
                {c.cents > 0 && <span className="amt">{fmt(c.cents).replace(/[^\d.]/g, '')}</span>}
              </div>
            )
          )}
        </div>
      </div>

      {total === 0 ? (
        <div className="card empty">
          <div className="big">🗓️</div>
          <div className="title">{t('month.empty')}</div>
        </div>
      ) : (
        <>
          <div className="card">
            <div className="muted" style={{ fontWeight: 600, fontSize: 12.5, marginBottom: 12 }}>
              {t('month.byCategory')}
            </div>
            <div className="donut-wrap">
              <Donut
                segments={segments}
                center={
                  <>
                    <span style={{ fontSize: 10.5, color: 'var(--text-3)' }}>{t('month.total')}</span>
                    <span style={{ fontSize: 15, fontWeight: 700 }}>{fmt(total)}</span>
                  </>
                }
              />
              <div className="legend">
                {byCat.slice(0, 5).map((x) => (
                  <button key={x.cat.id} className="li" onClick={() => setDrillCat(x.cat)} style={{ width: '100%', textAlign: 'left' }}>
                    <span className="dot" style={{ background: x.cat.color }} />
                    <span className="nm">{x.cat.name}</span>
                    <span className="pct">{total > 0 ? Math.round((x.cents / total) * 100) : 0}%</span>
                    <span className="amt">{fmt(x.cents)}</span>
                    <span className="chev">›</span>
                  </button>
                ))}
                {byCat.length > 5 && (
                  <div className="li">
                    <span className="dot" style={{ background: 'var(--text-3)' }} />
                    <span className="nm">{t('common.more')}</span>
                    <span className="pct">{total > 0 ? Math.round((restCents / total) * 100) : 0}%</span>
                    <span className="amt">{fmt(restCents)}</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="card">
            <div className="muted" style={{ fontWeight: 600, fontSize: 12.5, marginBottom: 12 }}>
              {t('month.topDays')} · {dim}d
            </div>
            <div className="top-days">
              {topDays.map(([d, cents]) => (
                <div key={d} className="td">
                  <span className="d">{dayLabel(d, t, lang)}</span>
                  <span className="bar">
                    <span className="fill" style={{ display: 'block', width: `${(cents / maxDay) * 100}%` }} />
                  </span>
                  <span className="amt">{fmt(cents)}</span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {drillCat && drill && (
        <Sheet title={drillCat.name} onClose={() => setDrillCat(null)}>
          <div className="drill-head">
            <span className="icon" style={{ background: `${drillCat.color}1f` }}>{drillCat.icon}</span>
            <div>
              <div className="amt-big">{fmt(drill.catTotal)}</div>
              <div className="muted" style={{ fontSize: 12.5 }}>
                {t('month.drill.count', { n: drill.catEntries.length })} ·{' '}
                {t('month.drill.avg', { amount: fmt(drill.catEntries.length ? Math.round(drill.catTotal / drill.catEntries.length) : 0) })}
              </div>
            </div>
          </div>

          {catBudget(drillCat.id) != null && (
            <div className="drill-budget">
              <div className="row1">
                <span className="nm">{t('month.drill.budget')}</span>
                <span className="figures">
                  <b>{fmt(drill.catTotal)}</b> / {fmt(catBudget(drillCat.id)!)}
                </span>
              </div>
              <div className="bar">
                <div
                  className={`fill ${drill.catTotal >= catBudget(drillCat.id)! ? 'over' : drill.catTotal >= catBudget(drillCat.id)! * 0.8 ? 'warn' : ''}`}
                  style={{ width: `${Math.min(100, (drill.catTotal / catBudget(drillCat.id)!) * 100)}%` }}
                />
              </div>
            </div>
          )}

          <div className="muted" style={{ fontWeight: 600, fontSize: 12.5, margin: '14px 0 8px' }}>
            {t('month.drill.trend')}
          </div>
          <div className="drill-trend">
            {drill.months.map((m) => (
              <div key={m.key} className="col">
                <span className="amt">{m.cents > 0 ? fmt(m.cents).replace(/[^\d.]/g, '') : ''}</span>
                <span className="bar">
                  <span className="fill" style={{ display: 'block', width: `${(m.cents / drill.maxTrend) * 100}%` }} />
                </span>
                <span className="lb">{m.label}</span>
              </div>
            ))}
          </div>

          {drill.topNotes.length > 0 && (
            <>
              <div className="muted" style={{ fontWeight: 600, fontSize: 12.5, margin: '14px 0 8px' }}>
                {t('month.drill.topNotes')}
              </div>
              <div className="drill-notes">
                {drill.topNotes.map(([note, s]) => (
                  <div key={note} className="li">
                    <span className="nm">{note}</span>
                    <span className="pct">×{s.count}</span>
                    <span className="amt">{fmt(s.cents)}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </Sheet>
      )}
    </div>
  )
}
