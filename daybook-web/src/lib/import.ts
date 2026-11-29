import type { Category, Account } from '../types'

export type BillKind = 'alipay' | 'wechat' | 'generic'

export interface ImportRow {
  occurredAt: string // "YYYY-MM-DDTHH:MM"
  amount: number // cents
  note: string
  billCategory?: string
  accountName?: string
}

/** minimal CSV/TSV reader with quoted-field support (RFC-4180 subset) */
export function parseCsvTable(text: string): string[][] {
  const clean = text.replace(/^﻿/, '')
  const firstLine = clean.split(/\r?\n/, 1)[0] ?? ''
  const delim =
    (firstLine.match(/,/g) ?? []).length >= (firstLine.match(/\t/g) ?? []).length ? ',' : '\t'
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i]
    if (quoted) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"'
          i++
        } else quoted = false
      } else field += ch
    } else if (ch === '"') {
      quoted = true
    } else if (ch === delim) {
      row.push(field.trim())
      field = ''
    } else if (ch === '\n') {
      row.push(field.trim())
      field = ''
      if (row.some((c) => c !== '')) rows.push(row)
      row = []
    } else if (ch !== '\r') {
      field += ch
    }
  }
  row.push(field.trim())
  if (row.some((c) => c !== '')) rows.push(row)
  return rows
}

/** find the header row index + column index of each named column (header contains keyword) */
function findHeader(rows: string[][], keywords: string[]): { headerRow: number; col: number } | null {
  for (let r = 0; r < Math.min(rows.length, 40); r++) {
    for (let c = 0; c < rows[r].length; c++) {
      const cell = rows[r][c]
      if (keywords.some((k) => cell.includes(k))) return { headerRow: r, col: c }
    }
  }
  return null
}

export function detectBillKind(rows: string[][]): BillKind {
  const flat = rows
    .slice(0, 40)
    .flatMap((r) => r)
    .join('\n')
  if (flat.includes('支付宝') || (flat.includes('交易分类') && flat.includes('收/付款方式'))) return 'alipay'
  if (flat.includes('微信支付') || (flat.includes('交易类型') && flat.includes('支付方式'))) return 'wechat'
  return 'generic'
}

/** "¥32.00" / "1,234.56" / "32.00" -> cents; null when unparsable */
export function parseBillAmount(raw: string): number | null {
  const m = raw.replace(/[¥￥$,\s]/g, '').match(/^-?\d+(?:\.\d{1,2})?$/)
  if (!m) return null
  const v = Math.round(parseFloat(m[0]) * 100)
  return Math.abs(v) || null
}

/** "2026-11-15 12:30:05" | "2026/11/15 12:30" -> "2026-11-15T12:30" */
export function parseBillDate(raw: string): string | null {
  const m = raw.trim().match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?/)
  if (!m) return null
  const [, y, mo, d, hh, mm] = m
  const p = (s: string | undefined, len = 2) => (s ?? '0').padStart(len, '0')
  return `${y}-${p(mo)}-${p(d)}T${hh ? p(hh) : '12'}:${mm ?? '00'}`
}

const ALIPAY_REJECT_STATUS = /退款|失败|关闭/

/** Alipay bill: header 交易时间,交易分类,交易对方,商品说明,收/支,金额,收/付款方式,当前状态,… */
export function parseAlipay(rows: string[][]): ImportRow[] {
  const date = findHeader(rows, ['交易时间'])
  const amount = findHeader(rows, ['金额'])
  if (!date || !amount) return []
  const kind = findHeader(rows, ['交易分类'])
  const merchant = findHeader(rows, ['交易对方'])
  const item = findHeader(rows, ['商品说明'])
  const dir = findHeader(rows, ['收/支'])
  const account = findHeader(rows, ['收/付款方式', '付款方式'])
  const status = findHeader(rows, ['当前状态', '交易状态'])
  const start = (date.headerRow ?? 0) + 1
  const out: ImportRow[] = []
  for (let r = start; r < rows.length; r++) {
    const row = rows[r]
    const direction = dir ? row[dir.col] : ''
    if (direction !== '支出') continue
    if (status && ALIPAY_REJECT_STATUS.test(row[status.col] ?? '')) continue
    const occurredAt = parseBillDate(row[date.col] ?? '')
    const cents = parseBillAmount(row[amount.col] ?? '')
    if (!occurredAt || !cents) continue
    const parts = [merchant ? row[merchant.col] : '', item ? row[item.col] : ''].filter(Boolean)
    out.push({
      occurredAt,
      amount: cents,
      note: parts.join(' · ').slice(0, 60),
      billCategory: kind ? row[kind.col] : undefined,
      accountName: account ? row[account.col] : undefined,
    })
  }
  return out
}

const WECHAT_REJECT_STATUS = /退款|已全额退款|失败/

/** WeChat bill: header 交易时间,交易类型,交易对方,商品,收/支,金额(元),支付方式,当前状态,… */
export function parseWechat(rows: string[][]): ImportRow[] {
  const date = findHeader(rows, ['交易时间'])
  const amount = findHeader(rows, ['金额'])
  if (!date || !amount) return []
  const merchant = findHeader(rows, ['交易对方'])
  const item = findHeader(rows, ['商品'])
  const dir = findHeader(rows, ['收/支'])
  const account = findHeader(rows, ['支付方式'])
  const status = findHeader(rows, ['当前状态', '交易状态'])
  const start = (date.headerRow ?? 0) + 1
  const out: ImportRow[] = []
  for (let r = start; r < rows.length; r++) {
    const row = rows[r]
    const direction = dir ? row[dir.col] : ''
    if (direction !== '支出') continue
    if (status && WECHAT_REJECT_STATUS.test(row[status.col] ?? '')) continue
    const occurredAt = parseBillDate(row[date.col] ?? '')
    const cents = parseBillAmount(row[amount.col] ?? '')
    if (!occurredAt || !cents) continue
    const parts = [merchant ? row[merchant.col] : '', item ? row[item.col] : ''].filter(Boolean)
    out.push({
      occurredAt,
      amount: cents,
      note: parts.join(' · ').slice(0, 60),
      accountName: account ? row[account.col] : undefined,
    })
  }
  return out
}

