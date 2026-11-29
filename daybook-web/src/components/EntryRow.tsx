import type { Entry } from '../types'
import { categoryById, accountById, useDb } from '../store/db'
import { formatAmount } from '../lib/money'
import { entryTimeLabel } from '../lib/dates'

export function EntryRow({ entry, onClick }: { entry: Entry; onClick?: () => void }) {
  const db = useDb()
  const cat = categoryById(db.categories, entry.categoryId)
  const acc = accountById(db.accounts, entry.accountId)
  const to = entry.transfer ? accountById(db.accounts, entry.transfer.toAccountId) : undefined
  const name = entry.note?.trim() || (entry.transfer ? '转账' : cat.name)
  const sub = entry.transfer
    ? `${acc?.name ?? ''} → ${to?.name ?? ''} · ${entryTimeLabel(entry.occurredAt)}`
    : `${cat.name}${acc ? ` · ${acc.name}` : ''}${entryTimeLabel(entry.occurredAt) ? ` · ${entryTimeLabel(entry.occurredAt)}` : ''}`
  return (
    <button className="row-entry" onClick={onClick} style={{ width: '100%', textAlign: 'left' }}>
      <span className="icon" style={{ background: entry.transfer ? 'var(--surface-2)' : `${cat.color}1f` }} aria-hidden>
        {entry.transfer ? '⇄' : cat.icon}
      </span>
      <span className="mid">
        <span className="name" style={{ display: 'block' }}>
          {name}
        </span>
        <span className="sub">
          <span>{sub}</span>
        </span>
      </span>
      <span className="amt" style={entry.transfer ? { color: 'var(--text-2)' } : undefined}>
        {entry.transfer ? '' : '-'}
        {formatAmount(entry.amount, entry.currency || db.settings.currency, db.settings.lang)}
      </span>
    </button>
  )
}
