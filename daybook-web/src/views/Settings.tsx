import { useMemo, useRef, useState } from 'react'
import type { Category, Account, Recurring } from '../types'
import { useDb } from '../store/db'
import { useT } from '../i18n'
import * as store from '../store/db'
import { CURRENCIES, CATEGORY_COLORS, CATEGORY_EMOJIS } from '../store/seeds'
import { Sheet } from '../components/Sheet'
import { Modal } from '../components/Modal'
import { LockScreen } from '../components/LockScreen'
import { showToast } from '../components/toast'
import { buildCsv, downloadFile, stamp } from '../lib/csv'
import { encryptBackup, decryptBackup, hashPin, randomSalt } from '../lib/crypto'
import { formatAmount } from '../lib/money'

function untilStr(due: string): number {
  const [y, m, d] = due.split('-').map(Number)
  const dueDate = new Date(y, m - 1, d).getTime()
  return Math.round((dueDate - Date.now()) / 86400000)
}

function Switch({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return <button role="switch" aria-checked={on} className={`switch ${on ? 'on' : ''}`} onClick={() => onChange(!on)} />
}

function Row({ children, onClick }: { children: React.ReactNode; onClick?: () => void }) {
  return (
    <button className="setting-row" onClick={onClick} style={{ width: '100%', textAlign: 'left' }}>
      {children}
    </button>
  )
}

function Chevron() {
  return <span className="chev">›</span>
}

/* ================= main settings ================= */

export function Settings({ onOpenImport }: { onOpenImport: () => void }) {
  const db = useDb()
  const t = useT()
  const lang = db.settings.lang
  const [screen, setScreen] = useState<null | 'cats' | 'accs' | 'subs'>(null)
  const [currencyOpen, setCurrencyOpen] = useState(false)
  const [budgetOpen, setBudgetOpen] = useState(false)
  const [budgetInput, setBudgetInput] = useState(db.settings.budgetCents != null ? String(db.settings.budgetCents / 100) : '')
  const [catBudgetOpen, setCatBudgetOpen] = useState(false)
  const [catBudgets, setCatBudgets] = useState<Record<string, string>>(() => {
    const out: Record<string, string> = {}
    for (const [id, cents] of Object.entries(db.settings.categoryBudgets ?? {})) out[id] = String(cents / 100)
    return out
  })
  const [perm, setPerm] = useState(typeof Notification !== 'undefined' ? Notification.permission : 'unsupported')

  const [pinFlow, setPinFlow] = useState<null | 'verify-set' | 'set' | 'verify-off'>(null)

  const [backupOpen, setBackupOpen] = useState(false)
  const [pass1, setPass1] = useState('')
  const [pass2, setPass2] = useState('')
  const [backupErr, setBackupErr] = useState('')

  const [restoreState, setRestoreState] = useState<null | { json: string; summary: { entries: number; date: string } }>(null)
  const [restorePass, setRestorePass] = useState('')
  const [restoreErr, setRestoreErr] = useState('')
  const [restoreMode, setRestoreMode] = useState<'merge' | 'replace'>('merge')
  const [wipeOpen, setWipeOpen] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const entryCount = useMemo(() => store.activeEntries(db.entries).length, [db.entries])

  async function enableReminder(on: boolean) {
    if (on && typeof Notification !== 'undefined' && Notification.permission === 'default') {
      const p = await Notification.requestPermission()
      setPerm(p)
      if (p !== 'granted') {
        showToast({ message: t('settings.reminderPermissionDenied'), tone: 'warn' })
        return
      }
    }
    store.updateSettings({ reminderEnabled: on })
  }

  async function doBackup() {
    if (pass1.length < 4) return setBackupErr(t('settings.passphraseShort'))
    if (pass1 !== pass2) return setBackupErr(t('settings.passphraseMismatch'))
    try {
      const payload = JSON.stringify(store.exportPayload())
      const enc = await encryptBackup(payload, pass1)
      downloadFile(new Blob([JSON.stringify(enc)], { type: 'application/json' }), `${t('backup.filePrefix')}-${stamp()}.daybook`)
      setBackupOpen(false)
      setPass1('')
      setPass2('')
      setBackupErr('')
      showToast({ message: t('settings.backup') + ' ✓' })
    } catch {
      setBackupErr(t('error.generic'))
    }
  }

  function pickRestoreFile(file: File) {
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const json = String(reader.result)
        const parsed = JSON.parse(json)
        if (parsed.format !== 'daybook-encrypted-backup') throw new Error('bad format')
        setRestoreState({ json, summary: { entries: -1, date: '' } })
        setRestorePass('')
        setRestoreErr('')
      } catch {
        showToast({ message: t('error.generic'), tone: 'warn' })
      }
    }
    reader.readAsText(file)
  }

  async function doRestore() {
    if (!restoreState) return
    if (restorePass.length < 4) return setRestoreErr(t('settings.passphraseShort'))
    try {
      const backup = JSON.parse(restoreState.json)
      const payloadJson = await decryptBackup(backup, restorePass)
      const payload = JSON.parse(payloadJson)
      const summary = {
        entries: Array.isArray(payload.entries) ? payload.entries.length : 0,
        date: payload.exportedAt?.slice(0, 10) ?? '',
      }
      setRestoreState({ json: payloadJson, summary })
    } catch {
      setRestoreErr(t('lock.error'))
    }
  }

  async function applyRestore(mode: 'merge' | 'replace') {
    if (!restoreState) return
    try {
      const payload = JSON.parse(restoreState.json)
      const res = store.importPayload(payload, mode)
      setRestoreState(null)
      showToast({ message: t('settings.restoreDone', { n: res.entries }) })
    } catch {
      setRestoreErr(t('error.generic'))
    }
  }

  async function setPin(pin: string) {
    const salt = randomSalt()
    const hash = await hashPin(pin, salt)
    store.updateSettings({ pinHash: hash, pinSalt: salt })
    setPinFlow(null)
    showToast({ message: t('settings.lock') + ' ✓' })
  }

  if (pinFlow) {
    return (
      <div className="app app--plain">
        <LockScreen
          mode={pinFlow === 'set' ? 'set' : 'unlock'}
          onSet={setPin}
          verify={async (pin) => (db.settings.pinHash ? await hashPin(pin, db.settings.pinSalt ?? '') === db.settings.pinHash : false)}
          onSuccess={() => setPinFlow(pinFlow === 'verify-set' ? 'set' : null)}
        />
      </div>
    )
  }

  if (screen === 'cats') return <CategoriesScreen onBack={() => setScreen(null)} />
  if (screen === 'accs') return <AccountsScreen onBack={() => setScreen(null)} />
  if (screen === 'subs') return <SubsScreen onBack={() => setScreen(null)} />

  const cur = CURRENCIES.find((c) => c.code === db.settings.currency)

  return (
    <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <h1 className="page-title">{t('settings.title')}</h1>

      <div className="section-label">{t('settings.section.general')}</div>
      <div className="card" style={{ padding: '4px 16px' }}>
        <Row>
          <div className="mid">
            <div className="nm">{t('settings.language')}</div>
          </div>
          <div className="seg" style={{ width: 150 }}>
            <button className={lang === 'zh-CN' ? 'active' : ''} onClick={() => store.updateSettings({ lang: 'zh-CN' })}>
              中文
            </button>
            <button className={lang === 'en' ? 'active' : ''} onClick={() => store.updateSettings({ lang: 'en' })}>
              English
            </button>
          </div>
        </Row>
        <Row onClick={() => setCurrencyOpen(true)}>
          <div className="mid">
            <div className="nm">{t('settings.currency')}</div>
          </div>
          <span className="val">{cur ? (lang === 'zh-CN' ? cur.name : cur.nameEn) : db.settings.currency}</span>
          <Chevron />
        </Row>
        <Row>
          <div className="mid">
            <div className="nm">{t('settings.theme')}</div>
          </div>
          <div className="seg" style={{ width: 190 }}>
            {(['auto', 'light', 'dark'] as const).map((mode) => (
              <button key={mode} className={db.settings.theme === mode ? 'active' : ''} onClick={() => store.updateSettings({ theme: mode })}>
                {t(`settings.theme.${mode}`)}
              </button>
            ))}
          </div>
        </Row>
      </div>

      <div className="section-label">{t('settings.section.budget')}</div>
      <div className="card" style={{ padding: '4px 16px' }}>
        <Row onClick={() => setBudgetOpen(true)}>
          <div className="mid">
            <div className="nm">{t('settings.budgetMonthly')}</div>
          </div>
          <span className="val">
            {db.settings.budgetCents != null ? formatAmount(db.settings.budgetCents, db.settings.currency, lang) : t('settings.budgetPlaceholder')}
          </span>
          <Chevron />
        </Row>
        <Row onClick={() => setCatBudgetOpen(true)}>
          <div className="mid">
            <div className="nm">{t('settings.catBudget')}</div>
            <div className="ds">{t('settings.catBudgetHint')}</div>
          </div>
          <Chevron />
        </Row>
      </div>

      <div className="section-label">{t('settings.section.reminder')}</div>
      <div className="card" style={{ padding: '4px 16px' }}>
        <Row>
          <div className="mid">
            <div className="nm">{t('settings.reminderEnable')}</div>
          </div>
          <Switch on={db.settings.reminderEnabled} onChange={enableReminder} />
        </Row>
        {db.settings.reminderEnabled && (
          <>
            <Row>
              <div className="mid">
                <div className="nm">{t('settings.reminderTime')}</div>
              </div>
              <input
                type="time"
                value={db.settings.reminderTime}
                onChange={(e) => store.updateSettings({ reminderTime: e.target.value || '21:30' })}
                style={{ width: 100 }}
              />
            </Row>
            <Row>
              <div className="mid">
                <div className="nm">{t('settings.reminderSmart')}</div>
                <div className="ds">{t('settings.reminderSmartHint')}</div>
              </div>
              <Switch on={db.settings.reminderSmart} onChange={(v) => store.updateSettings({ reminderSmart: v })} />
            </Row>
          </>
        )}
        {db.settings.reminderEnabled && perm === 'denied' && (
          <Row onClick={() => typeof Notification !== 'undefined' && Notification.requestPermission().then(setPerm)}>
            <div className="mid">
              <div className="nm" style={{ color: 'var(--warn)' }}>
                {t('settings.reminderPermission')}
              </div>
              <div className="ds">{t('settings.reminderPermissionDenied')}</div>
            </div>
            <span className="val" style={{ color: 'var(--accent)' }}>
              {t('settings.reminderPermissionGrant')}
            </span>
          </Row>
        )}
        {db.settings.reminderEnabled && (
          <div className="tiny" style={{ padding: '10px 2px 12px' }}>
            {t('settings.reminderNote')}
          </div>
        )}
        <Row>
          <div className="mid">
            <div className="nm">{t('settings.weeklySummary')}</div>
            <div className="ds">{t('settings.weeklySummaryHint')}</div>
          </div>
          <Switch on={!!db.settings.weeklySummaryEnabled} onChange={(v) => store.updateSettings({ weeklySummaryEnabled: v })} />
        </Row>
        {db.settings.weeklySummaryEnabled && (
          <>
            <Row>
              <div className="mid">
                <div className="nm">{t('settings.weeklyDay')}</div>
              </div>
              <div className="seg" style={{ width: 230, overflowX: 'auto' }}>
                {Array.from({ length: 7 }, (_, i) => (
                  <button
                    key={i}
                    className={(db.settings.weeklySummaryDay ?? 0) === i ? 'active' : ''}
                    onClick={() => store.updateSettings({ weeklySummaryDay: i })}
                  >
                    {t('date.weekday.full')[i]}
                  </button>
                ))}
              </div>
            </Row>
            <Row>
              <div className="mid">
                <div className="nm">{t('settings.weeklyTime')}</div>
              </div>
              <input
                type="time"
                value={db.settings.weeklySummaryTime ?? '20:00'}
                onChange={(e) => store.updateSettings({ weeklySummaryTime: e.target.value || '20:00' })}
                style={{ width: 100 }}
              />
            </Row>
          </>
        )}
      </div>

      <div className="section-label">{t('settings.section.manage')}</div>
      <div className="card" style={{ padding: '4px 16px' }}>
        <Row onClick={() => setScreen('cats')}>
          <div className="mid">
            <div className="nm">{t('settings.categories')}</div>
            <div className="ds">{db.categories.length}</div>
          </div>
          <Chevron />
        </Row>
        <Row onClick={() => setScreen('accs')}>
          <div className="mid">
            <div className="nm">{t('settings.accounts')}</div>
            <div className="ds">{db.accounts.length}</div>
          </div>
          <Chevron />
        </Row>
        <Row onClick={() => setScreen('subs')}>
          <div className="mid">
            <div className="nm">{t('sub.title')}</div>
            <div className="ds">{t('sub.count', { n: db.recurrings.length })}</div>
          </div>
          <Chevron />
        </Row>
      </div>

      <div className="section-label">{t('settings.section.security')}</div>
      <div className="card" style={{ padding: '4px 16px' }}>
        {db.settings.pinHash ? (
          <>
            <Row onClick={() => setPinFlow('verify-set')}>
              <div className="mid">
                <div className="nm">{t('settings.lock')}</div>
                <div className="ds">{t('settings.lock.change')}</div>
              </div>
              <Chevron />
            </Row>
            <Row onClick={() => setPinFlow('verify-off')}>
              <div className="mid">
                <div className="nm" style={{ color: 'var(--danger)' }}>
                  {t('settings.lock.disable')}
                </div>
              </div>
            </Row>
          </>
        ) : (
          <Row onClick={() => setPinFlow('set')}>
            <div className="mid">
              <div className="nm">{t('settings.lock')}</div>
              <div className="ds">{t('settings.lock.set')}</div>
            </div>
            <Chevron />
          </Row>
        )}
        <div className="tiny" style={{ padding: '8px 2px 12px' }}>
          {t('settings.lockHint')}
        </div>
      </div>

      <div className="section-label">{t('settings.section.data')}</div>
      <div className="card" style={{ padding: '4px 16px' }}>
        <Row onClick={onOpenImport}>
          <div className="mid">
            <div className="nm">{t('settings.importCsv')}</div>
            <div className="ds">{t('settings.importCsvHint')}</div>
          </div>
          <Chevron />
        </Row>
        <Row
          onClick={() => {
            downloadFile(buildCsv(db), `${t('csv.filePrefix')}-${stamp()}.csv`)
            showToast({ message: t('settings.exportCsv') + ' ✓' })
          }}
        >
          <div className="mid">
            <div className="nm">{t('settings.exportCsv')}</div>
            <div className="ds">{t('settings.exportCsvHint')}</div>
          </div>
          <Chevron />
        </Row>
        <Row onClick={() => setBackupOpen(true)}>
          <div className="mid">
            <div className="nm">{t('settings.backup')}</div>
            <div className="ds">{t('settings.backupHint')}</div>
          </div>
          <Chevron />
        </Row>
        <Row onClick={() => fileRef.current?.click()}>
          <div className="mid">
            <div className="nm">{t('settings.restore')}</div>
          </div>
          <Chevron />
        </Row>
        <Row onClick={() => setWipeOpen(true)}>
          <div className="mid">
            <div className="nm" style={{ color: 'var(--danger)' }}>
              {t('settings.wipe')}
            </div>
            <div className="ds">{t('settings.wipeHint')}</div>
          </div>
        </Row>
        <input
          ref={fileRef}
          type="file"
          accept=".daybook,.json,application/json"
          style={{ display: 'none' }}
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) pickRestoreFile(f)
            e.target.value = ''
          }}
        />
      </div>

      <div className="section-label">{t('settings.section.about')}</div>
      <div className="card card--pad-s">
        <div className="muted">{t('settings.about')}</div>
        <div className="tiny" style={{ marginTop: 4 }}>
          {entryCount} {t('cat.usedCount', { n: entryCount }).replace(/\d+ ?/, '')}
        </div>
      </div>

      {/* ---- currency picker ---- */}
      {currencyOpen && (
        <Sheet title={t('settings.currency')} onClose={() => setCurrencyOpen(false)} className="list-pick-sheet">
          {CURRENCIES.map((c) => (
            <button
              className="opt"
              key={c.code}
              onClick={() => {
                store.updateSettings({ currency: c.code })
                setCurrencyOpen(false)
              }}
            >
              <span className="sym" style={{ width: 52, fontWeight: 700 }}>
                {c.symbol}
              </span>
              <span>{lang === 'zh-CN' ? c.name : c.nameEn}</span>
              <span style={{ color: 'var(--text-3)' }}>{c.code}</span>
              {db.settings.currency === c.code && <span className="check">✓</span>}
            </button>
          ))}
        </Sheet>
      )}

      {/* ---- budget edit ---- */}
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
                  store.updateSettings({ budgetCents: Number.isFinite(v) && v > 0 ? Math.round(v * 100) : null })
                  setBudgetOpen(false)
                }}
              >
                {t('common.save')}
              </button>
            </>
          }
        >
          <div className="field">
            <input type="number" inputMode="decimal" autoFocus placeholder={t('settings.budgetPlaceholder')} value={budgetInput} onChange={(e) => setBudgetInput(e.target.value)} />
          </div>
        </Modal>
      )}

      {/* ---- category budgets ---- */}
      {catBudgetOpen && (
        <Sheet title={t('settings.catBudget')} onClose={() => setCatBudgetOpen(false)}>
          <div className="tiny" style={{ margin: '0 2px 10px' }}>{t('settings.catBudgetHint')}</div>
          {db.categories
            .slice()
            .sort((a, b) => a.sort - b.sort)
            .map((c) => (
              <div key={c.id} className="cat-budget-row">
                <span className="icon" style={{ background: `${c.color}1f` }}>{c.icon}</span>
                <span className="nm">{c.name}</span>
                <input
                  type="number"
                  inputMode="decimal"
                  placeholder="—"
                  value={catBudgets[c.id] ?? ''}
                  onChange={(e) => setCatBudgets((p) => ({ ...p, [c.id]: e.target.value }))}
                  aria-label={c.name}
                />
              </div>
            ))}
          <button
            className="btn btn-primary"
            style={{ marginTop: 14 }}
            onClick={() => {
              const out: Record<string, number> = {}
              for (const c of db.categories) {
                const v = parseFloat(catBudgets[c.id] ?? '')
                if (Number.isFinite(v) && v > 0) out[c.id] = Math.round(v * 100)
              }
              store.updateSettings({ categoryBudgets: out })
              setCatBudgetOpen(false)
              showToast({ message: t('settings.catBudget') + ' ✓' })
            }}
          >
            {t('common.save')}
          </button>
        </Sheet>
      )}

      {/* ---- backup ---- */}
      {backupOpen && (
        <Modal
          title={t('settings.backup')}
          actions={
            <>
              <button className="btn btn-ghost" onClick={() => setBackupOpen(false)}>
                {t('common.cancel')}
              </button>
              <button className="btn btn-primary" onClick={doBackup}>
                {t('common.confirm')}
              </button>
            </>
          }
        >
          <div className="field">
            <label>{t('settings.passphrase')}</label>
            <input type="password" value={pass1} onChange={(e) => setPass1(e.target.value)} />
          </div>
          <div className="field">
            <label>{t('settings.passphraseAgain')}</label>
            <input type="password" value={pass2} onChange={(e) => setPass2(e.target.value)} />
          </div>
          {backupErr && <div className="muted" style={{ color: 'var(--danger)' }}>{backupErr}</div>}
          <div className="tiny" style={{ marginTop: 8 }}>
            {t('settings.backupHint')}
          </div>
        </Modal>
      )}

      {/* ---- restore ---- */}
      {restoreState && (
        <Modal
          title={t('settings.restore')}
          actions={
            <>
              <button className="btn btn-ghost" onClick={() => setRestoreState(null)}>
                {t('common.cancel')}
              </button>
              {restoreState.summary.entries >= 0 ? (
                <button className="btn btn-primary" onClick={() => applyRestore(restoreMode)}>
                  {t('common.confirm')}
                </button>
              ) : (
                <button className="btn btn-primary" onClick={doRestore}>
                  {t('common.next')}
                </button>
              )}
            </>
          }
        >
          {restoreState.summary.entries < 0 ? (
            <>
              <div className="field">
                <label>{t('settings.passphrase')}</label>
                <input type="password" autoFocus value={restorePass} onChange={(e) => setRestorePass(e.target.value)} />
              </div>
              {restoreErr && <div className="muted" style={{ color: 'var(--danger)' }}>{restoreErr}</div>}
            </>
          ) : (
            <>
              <p style={{ margin: '0 0 10px' }}>{t('settings.restoreSummary', { entries: restoreState.summary.entries, date: restoreState.summary.date })}</p>
              <div className="seg" style={{ flexDirection: 'column', height: 'auto', gap: 4, padding: 6 }}>
                <button className={restoreMode === 'merge' ? 'active' : ''} style={{ height: 40 }} onClick={() => setRestoreMode('merge')}>
                  {t('settings.restoreMerge')}
                </button>
                <button className={restoreMode === 'replace' ? 'active' : ''} style={{ height: 40, color: 'var(--danger)' }} onClick={() => setRestoreMode('replace')}>
                  {t('settings.restoreReplace')}
                </button>
              </div>
            </>
          )}
        </Modal>
      )}

      {/* ---- wipe ---- */}
      {wipeOpen && (
        <Modal
          title={t('settings.wipe')}
          actions={
            <>
              <button className="btn btn-ghost" onClick={() => setWipeOpen(false)}>
                {t('common.cancel')}
              </button>
              <button
                className="btn btn-danger"
                onClick={() => {
                  store.wipeData()
                  setWipeOpen(false)
                  showToast({ message: t('settings.wipeDone') })
                }}
              >
                {t('common.delete')}
              </button>
            </>
          }
        >
          <p style={{ margin: 0 }}>{t('settings.wipeConfirm')}</p>
          <p className="tiny" style={{ marginTop: 8 }}>
            {t('settings.wipeHint')} · {t('settings.exportCsvHint')}
          </p>
        </Modal>
      )}
    </div>
  )
}

