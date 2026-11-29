import { formatAmount } from '../lib/money'
import { weekdayShort, dayKey } from '../lib/dates'
import { useDb } from '../store/db'
import { useT } from '../i18n'

export function WeekBars({ totals }: { totals: { key: string; cents: number }[] }) {
  const db = useDb()
  const t = useT()
  const max = Math.max(1, ...totals.map((x) => x.cents))
  const todayKey = dayKey(new Date())
  return (
    <div className="week" aria-label={t('home.weekTrend')}>
      {totals.map((x) => {
        const isToday = x.key === todayKey
        const h = x.cents === 0 ? 0 : Math.max(8, (x.cents / max) * 100)
        return (
          <div key={x.key} className={`col ${isToday ? 'today' : ''}`}>
            <span className="amt">{x.cents > 0 ? formatAmount(x.cents, db.settings.currency, db.settings.lang).replace(/^¥/, '') : ''}</span>
            <div className="stick">
              <div className="v" style={{ height: `${h}%` }} />
            </div>
            <span className="lbl">{weekdayShort(x.key, db.settings.lang)}</span>
          </div>
        )
      })}
    </div>
  )
}