/* ---------- category / account guessing ---------- */

const CAT_RULES: [RegExp, string][] = [
  [/奶茶|咖啡|咖啡|茶饮|喜茶|瑞幸|星巴克|蜜雪/, 'cat_drink'],
  [/外卖|饿了么|美团|肯德基|麦当劳|汉堡|披萨|炸鸡/, 'cat_takeout'],
  [/餐饮|饮食|餐|食品|饭|面|烧烤|火锅|小吃|烘焙|面包|蛋糕/, 'cat_food'],
  [/生鲜|水果|超市|便利|菜市场|蔬菜|盒马|叮咚/, 'cat_grocery'],
  [/交通|出行|打车|滴滴|出租|地铁|公交|加油|加油|铁路|机票|航空|火车|停车|共享单车/, 'cat_transit'],
  [/服饰|装扮|购物|美妆|数码|电器|家居|装修|母婴|宠物/, 'cat_shopping'],
  [/日用|百货|美容|美发|洗衣|清洁|文具/, 'cat_daily'],
  [/居住|住房|水电|物业|房租|燃气|电费|水费|宽带|生活缴费/, 'cat_home'],
  [/通讯|物流|话费|流量|快递|运费|移动|联通|电信/, 'cat_telco'],
  [/娱乐|休闲|文化|电影|游戏|视频|音乐|健身|运动|旅游|旅行|酒店|民宿|景点/, 'cat_fun'],
  [/医疗|健康|医院|药|诊所|体检|挂号/, 'cat_health'],
  [/人情|公益|礼物|红包|礼金|捐赠|慈善/, 'cat_gift'],
  [/学习|进修|教育|培训|书籍|课程/, 'cat_daily'],
]

/** guess one of the 14 default categories from bill category text + note keywords (FR-2 spirit) */
export function guessCategoryId(billCategory: string | undefined, note: string, categories: Category[]): string {
  const hay = `${billCategory ?? ''} ${note}`
  for (const [re, id] of CAT_RULES) if (re.test(hay)) {
    if (categories.some((c) => c.id === id)) return id
  }
  return categories.find((c) => c.id === 'cat_other')?.id ?? categories[0]?.id ?? 'cat_other'
}

const ACCOUNT_RULES: [RegExp, string][] = [
  [/微信|零钱/, 'acc_wechat'],
  [/支付宝|余额|花呗/, 'acc_alipay'],
  [/现金/, 'acc_cash'],
]

/** map a bill's 支付方式 text onto a known account when possible */
export function guessAccountId(payMethod: string | undefined, accounts: Account[]): string | undefined {
  if (!payMethod) return undefined
  for (const [re, id] of ACCOUNT_RULES) if (re.test(payMethod)) {
    const acc = accounts.find((a) => a.id === id)
    if (acc) return acc.id
  }
  const card = accounts.find((a) => a.kind === 'card')
  if (/储蓄|信用|银行|卡/.test(payMethod) && card) return card.id
  return undefined
}

/* ---------- generic CSV with column mapping (FR-9.4) ---------- */

export interface ColumnMapping {
  dateCol: number
  timeCol?: number
  amountCol: number
  noteCol?: number
  categoryCol?: number
  accountCol?: number
}

/** auto-suggest a mapping from the first header-looking row */
export function guessMapping(rows: string[][]): ColumnMapping | null {
  const head = rows[0]
  if (!head) return null
  const find = (keys: string[]) => {
    const idx = head.findIndex((c) => keys.some((k) => c.toLowerCase().includes(k.toLowerCase())))
    return idx >= 0 ? idx : undefined
  }
  const dateCol = find(['日期', '时间', 'date', 'time'])
  const amountCol = find(['金额', 'amount'])
  if (dateCol == null || amountCol == null) return null
  return {
    dateCol,
    timeCol: find(['time', '时间']) === dateCol ? undefined : find(['time', '时间']),
    amountCol,
    noteCol: find(['备注', '商品', '说明', 'note', 'merchant', '商户']),
    categoryCol: find(['分类', 'category']),
    accountCol: find(['账户', '支付方式', 'account']),
  }
}

export function parseGeneric(rows: string[][], mapping: ColumnMapping, headerRow = 0): ImportRow[] {
  const out: ImportRow[] = []
  for (let r = headerRow + 1; r < rows.length; r++) {
    const row = rows[r]
    if (!row) continue
    const dateRaw = `${row[mapping.dateCol] ?? ''} ${mapping.timeCol != null ? row[mapping.timeCol] ?? '' : ''}`
    const occurredAt = parseBillDate(dateRaw.trim())
    const cents = parseBillAmount(row[mapping.amountCol] ?? '')
    if (!occurredAt || !cents) continue
    out.push({
      occurredAt,
      amount: cents,
      note: (mapping.noteCol != null ? row[mapping.noteCol] ?? '' : '').slice(0, 60),
      billCategory: mapping.categoryCol != null ? row[mapping.categoryCol] : undefined,
      accountName: mapping.accountCol != null ? row[mapping.accountCol] : undefined,
    })
  }
  return out
}
