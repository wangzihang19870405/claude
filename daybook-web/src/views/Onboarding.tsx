import { useState } from 'react'
import { useDb, updateSettings } from '../store/db'
import { useT } from '../i18n'
import { CURRENCIES } from '../store/seeds'

interface Props {
  onFinish: (openEntry: boolean) => void
}

const STEPS = 5

export function Onboarding({ onFinish }: Props) {
  const db = useDb()
  const t = useT()
  const lang = db.settings.lang
  const [step, setStep] = useState(0)
  const [budget, setBudget] = useState('')
  const [reminderAsked, setReminderAsked] = useState(false)

  async function enableReminder() {
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      await Notification.requestPermission()
    }
    updateSettings({ reminderEnabled: true })
    setStep(4)
  }

  const next = () => setStep((s) => Math.min(STEPS - 1, s + 1))
  const skipAll = () => onFinish(false)

  return (
    <div className="onboard">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span className="step-ind">{t('onboarding.step', { n: step + 1, total: STEPS })}</span>
        {step > 0 && step < 4 && (
          <button className="skip" onClick={next}>
            {t('common.skip')}
          </button>
        )}
      </div>

      <div className="hero">
        <div className="logo">🪙</div>

        {step === 0 && (
          <>
            <h1>{t('app.name')}</h1>
            <p>{t('onboarding.done.body')}</p>
            <div className="opts">
              <button className="lang-opt" onClick={() => { updateSettings({ lang: 'zh-CN' }); next() }}>
                <span>🇨🇳</span> 简体中文
              </button>
              <button className="lang-opt" onClick={() => { updateSettings({ lang: 'en' }); next() }}>
                <span>🌍</span> English <small></small>
              </button>
            </div>
          </>
        )}

        {step === 1 && (
          <>
            <h1>{t('onboarding.currency.title')}</h1>
            <p>{t('onboarding.currency.hint')}</p>
            <div className="opts">
              {CURRENCIES.slice(0, 6).map((c) => (
                <button
                  className="cur-opt"
                  key={c.code}
                  onClick={() => { updateSettings({ currency: c.code }); next() }}
                >
                  <span className="sym">{c.symbol}</span>
                  <span>{lang === 'zh-CN' ? c.name : c.nameEn}</span>
                  <span style={{ color: 'var(--text-3)', fontSize: 12 }}>{c.code}</span>
                </button>
              ))}
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <h1>{t('onboarding.budget.title')}</h1>
            <p>{t('onboarding.budget.hint')}</p>
            <div className="field" style={{ maxWidth: 260 }}>
              <input
                type="number"
                inputMode="decimal"
                autoFocus
                placeholder={t('onboarding.budget.placeholder')}
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
              />
              <div className="hint">
                {t('onboarding.budget.unit')}
              </div>
            </div>
            <button
              className="btn btn-primary"
              style={{ maxWidth: 260 }}
              onClick={() => {
                const v = parseFloat(budget)
                updateSettings({ budgetCents: Number.isFinite(v) && v > 0 ? Math.round(v * 100) : null })
                next()
              }}
            >
              {t('common.next')}
            </button>
          </>
        )}

        {step === 3 && !reminderAsked && (
          <>
            <h1>{t('onboarding.reminder.title')}</h1>
            <p>{t('onboarding.reminder.hint')}{typeof Notification !== 'undefined' ? ` · ${t('onboarding.permission.hint')}` : ''}</p>
            <div className="btn-row" style={{ maxWidth: 320 }}>
              <button className="btn btn-ghost" onClick={() => { updateSettings({ reminderEnabled: false }); next() }}>
                {t('onboarding.reminder.later')}
              </button>
              <button className="btn btn-primary" onClick={enableReminder}>
                {t('onboarding.reminder.enable')}
              </button>
            </div>
          </>
        )}

        {step === 4 && (
          <>
            <h1>{t('onboarding.done.title')}</h1>
            <p>{t('onboarding.done.body')}</p>
          </>
        )}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {step < 4 && step > 1 && (
          <button className="btn btn-text" onClick={next}>
            {t('common.skip')}
          </button>
        )}
        {step === 4 && (
          <button
            className="btn btn-primary"
            onClick={() => onFinish(true)}
          >
            {t('onboarding.done.cta')}
          </button>
        )}
        {step === 4 && (
          <button className="btn btn-text" onClick={skipAll}>
            {t('common.skip')}
          </button>
        )}
      </div>
    </div>
  )
}
