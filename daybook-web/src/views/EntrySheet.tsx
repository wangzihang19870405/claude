import { useEffect, useMemo, useState } from 'react'
import type { Entry, RecurPeriod } from '../types'
import { Sheet } from '../components/Sheet'
import { Keypad } from '../components/Keypad'
import { Modal } from '../components/Modal'
import { showToast } from '../components/toast'
import { useDb, addEntry, editEntry, softDeleteEntry, restoreEntry, updateSettings, expenseEntries, addRecurring } from '../store/db'
import { useT } from '../i18n'
import { parseAmountInput, pushKey, formatKeypad, currencySymbol, formatAmount } from '../lib/money'
import { parseNlInput, suggestByNoteKeyword } from '../lib/nl'
import { localIso, dateToIsoLocal, dayKey, monthKey, entryMonthKey } from '../lib/dates'
import { suggestCategories, recentNotes } from '../lib/suggest'
import { haptic } from '../lib/haptics'

const DRAFT_KEY = 'daybook.draft.v2'

interface EntrySheetProps {
  editOf?: Entry | null
  onClose: () => void
}

interface Draft {
  input: string
  note: string
  dateMode: 'today' | 'yesterday' | 'custom'
  customDate: string
  accountId?: string
  repeat: RecurPeriod | 'none'
  transferMode?: boolean
  toAccountId?: string
}

function loadDraft(): Draft | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY)
    return raw ? (JSON.parse(raw) as Draft) : null
  } catch {
    return null
  }
}

function todayStr() {
  return dayKey(new Date())
}

function yesterdayStr() {
  return dayKey(new Date(Date.now() - 86400000))
}

