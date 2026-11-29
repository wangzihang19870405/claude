export type Lang = 'zh-CN' | 'en'

export interface Entry {
  id: string
  /** positive integer, in minor units (分/cents) */
  amount: number
  currency: string
  categoryId: string
  accountId?: string
  note?: string
  /** ISO string of when the expense happened (local wall-clock time) */
  occurredAt: string
  createdAt: string
  source: 'manual' | 'import' | 'recurring'
  deleted?: boolean
  prevId?: string
  recurringId?: string
  /** present when this row is an account-to-account transfer (FR-3.3) — excluded from expense totals */
  transfer?: { toAccountId: string }
}

export type RecurPeriod = 'weekly' | 'monthly'

/** PRD FR-5: a template entry that auto-posts on due date */
export interface Recurring {
  id: string
  amount: number
  currency: string
  categoryId: string
  accountId?: string
  note?: string
  period: RecurPeriod
  /** YYYY-MM-DD local date the next auto-post is due */
  nextDue: string
  createdAt: string
  paused?: boolean
}

export interface Category {
  id: string
  name: string
  icon: string
  color: string
  sort: number
  custom?: boolean
}

export interface Account {
  id: string
  name: string
  kind: 'cash' | 'wallet' | 'card'
  /** optional balance tracking (FR-3.2), minor units */
  startingBalance?: number
  /** user's last real-world balance check, minor units — compared against computed (FR-3.2) */
  balanceCheck?: number
}

export interface Settings {
  lang: Lang
  currency: string
  theme: 'auto' | 'light' | 'dark'
  /** monthly total budget in minor units, null = not set */
  budgetCents: number | null
  reminderEnabled: boolean
  reminderTime: string // "HH:MM" local
  reminderSmart: boolean
  /** weekly summary notification (FR-7.4) */
  weeklySummaryEnabled?: boolean
  weeklySummaryTime?: string // "HH:MM" local, default "20:00"
  weeklySummaryDay?: number // 0 = Sunday … 6 = Saturday
  haptics: boolean
  pinHash?: string | null
  pinSalt?: string | null
  onboarded: boolean
  /** months where a budget threshold alert already fired: "YYYY-MM" -> [80?, 100?] */
  budgetAlerted: Record<string, number[]>
  /** per-category monthly budget in minor units (PRD FR-4.4) */
  categoryBudgets?: Record<string, number>
  /** streak milestones already celebrated (PRD FR-7.3): [7, 21, 100] */
  streakCelebrated?: number[]
}

export interface DB {
  version: 1
  entries: Entry[]
  categories: Category[]
  accounts: Account[]
  recurrings: Recurring[]
  settings: Settings
}
