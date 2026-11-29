import { useMemo, useState } from 'react'
import type { Entry } from '../types'
import { useDb, activeEntries, categoryById, accountById } from '../store/db'
import { useT } from '../i18n'
import { EntryRow } from '../components/EntryRow'
import { formatAmount, parseAmountInput } from '../lib/money'

interface Filters {
  categoryId?: string
  accountId?: string
  from?: string
  to?: string
  min?: string
  max?: string
}

export function Search({ onEditEntry }: { onEditEntry: (e: Entry) => void }) {
  const db = useDb()
  const t = useT()
  const [q, setQ] = useState('')
  const [filterOpen, setFilterOpen] = useState(false)
  const [f, setF] = useState<Filters>({})
  const query = q.trim().toLowerCase()

  const minCents = f.min ? parseAmountInput(f.min) : null
  const maxCents = f.max ? parseAmountInput(f.max) : null
  const activeFilterCount =
    (f.categoryId ? 1 : 0) + (f.accountId ? 1 : 0) + (f.from ? 1 : 0) + (f.to ? 1 : 0) + (minCents ? 1 : 0) + (maxCents ? 1 : 0)

  const results = useMemo(() => {
    const active = activeEntries(db.entries)
    return active
      .filter((e) => {
        if (query) {
          const cat = categoryById(db.categories, e.categoryId)
          const acc = accountById(db.accounts, e.accountId)
          const hay = `${e.note ?? ''} ${cat.name} ${acc?.name ?? ''}`.toLowerCase()
          if (!hay.includes(query)) return false
        }
        if (f.categoryId && (e.categoryId !== f.categoryId || e.transfer)) return false
        if (f.accountId && e.accountId !== f.accountId && e.transfer?.toAccountId !== f.accountId) return false
        if (f.from && e.occurredAt.slice(0, 10) < f.from) return false
        if (f.to && e.occurredAt.slice(0, 10) > f.to) return false
        if (minCents && e.amount < minCents) return false
        if (maxCents && e.amount > maxCents) return false
        return true
      })
      .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
      .slice(0, 200)
  }, [query, f, minCents, maxCents, db.entries, db.categories, db.accounts])

  const total = results.filter((e) => !e.transfer).reduce((s, e) => s + e.amount, 0)
  const hasQueryOrFilter = query !== '' || activeFilterCount > 0

  function setFilter(patch: Partial<Filters>) {
    setF((prev) => ({ ...prev, ...patch }))
  }

  return (
    <div className="fade-in">
      <h1 className="page-title">{t('nav.search')}</h1>
      <div className="search-input">
        <input
          autoFocus
          value={q}
          placeholder={t('search.placeholder')}
          onChange={(e) => setQ(e.target.value)}
          aria-label={t('search.placeholder')}
        />
        <button
          className={`flt ${activeFilterCount ? 'on' : ''}`}
          onClick={() => setFilterOpen((v) => !v)}
          aria-label={t('search.filter')}
          aria-pressed={filterOpen}
        >
          ⧩{activeFilterCount ? ` ${activeFilterCount}` : ''}
        </button>
        {(q || activeFilterCount) && (
          <button
            className="clr"
            onClick={() => {
              setQ('')
              setF({})
            }}
            aria-label="clear"
          >
            ✕
          </button>
        )}
      </div>

      {filterOpen && (
        <div className="card filter-card">
          <div className="chip-row">
            <button className={`chip ${!f.categoryId ? 'selected' : ''}`} onClick={() => setFilter({ categoryId: undefined })}>
              {t('common.all')}
            </button>
            {db.categories
              .slice()
              .sort((a, b) => a.sort - b.sort)
              .map((c) => (
                <button
                  key={c.id}
                  className={`chip ${f.categoryId === c.id ? 'selected' : ''}`}
                  onClick={() => setFilter({ categoryId: f.categoryId === c.id ? undefined : c.id })}
                >
                  {c.icon} {c.name}
                </button>
              ))}
          </div>
          <div className="chip-row">
            <button className={`chip ${!f.accountId ? 'selected' : ''}`} onClick={() => setFilter({ accountId: undefined })}>
              {t('common.all')}
            </button>
            {db.accounts.map((a) => (
              <button
                key={a.id}
                className={`chip ${f.accountId === a.id ? 'selected' : ''}`}
                onClick={() => setFilter({ accountId: f.accountId === a.id ? undefined : a.id })}
              >
                {a.name}
              </button>
            ))}
          </div>
          <div className="filter-grid">
            <label>
              <span>{t('search.filter.from')}</span>
              <input type="date" value={f.from ?? ''} onChange={(e) => setFilter({ from: e.target.value || undefined })} />
            </label>
            <label>
              <span>{t('search.filter.to')}</span>
              <input type="date" value={f.to ?? ''} onChange={(e) => setFilter({ to: e.target.value || undefined })} />
            </label>
            <label>
              <span>{t('search.filter.min')}</span>
              <input
                type="number"
                inputMode="decimal"
                placeholder="0"
                value={f.min ?? ''}
                onChange={(e) => setFilter({ min: e.target.value || undefined })}
              />
            </label>
            <label>
              <span>{t('search.filter.max')}</span>
              <input
                type="number"
                inputMode="decimal"
                placeholder="∞"
                value={f.max ?? ''}
                onChange={(e) => setFilter({ max: e.target.value || undefined })}
              />
            </label>
          </div>
        </div>
      )}

      {hasQueryOrFilter && (
        <div className="result-meta">
          {results.length > 0
            ? `${t('search.results', { n: results.length })} · ${formatAmount(total, db.settings.currency, db.settings.lang)}`
            : t('search.empty')}
        </div>
      )}

      {!hasQueryOrFilter && <div className="empty" style={{ paddingTop: 40 }}>{t('search.hint')}</div>}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 6 }}>
        {results.map((e) => (
          <EntryRow key={e.id} entry={e} onClick={() => onEditEntry(e)} />
        ))}
      </div>
    </div>
  )
}