export function EntrySheet({ editOf, onClose }: EntrySheetProps) {
  const db = useDb()
  const t = useT()
  const isEdit = !!editOf
  const [draft] = useState<Draft | null>(() => (editOf ? null : loadDraft()))

  const [input, setInput] = useState<string>(() => (editOf ? String(editOf.amount / 100) : draft?.input ?? ''))
  const [note, setNote] = useState(() => editOf?.note ?? '')
  const [noteOpen, setNoteOpen] = useState(() => !!editOf?.note)
  const [dateMode, setDateMode] = useState<'today' | 'yesterday' | 'custom'>(() => {
    if (editOf) {
      const d = editOf.occurredAt.slice(0, 10)
      if (d === todayStr()) return 'today'
      if (d === yesterdayStr()) return 'yesterday'
      return 'custom'
    }
    return 'today'
  })
  const [customDate, setCustomDate] = useState(() => editOf?.occurredAt.slice(0, 10) ?? todayStr())
  const [accountId, setAccountId] = useState<string | undefined>(editOf?.accountId ?? draft?.accountId)
  const [accountOpen, setAccountOpen] = useState(false)
  const [transferMode, setTransferMode] = useState(!!(editOf?.transfer || (!editOf && draft?.transferMode)))
  const [toAccountId, setToAccountId] = useState<string | undefined>(
    editOf?.transfer?.toAccountId ?? (!editOf ? draft?.toAccountId : undefined)
  )
  const [repeat, setRepeat] = useState<RecurPeriod | 'none'>('none')
  const [showAllCats, setShowAllCats] = useState(false)
  const [shake, setShake] = useState(false)
  const [err, setErr] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)

  // PRD FR-1: killed mid-entry -> amount restored on reopen
  useEffect(() => {
    if (isEdit) return
    const draft: Draft = { input, note, dateMode, customDate, accountId, repeat, transferMode, toAccountId }
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(draft))
    } catch {
      /* draft is best-effort */
    }
  }, [input, note, dateMode, customDate, accountId, repeat, transferMode, toAccountId, isEdit])

  // PRD FR-1.7: "咖啡 32" -> note + amount, live-parsed
  const parsed = useMemo(() => parseNlInput(input), [input])
  const cents = parseAmountInput(parsed.amountInput)
  const effectiveNote = (note.trim() || parsed.note).trim()

  const occurredAt = useMemo(() => {
    if (dateMode === 'today') return localIso(new Date())
    if (dateMode === 'yesterday') return localIso(new Date(Date.now() - 86400000))
    return dateToIsoLocal(customDate)
  }, [dateMode, customDate])

  // FR-2.3 frequency suggestions, FR-2.4 keyword-learned suggestions first
  const { suggestions, kwFirst } = useMemo(() => {
    const base = suggestCategories(db.entries, db.categories, new Date().getHours(), 4)
    if (!effectiveNote) return { suggestions: base, kwFirst: false }
    const kw = suggestByNoteKeyword(effectiveNote, db.entries, db.categories, 2)
    const seen = new Set<string>()
    const merged = [...kw, ...base].filter((c) => (seen.has(c.id) ? false : (seen.add(c.id), true))).slice(0, 4)
    return { suggestions: merged, kwFirst: kw.length > 0 && merged[0]?.id === kw[0].id }
  }, [db.entries, db.categories, effectiveNote])

  const noteSnippets = useMemo(() => recentNotes(db.entries, 5), [db.entries])

  function fail(msg: string) {
    setErr(msg)
    setShake(true)
    haptic([60, 40, 60])
    setTimeout(() => setShake(false), 450)
  }

  function checkBudgetAlert(entryCents: number, entryMonth: string) {
    const budget = db.settings.budgetCents
    if (!budget) return
    const cur = monthKey(new Date())
    if (entryMonth !== cur) return // PRD §9: backdated entries never retro-trigger alerts
    const total =
      expenseEntries(db.entries).filter((e) => entryMonthKey(e.occurredAt) === cur).reduce((s, e) => s + e.amount, 0)
    const prev = total - entryCents
    const alerted = db.settings.budgetAlerted?.[cur] ?? []
    const hits: number[] = []
    if (prev / budget < 0.8 && total / budget >= 0.8) hits.push(80)
    if (prev / budget < 1 && total / budget >= 1) hits.push(100)
    if (hits.length && !hits.every((h) => alerted.includes(h))) {
      updateSettings({ budgetAlerted: { ...(db.settings.budgetAlerted ?? {}), [cur]: [...new Set([...alerted, ...hits])] } })
      showToast({
        message: hits.includes(100) ? t('home.budget.alert100') : t('home.budget.alert80'),
        tone: 'warn',
        duration: 6000,
      })
    }
  }

  function save(categoryId: string) {
    if (!cents) {
      fail(t('entry.error.zero'))
      return
    }
    if (transferMode && (!toAccountId || toAccountId === accountId)) {
      fail(t('entry.error.transferAccounts'))
      return
    }
    const transfer = transferMode ? { toAccountId: toAccountId! } : undefined
    if (isEdit && editOf) {
      editEntry(editOf.id, {
        amount: cents,
        categoryId: transfer ? 'cat_other' : categoryId,
        note: effectiveNote || undefined,
        accountId,
        occurredAt,
        ...(transfer ? { transfer } : {}),
      })
      haptic(12)
      try {
        localStorage.removeItem(DRAFT_KEY)
      } catch {}
      showToast({ message: t('entry.edited', { amount: formatAmount(cents, db.settings.currency, db.settings.lang) }) })
      onClose()
    } else {
      const entry = addEntry({
        amount: cents,
        currency: db.settings.currency,
        categoryId: transfer ? 'cat_other' : categoryId,
        accountId,
        note: effectiveNote || undefined,
        occurredAt,
        ...(transfer ? { transfer } : {}),
      })
      if (!transfer && repeat !== 'none') {
        const [y, m, d] = occurredAt.slice(0, 10).split('-').map(Number)
        const due = new Date(y, m - 1, d)
        if (repeat === 'weekly') due.setDate(due.getDate() + 7)
        else due.setMonth(due.getMonth() + 1)
        addRecurring({
          amount: cents,
          currency: db.settings.currency,
          categoryId,
          accountId,
          note: effectiveNote || undefined,
          period: repeat,
          nextDue: `${due.getFullYear()}-${String(due.getMonth() + 1).padStart(2, '0')}-${String(due.getDate()).padStart(2, '0')}`,
        })
      }
      haptic(12)
      try {
        localStorage.removeItem(DRAFT_KEY)
      } catch {}
      const msg = transfer
        ? t('entry.transferred', { amount: formatAmount(cents, db.settings.currency, db.settings.lang) })
        : t('entry.saved', { amount: formatAmount(cents, db.settings.currency, db.settings.lang) })
      showToast({
        message: !transfer && repeat !== 'none' ? `${msg} · ${t(`entry.repeat.${repeat}`)}` : msg,
        actionLabel: t('common.undo'),
        onAction: () => softDeleteEntry(entry.id),
        duration: 5000,
      })
      if (!transfer) checkBudgetAlert(cents, entryMonthKey(occurredAt))
      onClose()
    }
  }

  function onKey(key: string) {
    setErr('')
    setInput((p) => pushKey(p, key))
  }

  const display = /[^\d.]/.test(input) ? input : formatKeypad(input)
  const amountCls = `val ${input === '' ? 'empty' : ''} ${shake ? 'shake' : ''}`
  const accName = accountId ? db.accounts.find((a) => a.id === accountId)?.name : t('entry.account')

  const dateChips = (
    <>
      <button className={`chip ${dateMode === 'today' ? 'selected' : ''}`} onClick={() => setDateMode('today')}>
        {t('common.today')}
      </button>
      <button className={`chip ${dateMode === 'yesterday' ? 'selected' : ''}`} onClick={() => setDateMode('yesterday')}>
        {t('common.yesterday')}
      </button>
      {dateMode === 'custom' ? (
        <span className="chip selected">
          <input
            type="date"
            value={customDate}
            onChange={(e) => setCustomDate(e.target.value || todayStr())}
            style={{ background: 'none', border: 'none', padding: 0, fontSize: 13.5, color: 'inherit', width: 108 }}
          />
        </span>
      ) : (
        <button className="chip" onClick={() => setDateMode('custom')}>
          {t('entry.specDate')}
        </button>
      )}
    </>
  )

  return (
    <Sheet title={isEdit ? t('entry.title.edit') : t('entry.title.new')} onClose={onClose} className="entry-sheet">
      <div className="amount-box">
        <input
          className={amountCls}
          value={display}
          inputMode="text"
          autoComplete="off"
          enterKeyHint="done"
          placeholder={t('entry.amount.placeholder')}
          aria-live="polite"
          onChange={(e) => {
            setErr('')
            setInput(e.target.value)
          }}
        />
        {parsed.note && cents && (
          <div className="nl-parsed">
            {parsed.note} · {formatAmount(cents, db.settings.currency, db.settings.lang)}
          </div>
        )}
        <div className="err">{err}</div>
      </div>

      <div className="chip-row">
        {dateChips}
        <button className={`chip ${accountId ? 'selected' : ''}`} onClick={() => setAccountOpen((v) => !v)}>
          {accName}
        </button>
        <button
          className={`chip ${transferMode ? 'selected' : ''}`}
          onClick={() => {
            setTransferMode((v) => !v)
            setAccountOpen(false)
          }}
          aria-pressed={transferMode}
        >
          ⇄ {t('entry.transfer')}
        </button>
        {!isEdit &&
          !transferMode &&
          (['none', 'weekly', 'monthly'] as const).map((r) => (
            <button
              key={r}
              className={`chip ${repeat === r ? 'selected' : ''}`}
              onClick={() => setRepeat(r)}
              aria-pressed={repeat === r}
            >
              {r === 'none' ? '🔁' : ''} {t(`entry.repeat.${r}`)}
            </button>
          ))}
      </div>

      {accountOpen && !transferMode && (
        <div className="chip-row">
          <button className={`chip ${!accountId ? 'selected' : ''}`} onClick={() => setAccountId(undefined)}>
            {t('common.none')}
          </button>
          {db.accounts.map((a) => (
            <button
              key={a.id}
              className={`chip ${accountId === a.id ? 'selected' : ''}`}
              onClick={() => setAccountId(a.id)}
            >
              {a.name}
            </button>
          ))}
        </div>
      )}

      {transferMode && (
        <>
          <div className="chip-row">
            <span className="chip chip-static">{t('entry.transferFrom')}</span>
            {db.accounts.map((a) => (
              <button
                key={`from-${a.id}`}
                className={`chip ${accountId === a.id ? 'selected' : ''}`}
                onClick={() => setAccountId(a.id)}
              >
                {a.name}
              </button>
            ))}
          </div>
          <div className="chip-row">
            <span className="chip chip-static">{t('entry.transferTo')}</span>
            {db.accounts.map((a) => (
              <button
                key={`to-${a.id}`}
                className={`chip ${toAccountId === a.id ? 'selected' : ''}`}
                onClick={() => setToAccountId(a.id)}
              >
                {a.name}
              </button>
            ))}
          </div>
        </>
      )}

      {noteOpen ? (
        <div className="note-input-row">
          <input
            autoFocus
            value={note}
            placeholder={t('entry.note.placeholder')}
            onChange={(e) => setNote(e.target.value)}
            onBlur={() => !note.trim() && setNoteOpen(false)}
          />
        </div>
      ) : (
        <div className="chip-row">
          <button
            className="chip"
            onClick={() => {
              if (!note.trim() && parsed.note) setNote(parsed.note)
              setNoteOpen(true)
            }}
          >
            ✏️ {effectiveNote || t('entry.note')}
          </button>
        </div>
      )}

      {noteOpen && !note && noteSnippets.length > 0 && (
        <div className="chip-row">
          {noteSnippets.map((n) => (
            <button key={n} className="chip" onClick={() => setNote(n)}>
              {n}
            </button>
          ))}
        </div>
      )}

      {transferMode ? (
        <button className="btn btn-primary" style={{ width: '100%', marginTop: 10 }} onClick={() => save('cat_other')}>
          {t('common.save')}
        </button>
      ) : (
        <div className="cat-chips">
        <span className="lbl">{kwFirst ? t('entry.category.suggestKw') : t('entry.category.suggest')}</span>
        <div className="chip-row">
          {isEdit && (
            <button
              className="cat-chip"
              onClick={() => save(editOf!.categoryId)}
              style={{ outline: '2px solid var(--accent)' }}
            >
              <span className="icon" style={{ background: `${db.categories.find((c) => c.id === editOf!.categoryId)?.color ?? '#999'}1f` }}>
                {db.categories.find((c) => c.id === editOf!.categoryId)?.icon ?? '📦'}
              </span>
              {db.categories.find((c) => c.id === editOf!.categoryId)?.name}
            </button>
          )}
          {suggestions.map((c) => (
            <button key={c.id} className="cat-chip" onClick={() => save(c.id)}>
              <span className="icon" style={{ background: `${c.color}1f` }}>
                {c.icon}
              </span>
              {c.name}
            </button>
          ))}
          <button className="cat-chip" onClick={() => setShowAllCats(true)}>
            <span className="icon" style={{ background: 'var(--surface-2)' }}>
              ⋯
            </span>
            {t('entry.category.all')}
          </button>
        </div>
      </div>
      )}

      <Keypad onKey={onKey} />

      {isEdit && (
        <div className="btn-row" style={{ marginTop: 10 }}>
          <button className="btn btn-danger" onClick={() => setConfirmDelete(true)}>
            {t('common.delete')}
          </button>
          <button className="btn btn-primary" onClick={() => save(editOf!.categoryId)}>
            {t('common.save')}
          </button>
        </div>
      )}

      {confirmDelete && editOf && (
        <Modal
          title={t('entry.deleteConfirm')}
          actions={
            <>
              <button className="btn btn-ghost" onClick={() => setConfirmDelete(false)}>
                {t('common.cancel')}
              </button>
              <button
                className="btn btn-danger"
                onClick={() => {
                  softDeleteEntry(editOf.id)
                  haptic(20)
                  setConfirmDelete(false)
                  try {
                    localStorage.removeItem(DRAFT_KEY)
                  } catch {}
                  showToast({
                    message: t('entry.deleted', { amount: formatAmount(editOf.amount, db.settings.currency, db.settings.lang) }),
                    actionLabel: t('common.undo'),
                    onAction: () => restoreEntry(editOf.id),
                    duration: 5000,
                  })
                  onClose()
                }}
              >
                {t('common.delete')}
              </button>
            </>
          }
        >
          {formatAmount(editOf.amount, editOf.currency, db.settings.lang)} ·{' '}
          {db.categories.find((c) => c.id === editOf.categoryId)?.name} {editOf.note ? `· ${editOf.note}` : ''}
        </Modal>
      )}

      {showAllCats && (
        <Sheet title={t('entry.category.all')} onClose={() => setShowAllCats(false)}>
          <div className="cat-grid">
            {db.categories
              .slice()
              .sort((a, b) => a.sort - b.sort)
              .map((c) => (
                <button key={c.id} className="cell" onClick={() => save(c.id)}>
                  <span className="icon" style={{ background: `${c.color}1f` }}>
                    {c.icon}
                  </span>
                  <span className="nm">{c.name}</span>
                </button>
              ))}
          </div>
        </Sheet>
      )}
    </Sheet>
  )
}
