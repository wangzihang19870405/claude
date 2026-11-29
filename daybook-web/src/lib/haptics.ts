import { getDb } from '../store/db'

export function haptic(pattern: number | number[] = 10) {
  try {
    if (getDb().settings.haptics && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(pattern)
    }
  } catch {
    // haptics are best-effort
  }
}
