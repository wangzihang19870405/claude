import { useState, useEffect } from 'react'
import { Keypad } from './Keypad'
import { useT } from '../i18n'
import { haptic } from '../lib/haptics'

interface LockScreenProps {
  /** verify PIN; resolves true/false */
  verify: (pin: string) => Promise<boolean>
  onSuccess: () => void
  mode?: 'unlock' | 'set'
  onSet?: (pin: string) => void
}

function Dots({ len, shake }: { len: number; shake: boolean }) {
  return (
    <div className={`pin-dots ${shake ? 'shake' : ''}`} aria-hidden>
      {[0, 1, 2, 3, 4, 5].slice(0, 6).map((i) => (
        <span key={i} className={`dot ${i < len ? 'filled' : ''}`} />
      ))}
    </div>
  )
}

/** Unlock mode: verify against stored hash; 5 fails -> exponential backoff (PRD §9). */
export function LockScreen({ verify, onSuccess, mode = 'unlock', onSet }: LockScreenProps) {
  const t = useT()
  const [pin, setPin] = useState('')
  const [err, setErr] = useState('')
  const [shake, setShake] = useState(false)
  const [fails, setFails] = useState(0)
  const [lockedUntil, setLockedUntil] = useState(0)
  const [now, setNow] = useState(Date.now())
  const [confirming, setConfirming] = useState<string | null>(null)

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])

  const locked = lockedUntil > now
  const remain = Math.ceil((lockedUntil - now) / 1000)

  useEffect(() => {
    if (pin.length < 4) return
    if (locked) return
    let cancelled = false
    ;(async () => {
      if (mode === 'set') {
        if (confirming === null) {
          const first = pin
          setConfirming(first)
          setPin('')
          setErr(t('lock.set.again'))
          return
        }
        if (pin === confirming) {
          onSet?.(pin)
        } else {
          setConfirming(null)
          setPin('')
          setErr(t('lock.set.mismatch'))
          setShake(true)
          haptic([80, 60, 80])
          setTimeout(() => setShake(false), 450)
        }
        return
      }
      const ok = await verify(pin)
      if (cancelled) return
      if (ok) {
        onSuccess()
      } else {
        const f = fails + 1
        setFails(f)
        setPin('')
        setErr(t('lock.error'))
        setShake(true)
        haptic([80, 60, 80])
        setTimeout(() => setShake(false), 450)
        if (f >= 5) {
          const backoff = Math.min(300, 30 * Math.pow(2, f - 5))
          setLockedUntil(Date.now() + backoff * 1000)
          setFails(0)
        }
      }
    })()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pin])

  const onKey = (key: string) => {
    if (locked) return
    setErr('')
    if (key === 'back') {
      setPin((p) => p.slice(0, -1))
      return
    }
    if (/[0-9]/.test(key) && pin.length < 6) setPin((p) => p + key)
  }

  return (
    <div className="lock">
      <div className="icon">{mode === 'set' ? '🔐' : '🔒'}</div>
      <h2>{mode === 'set' ? t('lock.set.title') : t('app.name')}</h2>
      <div className={`hint ${err ? 'err' : ''}`}>
        {locked ? t('lock.locked', { n: remain }) : mode === 'set' ? (confirming === null ? t('lock.set.hint') : err || t('lock.set.again')) : err || t('lock.title')}
      </div>
      <Dots len={pin.length} shake={shake} />
      <Keypad onKey={onKey} dotEnabled={false} />
    </div>
  )
}
