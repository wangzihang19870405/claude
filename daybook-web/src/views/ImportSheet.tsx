import { useRef, useState } from 'react'
import type { Category, Account } from '../types'
import { useDb, importEntries } from '../store/db'
import { useT } from '../i18n'
import { Sheet } from '../components/Sheet'
import { showToast } from '../components/toast'
import { formatAmount } from '../lib/money'
import {
  parseCsvTable,
  detectBillKind,
  parseAlipay,
  parseWechat,
  parseGeneric,
  guessCategoryId,
  guessAccountId,
  guessMapping,
  type BillKind,
  type ImportRow,
  type ColumnMapping,
} from '../lib/import'

interface Draft {
  kind: BillKind
  rows: ImportRow[]
  table: string[][]
  mapping: ColumnMapping | null
  fileName: string
}

export function ImportSheet({ onClose }: { onClose: () => void }) {
  const db = useDb()
  const t = useT()
  const fileRef = useRef<HTMLInputElement>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [err, setErr] = useState('')

  function pick(file: File) {
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const table = parseCsvTable(String(reader.result))
        if (table.length < 2) throw new Error('empty')
        const kind = detectBillKind(table)
        const rows = kind === 'alipay' ? parseAlipay(table) : kind === 'wechat' ? parseWechat(table) : []
        if (kind !== 'generic' && !rows.length) throw new Error('no rows')
        setDraft({ kind, rows, table, mapping: guessMapping(table), fileName: file.name })
        setErr('')
      } catch {
        setErr(t('import.parseError'))
      }
    }
    reader.readAsText(file, 'utf-8')
  }

  const toInputs = (rows: ImportRow[]) =>
    rows.map((r) => ({
      amount: r.amount,
      currency: db.settings.currency,
      categoryId: guessCategoryId(r.billCategory, r.note, db.categories as Category[]),
      accountId: guessAccountId(r.accountName, db.accounts as Account[]),
      note: r.note || r.billCategory || undefined,
      occurredAt: r.occurredAt,
    }))

  function doImport() {
    if (!draft) return
    const rows =
      draft.kind === 'generic'
        ? draft.mapping
          ? parseGeneric(draft.table, draft.mapping)
          : []
        : draft.rows
    const res = importEntries(toInputs(rows))
    showToast({
      message: t('import.done', { added: res.added, skipped: res.skipped }),
      duration: 6000,
    })
    onClose()
  }

  // generic: re-parse live as the user adjusts column mapping
  const previewRows: ImportRow[] =
    draft?.kind === 'generic' && draft.mapping ? parseGeneric(draft.table, draft.mapping) : (draft?.rows ?? [])
  const previewTotal = previewRows.reduce((s, r) => s + r.amount, 0)
  const fmt = (c: number) => formatAmount(c, db.settings.currency, db.settings.lang)

  const colOptions = draft?.table[0]?.map((c, i) => ({ i, label: c || `#${i + 1}` })) ?? []

  function MapSelect({ label, value, onChange }: { label: string; value: number | undefined; onChange: (v: number | undefined) => void }) {
    return (
      <label className="map-row">
        <span className="nm">{label}</span>
        <select
          value={value ?? -1}
          onChange={(e) => onChange(e.target.value === '-1' ? undefined : Number(e.target.value))}
        >
          <option value={-1}>{t('common.none')}</option>
          {colOptions.map((c) => (
            <option key={c.i} value={c.i}>
              {c.label}
            </option>
          ))}
        </select>
      </label>
    )
  }

  return (
    <Sheet title={t('import.title')} onClose={onClose}>
      <input
        ref={fileRef}
        type="file"
        accept=".csv,.txt,text/csv"
        style={{ display: 'none' }}
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) pick(f)
          e.target.value = ''
        }}
      />

      {!draft && (
        <>
          <div className="tiny" style={{ margin: '0 2px 10px' }}>{t('import.hint')}</div>
          <button className="btn btn-primary" onClick={() => fileRef.current?.click()}>
            {t('import.pickFile')}
          </button>
          {err && <div className="muted" style={{ color: 'var(--danger)', marginTop: 8 }}>{err}</div>}
          <div className="import-kinds">
            <div className="ik">🅰️ {t('import.kind.alipay')}</div>
            <div className="ik">🅦 {t('import.kind.wechat')}</div>
            <div className="ik">📄 {t('import.kind.generic')}</div>
          </div>
        </>
      )}

      {draft && (
        <>
          <div className="import-summary">
            <div className="row">
              <span className="nm">
                {draft.kind === 'alipay' ? t('import.kind.alipay') : draft.kind === 'wechat' ? t('import.kind.wechat') : t('import.kind.generic')}
              </span>
              <span className="val">{draft.fileName}</span>
            </div>
            <div className="row">
              <span className="nm">{t('import.rows')}</span>
              <span className="val">{previewRows.length}</span>
            </div>
            <div className="row">
              <span className="nm">{t('import.total')}</span>
              <span className="val" style={{ fontWeight: 700 }}>{fmt(previewTotal)}</span>
            </div>
          </div>

          {draft.kind === 'generic' && (
            <div className="map-block">
              <div className="muted" style={{ fontWeight: 600, fontSize: 12.5, margin: '4px 0 8px' }}>
                {t('import.mapping')}
              </div>
              {draft.mapping ? (
                <>
                  <MapSelect label={t('import.col.date')} value={draft.mapping.dateCol} onChange={(v) => setDraft((d) => (d && d.mapping ? { ...d, mapping: { ...d.mapping, dateCol: v ?? 0 } } : d))} />
                  <MapSelect label={t('import.col.time')} value={draft.mapping.timeCol} onChange={(v) => setDraft((d) => (d && d.mapping ? { ...d, mapping: { ...d.mapping, timeCol: v } } : d))} />
                  <MapSelect label={t('import.col.amount')} value={draft.mapping.amountCol} onChange={(v) => setDraft((d) => (d && d.mapping ? { ...d, mapping: { ...d.mapping, amountCol: v ?? 0 } } : d))} />
                  <MapSelect label={t('import.col.note')} value={draft.mapping.noteCol} onChange={(v) => setDraft((d) => (d && d.mapping ? { ...d, mapping: { ...d.mapping, noteCol: v } } : d))} />
                  <MapSelect label={t('import.col.category')} value={draft.mapping.categoryCol} onChange={(v) => setDraft((d) => (d && d.mapping ? { ...d, mapping: { ...d.mapping, categoryCol: v } } : d))} />
                  <MapSelect label={t('import.col.account')} value={draft.mapping.accountCol} onChange={(v) => setDraft((d) => (d && d.mapping ? { ...d, mapping: { ...d.mapping, accountCol: v } } : d))} />
                </>
              ) : (
                <div className="muted" style={{ color: 'var(--danger)' }}>{t('import.mappingMissing')}</div>
              )}
            </div>
          )}

          {previewRows.length > 0 && (
            <div className="import-preview">
              <div className="muted" style={{ fontWeight: 600, fontSize: 12.5, margin: '4px 0 6px' }}>
                {t('import.preview')}
              </div>
              {previewRows.slice(0, 5).map((r, i) => (
                <div key={i} className="li">
                  <span className="nm" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {r.occurredAt.slice(5, 10)} {r.note || r.billCategory}
                  </span>
                  <span className="amt">{fmt(r.amount)}</span>
                </div>
              ))}
              {previewRows.length > 5 && <div className="tiny">… {t('import.moreRows', { n: previewRows.length - 5 })}</div>}
            </div>
          )}

          <div className="tiny" style={{ margin: '8px 2px' }}>{t('import.dedupHint')}</div>

          <div className="btn-row" style={{ marginTop: 10 }}>
            <button className="btn btn-ghost" onClick={() => setDraft(null)}>
              {t('common.back')}
            </button>
            <button className="btn btn-primary" disabled={!previewRows.length} onClick={doImport}>
              {t('import.confirm', { n: previewRows.length })}
            </button>
          </div>
        </>
      )}
    </Sheet>
  )
}