/* ================= categories ================= */

function CategoriesScreen({ onBack }: { onBack: () => void }) {
  const db = useDb()
  const t = useT()
  const [addOpen, setAddOpen] = useState(false)
  const [name, setName] = useState('')
  const [icon, setIcon] = useState('🏷️')
  const [color, setColor] = useState(CATEGORY_COLORS[0])
  const [rename, setRename] = useState<Category | null>(null)
  const [renameVal, setRenameVal] = useState('')
  const [mergeFrom, setMergeFrom] = useState<Category | null>(null)
  const [mergeTo, setMergeTo] = useState<Category | null>(null)

  const counts = useMemo(() => {
    const map = new Map<string, number>()
    for (const e of store.activeEntries(db.entries)) map.set(e.categoryId, (map.get(e.categoryId) ?? 0) + 1)
    return map
  }, [db.entries])

  const sorted = db.categories.slice().sort((a, b) => a.sort - b.sort)

  function doAdd() {
    if (!name.trim()) return
    store.addCategory(name.trim(), icon, color)
    setAddOpen(false)
    setName('')
    showToast({ message: t('cat.add') + ' ✓' })
  }

  function doMerge() {
    if (!mergeFrom || !mergeTo) return
    const moved = store.mergeCategory(mergeFrom.id, mergeTo.id)
    showToast({ message: t('cat.mergeDone', { n: moved ?? 0 }) })
    setMergeFrom(null)
    setMergeTo(null)
  }

  return (
    <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="section-head">
        <button className="a" onClick={onBack}>
          ‹ {t('common.back')}
        </button>
        <span className="t">{t('cat.title')}</span>
        <button className="a" onClick={() => setAddOpen(true)}>
          + {t('cat.add')}
        </button>
      </div>

      <div className="card" style={{ padding: '2px 16px' }}>
        {sorted.map((c) => (
          <div key={c.id} className="cat-manage-row">
            <span className="icon" style={{ background: `${c.color}1f` }}>
              {c.icon}
            </span>
            <div className="mid">
              <div className="nm" style={{ fontSize: 15 }}>{c.name}</div>
              <div className="ds">{t('cat.usedCount', { n: counts.get(c.id) ?? 0 })}</div>
            </div>
            <div className="acts">
              <button
                onClick={() => {
                  setRename(c)
                  setRenameVal(c.name)
                }}
              >
                {t('cat.rename')}
              </button>
              <button onClick={() => setMergeFrom(c)}>{t('cat.merge')}</button>
            </div>
          </div>
        ))}
      </div>

      {addOpen && (
        <Modal
          title={t('cat.add')}
          actions={
            <>
              <button className="btn btn-ghost" onClick={() => setAddOpen(false)}>
                {t('common.cancel')}
              </button>
              <button className="btn btn-primary" onClick={doAdd}>
                {t('common.add')}
              </button>
            </>
          }
        >
          <div className="field">
            <label>{t('cat.name')}</label>
            <input autoFocus value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="field">
            <label>{t('cat.icon')}</label>
            <div className="emoji-pick">
              {CATEGORY_EMOJIS.map((e) => (
                <button key={e} className={icon === e ? 'selected' : ''} onClick={() => setIcon(e)}>
                  {e}
                </button>
              ))}
            </div>
          </div>
          <div className="field">
            <label>{t('cat.color')}</label>
            <div className="color-pick">
              {CATEGORY_COLORS.map((c) => (
                <button key={c} className={color === c ? 'selected' : ''} style={{ background: c }} onClick={() => setColor(c)} aria-label={c} />
              ))}
            </div>
          </div>
        </Modal>
      )}

      {rename && (
        <Modal
          title={t('cat.rename')}
          actions={
            <>
              <button className="btn btn-ghost" onClick={() => setRename(null)}>
                {t('common.cancel')}
              </button>
              <button
                className="btn btn-primary"
                onClick={() => {
                  if (renameVal.trim()) store.renameCategory(rename.id, renameVal.trim())
                  setRename(null)
                }}
              >
                {t('common.save')}
              </button>
            </>
          }
        >
          <div className="field">
            <input autoFocus value={renameVal} onChange={(e) => setRenameVal(e.target.value)} />
          </div>
        </Modal>
      )}

      {mergeFrom && !mergeTo && (
        <Sheet title={t('cat.mergeFrom', { from: mergeFrom.name })} onClose={() => setMergeFrom(null)} className="list-pick-sheet">
          {sorted
            .filter((c) => c.id !== mergeFrom.id)
            .map((c) => (
              <button
                className="opt"
                key={c.id}
                onClick={() => setMergeTo(c)}
              >
                <span className="icon" style={{ width: 30, height: 30, borderRadius: 9, display: 'flex', alignItems: 'center', justifyContent: 'center', background: `${c.color}1f` }}>
                  {c.icon}
                </span>
                <span>{c.name}</span>
                <span style={{ color: 'var(--text-3)', fontSize: 12 }}>{t('cat.usedCount', { n: counts.get(c.id) ?? 0 })}</span>
              </button>
            ))}
        </Sheet>
      )}

      {mergeFrom && mergeTo && (
        <Modal
          title={t('cat.merge')}
          actions={
            <>
              <button className="btn btn-ghost" onClick={() => setMergeTo(null)}>
                {t('common.back')}
              </button>
              <button className="btn btn-danger" onClick={doMerge}>
                {t('common.confirm')}
              </button>
            </>
          }
        >
          {t('cat.mergeConfirm', { from: mergeFrom.name, to: mergeTo.name, n: counts.get(mergeFrom.id) ?? 0 })}
        </Modal>
      )}
    </div>
  )
}

