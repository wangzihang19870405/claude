import type { DB, Entry } from '../types'
import { activeEntries, categoryById, accountById } from '../store/db'

function csvCell(v: string): string {
  if (/[",\n\r]/.test(v)) return `"${v.replace(/"/g, '""')}"`
  return v
}

export function buildCsv(db: DB): string {
  const cats = db.categories
  const accs = db.accounts
  const rows = activeEntries(db.entries)
    .slice()
    .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt))
    .map((e: Entry) => {
      const cat = categoryById(cats, e.categoryId)
      const acc = accountById(accs, e.accountId)
      return [
        e.occurredAt.slice(0, 10),
        e.occurredAt.slice(11, 16),
        (e.amount / 100).toFixed(2),
        cat.name,
        acc?.name ?? '',
        e.note ?? '',
        e.source,
      ].map(csvCell).join(',')
    })
  const header = ['date', 'time', 'amount', 'category', 'account', 'note', 'source'].join(',')
  // UTF-8 BOM so Excel opens Chinese text correctly
  return '\uFEFF' + header + '\r\n' + rows.join('\r\n') + '\r\n'
}

export function downloadFile(content: string | Blob, filename: string) {
  const blob = typeof content === 'string' ? new Blob([content], { type: 'text/csv;charset=utf-8' }) : content
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}

export function stamp(): string {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`
}
