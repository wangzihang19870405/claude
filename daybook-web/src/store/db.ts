import { useSyncExternalStore } from 'react'
import type { DB, Entry, Category, Account, Recurring, Settings, RecurPeriod } from '../types'
import { DEFAULT_CATEGORIES, DEFAULT_ACCOUNTS, DEFAULT_SETTINGS } from './seeds'

const KEY = 'daybook.db.v1'

export let storageError = false

function seed(): DB {
  return {
    version: 1,
    entries: [],
    categories: structuredClone(DEFAULT_CATEGORIES),
    accounts: structuredClone(DEFAULT_ACCOUNTS),
    recurrings: [],
    settings: structuredClone(DEFAULT_SETTINGS),
  }
}

function load(): DB {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return seed()
    const parsed = JSON.parse(raw) as DB
    return normalize(parsed)
  } catch {
    return seed()
  }
}

function normalize(db: Partial<DB>): DB {
  return {
    version: 1,
    entries: Array.isArray(db.entries) ? db.entries : [],
    categories: db.categories?.length ? db.categories : structuredClone(DEFAULT_CATEGORIES),
    accounts: db.accounts?.length ? db.accounts : structuredClone(DEFAULT_ACCOUNTS),
    recurrings: Array.isArray(db.recurrings) ? db.recurrings : [],
    settings: { ...structuredClone(DEFAULT_SETTINGS), ...(db.settings ?? {}) },
  }
}

let db: DB = load()
const listeners = new Set<() => void>()

/**
 * Every mutation swaps in a new top-level DB object before notifying.
 * useSyncExternalStore compares snapshots with Object.is, and useMemo deps
 * like `db.entries` only invalidate on new references — in-place mutation
 * would leave the UI stale (entries saved but totals never updating).
 */
function commit(next: DB) {
  db = next
  try {
    localStorage.setItem(KEY, JSON.stringify(db))
    storageError = false
  } catch {
    // PRD §9: never silently fail a save — keep the value in memory and
    // surface a persistent banner instead.
    storageError = true
  }
  listeners.forEach((fn) => fn())
}

export function subscribe(fn: () => void) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function getDb() {
  return db
}

export function useDb(): DB {
  return useSyncExternalStore(subscribe, getDb)
}

