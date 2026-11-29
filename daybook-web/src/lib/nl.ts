import type { Category, Entry } from '../types'
import { activeEntries, expenseEntries } from '../store/db'

/**
 * PRD FR-1.7 — natural language quick entry.
 * "咖啡 32" / "32 咖啡" / "咖啡32.5" -> note "咖啡", keypad amount "32.5".
 * The LAST number token is treated as the amount (works for "7-11 便利店 32").
 */
export function parseNlInput(raw: string): { amountInput: string; note: string } {
  const text = raw.trim()
  if (!text) return { amountInput: '', note: '' }
  const matches = [...text.matchAll(/(\d+(?:\.\d{1,2})?)/g)]
  if (!matches.length) return { amountInput: '', note: text }
  const last = matches[matches.length - 1]
  const amount = last[1]
  let note = (text.slice(0, last.index) + text.slice(last.index + amount.length))
    .replace(/\s+/g, ' ')
    .replace(/^[\s\-·,.、]+|[\s\-·,.、]+$/g, '')
    .trim()
  if (/^\d/.test(amount) && amount.length > 7) note = text // not an amount, all text
  return { amountInput: amount, note }
}

/** tokens used for keyword matching: CJK runs (whole + bigrams) and latin/digit words */
function tokenize(note: string): string[] {
  const out: string[] = []
  const latin = note.toLowerCase().match(/[a-z][a-z'-]{1,}/g) ?? []
  out.push(...latin)
  const cjkRuns = note.match(/[一-鿿]{2,}/g) ?? []
  for (const run of cjkRuns) {
    out.push(run)
    for (let i = 0; i + 2 <= run.length; i++) out.push(run.slice(i, i + 2))
  }
  return out
}

/**
 * PRD FR-2.4 — keyword rules learned from history: rank categories by how often
 * past entries with a matching note token used them. Recent history counts double.
 */
export function suggestByNoteKeyword(
  note: string,
  entries: Entry[],
  categories: Category[],
  count = 2
): Category[] {
  const query = note.trim()
  if (!query) return []
  const tokens = new Set(tokenize(query))
  if (!tokens.size) return []
  const now = Date.now()
  const ninetyDays = 90 * 86400000
  const tally = new Map<string, number>()
  for (const e of activeEntries(entries)) {
    if (!e.note) continue
    const noteTokens = tokenize(e.note)
    let hits = 0
    for (const tok of noteTokens) if (tokens.has(tok)) hits++
    if (!hits) continue
    const weight = now - new Date(e.occurredAt).getTime() < ninetyDays ? 2 : 1
    tally.set(e.categoryId, (tally.get(e.categoryId) ?? 0) + hits * weight)
  }
  return [...tally.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, count)
    .map(([id]) => categories.find((c) => c.id === id))
    .filter((c): c is Category => !!c)
}

/** PRD FR-7.3 — current streak of consecutive days with >= 1 expense (today or yesterday anchored). */
export function currentStreak(entries: Entry[]): number {
  const days = new Set(expenseEntries(entries).map((e) => e.occurredAt.slice(0, 10)))
  if (!days.size) return 0
  const fmt = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  let anchor = new Date()
  if (!days.has(fmt(anchor))) {
    anchor = new Date(Date.now() - 86400000)
    if (!days.has(fmt(anchor))) return 0
  }
  let streak = 0
  while (days.has(fmt(anchor))) {
    streak++
    anchor = new Date(anchor.getTime() - 86400000)
  }
  return streak
}
