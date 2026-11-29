import type { Category, Entry } from '../types'
import { activeEntries } from '../store/db'

const spendEntries = (entries: Entry[]) => activeEntries(entries).filter((e) => !e.transfer)

/** hour -> category ids that get a recency boost (PRD FR-2.3: morning -> breakfast) */
const TIME_BONUS: Record<number, string[]> = {
  5: ['cat_food', 'cat_transit'],
  6: ['cat_food', 'cat_transit'],
  7: ['cat_food', 'cat_transit'],
  8: ['cat_food', 'cat_drink'],
  9: ['cat_food', 'cat_drink'],
  10: ['cat_drink', 'cat_grocery'],
  11: ['cat_food', 'cat_takeout'],
  12: ['cat_food', 'cat_takeout'],
  13: ['cat_food', 'cat_takeout'],
  14: ['cat_drink', 'cat_daily'],
  15: ['cat_drink', 'cat_daily'],
  16: ['cat_drink', 'cat_shopping'],
  17: ['cat_food', 'cat_takeout'],
  18: ['cat_food', 'cat_takeout'],
  19: ['cat_food', 'cat_takeout'],
  20: ['cat_food', 'cat_shopping'],
  21: ['cat_fun', 'cat_drink'],
  22: ['cat_fun', 'cat_drink'],
  23: ['cat_fun', 'cat_drink'],
}

/**
 * Score = 7-day frequency * 2 + all-time frequency + time-of-day bonus + last-used boost.
 * PRD acceptance: >= 60% recommendation hit-rate — frequency carries most of the weight.
 */
export function suggestCategories(entries: Entry[], categories: Category[], hour: number, count = 4): Category[] {
  const now = Date.now()
  const weekAgo = now - 7 * 86400000
  const freq = new Map<string, { total: number; recent: number; lastUsed: number }>()
  for (const e of spendEntries(entries)) {
    const used = new Date(e.occurredAt).getTime()
    const slot = freq.get(e.categoryId) ?? { total: 0, recent: 0, lastUsed: 0 }
    slot.total++
    if (used >= weekAgo) slot.recent++
    slot.lastUsed = Math.max(slot.lastUsed, used)
    freq.set(e.categoryId, slot)
  }
  const bonus = TIME_BONUS[hour] ?? []
  const scored = categories.map((c) => {
    const f = freq.get(c.id) ?? { total: 0, recent: 0, lastUsed: 0 }
    let score = f.total + f.recent * 2
    if (bonus.includes(c.id)) score += 2.5
    if (f.lastUsed) score += Math.max(0, 1.5 - (now - f.lastUsed) / (7 * 86400000))
    return { c, score }
  })
  return scored
    .sort((a, b) => b.score - a.score || a.c.sort - b.c.sort)
    .slice(0, count)
    .map((s) => s.c)
}

/** frequent note snippets for quick reuse in the entry sheet */
export function recentNotes(entries: Entry[], count = 6): string[] {
  const seen = new Map<string, number>()
  for (const e of spendEntries(entries).slice(-200)) {
    if (e.note) seen.set(e.note, (seen.get(e.note) ?? 0) + 1)
  }
  return [...seen.entries()].sort((a, b) => b[1] - a[1]).slice(0, count).map(([n]) => n)
}