/* ================= subscriptions / recurrings ================= */

function SubsScreen({ onBack }: { onBack: () => void }) {
  const db = useDb()
  const t = useT()
  const [managing, setManaging] = useState<Recurring | null>(null)

  const monthlyTotal = db.recurrings.filter((r) => !r.paused).reduce((s, r) => s + store.recurringMonthlyCents(r), 0)
  const fmt = (c: number) => formatAmount(c, db.settings.currency, db.settings.lang)

  const dueLabel = (r: Recurring) => {
    const days = untilStr(r.nextDue)
    if (r.paused) return t('sub.paused')
    if (days <= 0) return t('sub.dueToday')
    if (days === 1) return t('sub.dueTomorrow')
    return t('sub.nextDue', { n: days })
  }

  return (
    <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="section-head">
        <button className="a" onClick={onBack}>
          ‹ {t('common.back')}
        </button>
        <span className="t">{t('sub.title')}</span>
        <span />
      </div>

      {db.recurrings.length > 0 && (
        <div className="card card--pad-s">
          <div className="muted" style={{ fontSize: 12.5, fontWeight: 600 }}>{t('sub.monthlyTotal')}</div>
          <div style={{ fontSize: 24, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{fmt(monthlyTotal)}</div>
        </div>
      )}

      {db.recurrings.length === 0 ? (
        <div className="card empty">
          <div className="big">🔁</div>
          <div className="title">{t('sub.empty')}</div>
          <div>{t('sub.emptySub')}</div>
        </div>
      ) : (
        <div className="card" style={{ padding: '2px 16px' }}>
          {db.recurrings.map((r) => {
            const cat = store.categoryById(db.categories, r.categoryId)
            return (
              <button key={r.id} className="cat-manage-row" onClick={() => setManaging(r)} style={{ width: '100%', textAlign: 'left', opacity: r.paused ? 0.55 : 1 }}>
                <span className="icon" style={{ background: `${cat.color}1f` }}>{cat.icon}</span>
                <div className="mid">
                  <div className="nm" style={{ fontSize: 15 }}>{r.note?.trim() || cat.name}</div>
                  <div className="ds">
                    {t(`entry.repeat.${r.period}`)} · {dueLabel(r)}
                  </div>
                </div>
                <span className="amt" style={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                  {fmt(store.recurringMonthlyCents(r))}/mo
                </span>
              </button>
            )
          })}
        </div>
      )}

      {managing && (
        <Modal
          title={managing.note?.trim() || store.categoryById(db.categories, managing.categoryId).name}
          actions={
            <>
              <button className="btn btn-ghost" onClick={() => setManaging(null)}>
                {t('common.cancel')}
              </button>
              <button
                className="btn btn-danger"
                onClick={() => {
                  store.deleteRecurring(managing.id)
                  setManaging(null)
                  showToast({ message: t('sub.deleted') })
                }}
              >
                {t('common.delete')}
              </button>
            </>
          }
        >
          <p style={{ margin: '0 0 12px' }}>
            {fmt(managing.amount)} · {t(`entry.repeat.${managing.period}`)} · {dueLabel(managing)}
          </p>
          <button
            className="btn btn-ghost"
            style={{ width: '100%' }}
            onClick={() => {
              store.setRecurringPaused(managing.id, !managing.paused)
              setManaging(null)
            }}
          >
            {managing.paused ? t('sub.resume') : t('sub.pause')}
          </button>
        </Modal>
      )}
    </div>
  )
}

/* ================= accounts ================= */

function AccountsScreen({ onBack }: { onBack: () => void }) {
  const db = useDb()
  const t = useT()
  const lang = db.settings.lang
  const [addOpen, setAddOpen] = useState(false)
  const [name, setName] = useState('')
  const [kind, setKind] = useState<Account['kind']>('wallet')
  const [renaming, setRenaming] = useState<Account | null>(null)
  const [renameVal, setRenameVal] = useState('')
  const [deleting, setDeleting] = useState<Account | null>(null)
  const [balancing, setBalancing] = useState<Account | null>(null)
  const [startBal, setStartBal] = useState('')
  const [checkBal, setCheckBal] = useState('')

  function doAdd() {
    if (!name.trim()) return
    store.addAccount(name.trim(), kind)
    setAddOpen(false)
    setName('')
    showToast({ message: t('acc.add') + ' ✓' })
  }

  const kindLabel = (k: Account['kind']) => t(`acc.kind.${k}`)
  const fmt = (c: number) => formatAmount(c, db.settings.currency, lang)

  return (
    <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="section-head">
        <button className="a" onClick={onBack}>
          ‹ {t('common.back')}
        </button>
        <span className="t">{t('acc.title')}</span>
        <button className="a" onClick={() => setAddOpen(true)}>
          + {t('acc.add')}
        </button>
      </div>

      <div className="card" style={{ padding: '2px 16px' }}>
        {db.accounts.map((a) => {
          const hasBalance = a.startingBalance != null
          const computed = store.accountBalanceCents(a, db.entries)
          const mismatch = a.balanceCheck != null && hasBalance && a.balanceCheck !== computed
          return (
            <div key={a.id} className="cat-manage-row">
              <span className="icon" style={{ background: 'var(--surface-2)' }}>
                {a.kind === 'cash' ? '💵' : a.kind === 'card' ? '💳' : '📱'}
              </span>
              <div className="mid">
                <div className="nm" style={{ fontSize: 15 }}>{a.name}</div>
                <div className="ds">
                  {kindLabel(a.kind)}
                  {hasBalance && ` · ${t('acc.balance')}: ${fmt(computed)}`}
                  {mismatch && (
                    <span style={{ color: 'var(--warn)' }}> · {t('acc.balanceMismatch', { real: fmt(a.balanceCheck!) })}</span>
                  )}
                </div>
              </div>
              <div className="acts">
                <button
                  onClick={() => {
                    setBalancing(a)
                    setStartBal(a.startingBalance != null ? String(a.startingBalance / 100) : '')
                    setCheckBal(a.balanceCheck != null ? String(a.balanceCheck / 100) : '')
                  }}
                >
                  {t('acc.balanceSet')}
                </button>
                <button
                  onClick={() => {
                    setRenaming(a)
                    setRenameVal(a.name)
                  }}
                >
                  {t('cat.rename')}
                </button>
                <button onClick={() => setDeleting(a)} style={{ color: 'var(--danger)' }}>
                  {t('common.delete')}
                </button>
              </div>
            </div>
          )
        })}
      </div>

      {addOpen && (
        <Modal
          title={t('acc.add')}
          actions={
            <>
              <button className="btn btn-ghost" onClick={() => setAddOpen(false)}>
                {t('common.cancel')}
              </button>
              <button className="btn btn-primary" onClick={doAdd}>
                {t('common.add')}
              </button>
            </>
          }
        >
          <div className="field">
            <label>{t('acc.name')}</label>
            <input autoFocus value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="field">
            <label>{t('acc.kind')}</label>
            <div className="seg">
              {(['cash', 'wallet', 'card'] as const).map((k) => (
                <button key={k} className={kind === k ? 'active' : ''} onClick={() => setKind(k)}>
                  {kindLabel(k)}
                </button>
              ))}
            </div>
          </div>
        </Modal>
      )}

      {renaming && (
        <Modal
          title={t('cat.rename')}
          actions={
            <>
              <button className="btn btn-ghost" onClick={() => setRenaming(null)}>
                {t('common.cancel')}
              </button>
              <button
                className="btn btn-primary"
                onClick={() => {
                  if (renameVal.trim()) store.renameAccount(renaming.id, renameVal.trim())
                  setRenaming(null)
                }}
              >
                {t('common.save')}
              </button>
            </>
          }
        >
          <div className="field">
            <input autoFocus value={renameVal} onChange={(e) => setRenameVal(e.target.value)} />
          </div>
        </Modal>
      )}

      {deleting && (
        <Modal
          title={t('common.delete')}
          actions={
            <>
              <button className="btn btn-ghost" onClick={() => setDeleting(null)}>
                {t('common.cancel')}
              </button>
              <button
                className="btn btn-danger"
                onClick={() => {
                  store.deleteAccount(deleting.id)
                  setDeleting(null)
                }}
              >
                {t('common.delete')}
              </button>
            </>
          }
        >
          {t('acc.deleteConfirm', { name: deleting.name })}
        </Modal>
      )}

      {balancing && (
        <Modal
          title={t('acc.balanceSet')}
          actions={
            <>
              <button className="btn btn-ghost" onClick={() => setBalancing(null)}>
                {t('common.cancel')}
              </button>
              <button
                className="btn btn-primary"
                onClick={() => {
                  const parse = (v: string) => {
                    const f = parseFloat(v)
                    return Number.isFinite(f) ? Math.round(f * 100) : undefined
                  }
                  store.setAccountBalance(balancing.id, {
                    startingBalance: parse(startBal),
                    balanceCheck: parse(checkBal),
                  })
                  setBalancing(null)
                  showToast({ message: t('acc.balanceSet') + ' ✓' })
                }}
              >
                {t('common.save')}
              </button>
            </>
          }
        >
          <div className="field">
            <label>{t('acc.balanceStart')}</label>
            <input type="number" inputMode="decimal" value={startBal} onChange={(e) => setStartBal(e.target.value)} />
            <div className="hint">{t('acc.balanceStartHint')}</div>
          </div>
          <div className="field">
            <label>{t('acc.balanceCheck')}</label>
            <input type="number" inputMode="decimal" value={checkBal} onChange={(e) => setCheckBal(e.target.value)} />
            <div className="hint">{t('acc.balanceCheckHint')}</div>
          </div>
        </Modal>
      )}
    </div>
  )
}