const uid = () =>
  typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`

/* ---------- entries ---------- */

export function activeEntries(entries: Entry[]): Entry[] {
  return entries.filter((e) => !e.deleted)
}

/** expense rows only — transfers are bookkeeping, not spending (PRD FR-3.3) */
export function expenseEntries(entries: Entry[]): Entry[] {
  return entries.filter((e) => !e.deleted && !e.transfer)
}

export function addEntry(input: Omit<Entry, 'id' | 'createdAt' | 'source'> & { source?: Entry['source'] }): Entry {
  const entry: Entry = {
    id: uid(),
    createdAt: new Date().toISOString(),
    source: input.source ?? 'manual',
    ...input,
  }
  commit({ ...db, entries: [...db.entries, entry] })
  return entry
}

/** PRD §11 invariant: entries are immutable audit rows — edit writes a new version + soft-deletes the old one. */
export function editEntry(id: string, patch: Partial<Omit<Entry, 'id' | 'createdAt'>>): Entry | null {
  const old = db.entries.find((e) => e.id === id)
  if (!old) return null
  const next: Entry = {
    ...old,
    ...patch,
    id: uid(),
    createdAt: new Date().toISOString(),
    prevId: old.id,
    deleted: false,
  }
  commit({ ...db, entries: [...db.entries.map((e) => (e.id === id ? { ...e, deleted: true } : e)), next] })
  return next
}

export function softDeleteEntry(id: string) {
  commit({ ...db, entries: db.entries.map((e) => (e.id === id ? { ...e, deleted: true } : e)) })
}

export function restoreEntry(id: string) {
  commit({ ...db, entries: db.entries.map((e) => (e.id === id ? { ...e, deleted: false } : e)) })
}

/* ---------- categories ---------- */

export function addCategory(name: string, icon: string, color: string): Category {
  const cat: Category = { id: uid(), name, icon, color, sort: db.categories.length + 1, custom: true }
  commit({ ...db, categories: [...db.categories, cat] })
  return cat
}

export function renameCategory(id: string, name: string) {
  commit({ ...db, categories: db.categories.map((c) => (c.id === id ? { ...c, name } : c)) })
}

/** Merge `from` into `to`: historical entries are migrated (PRD FR-2.2). */
export function mergeCategory(from: string, to: string) {
  if (from === to) return 0
  let moved = 0
  const entries = db.entries.map((e) => {
    if (e.categoryId !== from) return e
    moved++
    return { ...e, categoryId: to }
  })
  commit({ ...db, entries, categories: db.categories.filter((c) => c.id !== from) })
  return moved
}

export function categoryById(categories: Category[], id: string): Category {
  return categories.find((c) => c.id === id) ?? { id: 'cat_other', name: '其他', icon: '📦', color: '#64748b', sort: 99 }
}

/* ---------- accounts ---------- */

export function addAccount(name: string, kind: Account['kind']): Account {
  const acc: Account = { id: uid(), name, kind }
  commit({ ...db, accounts: [...db.accounts, acc] })
  return acc
}

export function renameAccount(id: string, name: string) {
  commit({ ...db, accounts: db.accounts.map((a) => (a.id === id ? { ...a, name } : a)) })
}

export function deleteAccount(id: string) {
  commit({
    ...db,
    accounts: db.accounts.filter((a) => a.id !== id),
    entries: db.entries.map((e) => (e.accountId === id ? { ...e, accountId: undefined } : e)),
  })
}

export function accountById(accounts: Account[], id?: string): Account | undefined {
  if (!id) return undefined
  return accounts.find((a) => a.id === id)
}

/** computed balance: starting - expenses + transfers in (FR-3.2) */
export function accountBalanceCents(acc: Account, entries: Entry[]): number {
  let bal = acc.startingBalance ?? 0
  for (const e of entries) {
    if (e.deleted) continue
    if (e.transfer) {
      if (e.transfer.toAccountId === acc.id) bal += e.amount
      else if (e.accountId === acc.id) bal -= e.amount
    } else if (e.accountId === acc.id) {
      bal -= e.amount
    }
  }
  return bal
}

export function setAccountBalance(id: string, patch: { startingBalance?: number; balanceCheck?: number }) {
  commit({
    ...db,
    accounts: db.accounts.map((a) => (a.id === id ? { ...a, ...patch } : a)),
  })
}

/* ---------- recurrings (PRD FR-5) ---------- */

export function addRecurring(input: Omit<Recurring, 'id' | 'createdAt'>): Recurring {
  const r: Recurring = { id: uid(), createdAt: new Date().toISOString(), ...input }
  commit({ ...db, recurrings: [...db.recurrings, r] })
  return r
}

export function deleteRecurring(id: string) {
  commit({ ...db, recurrings: db.recurrings.filter((r) => r.id !== id) })
}

export function setRecurringPaused(id: string, paused: boolean) {
  commit({ ...db, recurrings: db.recurrings.map((r) => (r.id === id ? { ...r, paused } : r)) })
}

export function recurringById(recurrings: Recurring[], id?: string): Recurring | undefined {
  return id ? recurrings.find((r) => r.id === id) : undefined
}

function addPeriod(dateStr: string, period: RecurPeriod): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  const dt = new Date(y, (m ?? 1) - 1, d ?? 1)
  if (period === 'weekly') dt.setDate(dt.getDate() + 7)
  else dt.setMonth(dt.getMonth() + 1)
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
}

/**
 * Auto-post every due recurring (PRD FR-5.2, web equivalent of notification confirm:
 * posted silently + undo available via entry delete). Only the latest missed period
 * is posted; older gaps are skipped so a long absence doesn't dump months of entries.
 */
export function postDueRecurrings(): Recurring[] {
  const today = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-${String(new Date().getDate()).padStart(2, '0')}`
  const posted: Recurring[] = []
  const newEntries: Entry[] = []
  const recurrings = db.recurrings.map((r) => {
    if (r.paused || r.nextDue > today) return r
    const due = r.nextDue
    newEntries.push({
      id: uid(),
      createdAt: new Date().toISOString(),
      amount: r.amount,
      currency: r.currency,
      categoryId: r.categoryId,
      accountId: r.accountId,
      note: r.note,
      occurredAt: `${due}T09:00`,
      recurringId: r.id,
      source: 'recurring',
    })
    let next = addPeriod(due, r.period)
    while (next <= today) next = addPeriod(next, r.period)
    const updated = { ...r, nextDue: next }
    posted.push(updated)
    return updated
  })
  if (!posted.length) return []
  commit({ ...db, entries: [...db.entries, ...newEntries], recurrings })
  return posted
}

