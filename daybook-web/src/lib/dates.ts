export function dayKey(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function monthKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

export function entryDayKey(iso: string): string {
  return iso.slice(0, 10)
}

export function entryMonthKey(iso: string): string {
  return iso.slice(0, 7)
}

export function daysInMonth(year: number, month0: number): number {
  return new Date(year, month0 + 1, 0).getDate()
}

/** today / yesterday / "11月28日 周六" label for a YYYY-MM-DD key */
export function dayLabel(key: string, t: (k: string, v?: Record<string, string | number>) => string, lang: string): string {
  const today = dayKey(new Date())
  const yesterday = dayKey(new Date(Date.now() - 86400000))
  if (key === today) return t('common.today')
  if (key === yesterday) return t('common.yesterday')
  const [y, m, d] = key.split('-').map(Number)
  const w = new Date(y, m - 1, d).getDay()
  const wd = t('date.weekday.short')[w === 0 ? 6 : w - 1] ?? ''
  if (lang === 'zh-CN') return `${m}月${d}日 周${wd}`
  return `${m}/${d} ${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][w]}`
}

export function todayIsoLocal(): string {
  const d = new Date()
  return localIso(d)
}

/** ISO-like local timestamp "YYYY-MM-DDTHH:MM" (no timezone shifting — PRD §9 anchors to device local date) */
export function localIso(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}

export function dateToIsoLocal(dateStr: string, timeStr = '12:00'): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  const [hh, mm] = timeStr.split(':').map(Number)
  const dt = new Date(y, (m ?? 1) - 1, d ?? 1, hh ?? 12, mm ?? 0)
  return localIso(dt)
}

export function entryTimeLabel(iso: string): string {
  return iso.length >= 16 ? iso.slice(11, 16) : ''
}

export function monthLabel(year: number, month0: number, lang: string): string {
  return lang === 'zh-CN' ? `${year}年${month0 + 1}月` : `${year}/${month0 + 1}`
}

export function daysLeftInMonth(): number {
  const now = new Date()
  return daysInMonth(now.getFullYear(), now.getMonth()) - now.getDate()
}

/** last 7 day keys ending today (oldest first) */
export function last7DayKeys(): string[] {
  const out: string[] = []
  for (let i = 6; i >= 0; i--) out.push(dayKey(new Date(Date.now() - i * 86400000)))
  return out
}

export function weekdayShort(key: string, lang: string): string {
  const [y, m, d] = key.split('-').map(Number)
  const w = new Date(y, m - 1, d).getDay()
  if (lang === 'zh-CN') return '周' + '一二三四五六日'[w === 0 ? 6 : w - 1]
  return ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'][w]
}