/** monthly-equivalent cost of a recurring (weekly -> *52/12) */
export function recurringMonthlyCents(r: Recurring): number {
  return r.period === 'monthly' ? r.amount : Math.round(r.amount * (52 / 12))
}

/* ---------- settings ---------- */

export function updateSettings(patch: Partial<Settings>) {
  commit({ ...db, settings: { ...db.settings, ...patch } })
}

/* ---------- backup / restore / wipe ---------- */

export function exportPayload() {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    entries: db.entries,
    categories: db.categories,
    accounts: db.accounts,
    recurrings: db.recurrings,
    settings: { ...db.settings, pinHash: null, pinSalt: null },
  }
}

/** Merge restore: union by entry id, existing records win (never auto-overwrite, PRD §9). */
export function importPayload(
  payload: { entries?: Entry[]; categories?: Category[]; accounts?: Account[]; recurrings?: Recurring[] },
  mode: 'merge' | 'replace'
) {
  const incoming = normalize({ ...payload, settings: db.settings })
  if (mode === 'replace') {
    const next: DB = {
      ...db,
      entries: incoming.entries,
      categories: incoming.categories.length ? incoming.categories : db.categories,
      accounts: incoming.accounts.length ? incoming.accounts : db.accounts,
      recurrings: incoming.recurrings,
    }
    commit(next)
    return { entries: next.entries.length, categories: next.categories.length, accounts: next.accounts.length }
  }
  const knownEntryIds = new Set(db.entries.map((e) => e.id))
  const knownCatIds = new Set(db.categories.map((c) => c.id))
  const knownAccIds = new Set(db.accounts.map((a) => a.id))
  const knownRecIds = new Set(db.recurrings.map((r) => r.id))
  let addedEntries = 0, addedCats = 0, addedAccs = 0
  const entries = [...db.entries]
  for (const e of incoming.entries) if (!knownEntryIds.has(e.id)) { entries.push(e); addedEntries++ }
  const categories = [...db.categories]
  for (const c of incoming.categories) if (!knownCatIds.has(c.id)) { categories.push(c); addedCats++ }
  const accounts = [...db.accounts]
  for (const a of incoming.accounts) if (!knownAccIds.has(a.id)) { accounts.push(a); addedAccs++ }
  const recurrings = [...db.recurrings]
  for (const r of incoming.recurrings) if (!knownRecIds.has(r.id)) recurrings.push(r)
  commit({ ...db, entries, categories, accounts, recurrings })
  return { entries: addedEntries, categories: addedCats, accounts: addedAccs }
}

export function wipeData() {
  commit(seed())
}

/* ---------- CSV import (PRD FR-9.4 / FR-9.5) ---------- */

/** dedup hash per PRD §9: (date, amount, merchant/note) */
export function importDedupKey(e: Pick<Entry, 'amount' | 'note' | 'occurredAt'>): string {
  return `${e.occurredAt.slice(0, 10)}|${e.amount}|${(e.note ?? '').trim()}`
}

/** Batch import with (date, amount, note) dedup — existing rows win (PRD §9). */
export function importEntries(inputs: Omit<Entry, 'id' | 'createdAt' | 'source'>[]): { added: number; skipped: number } {
  const known = new Set(activeEntries(db.entries).map(importDedupKey))
  const fresh: Entry[] = []
  let skipped = 0
  for (const input of inputs) {
    const key = importDedupKey(input)
    if (known.has(key)) {
      skipped++
      continue
    }
    known.add(key)
    fresh.push({ id: uid(), createdAt: new Date().toISOString(), source: 'import', ...input })
  }
  if (fresh.length) commit({ ...db, entries: [...db.entries, ...fresh] })
  return { added: fresh.length, skipped }
}
