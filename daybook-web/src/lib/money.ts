const SYMBOLS: Record<string, string> = {
  CNY: '¥', USD: '$', EUR: '€', JPY: '¥', GBP: '£', HKD: 'HK$', SGD: 'S$', AUD: 'A$',
}

export function currencySymbol(code: string): string {
  return SYMBOLS[code] ?? code
}

/** cents -> major units as a display string. Integers drop decimals (¥12), others keep 2 (¥12.50). */
export function formatAmount(cents: number, currency: string, lang: string): string {
  const abs = Math.abs(cents)
  const sym = currencySymbol(currency)
  const major = abs / 100
  const num = Number.isInteger(major)
    ? new Intl.NumberFormat(lang === 'zh-CN' ? 'zh-CN' : 'en-US', { maximumFractionDigits: 0 }).format(major)
    : new Intl.NumberFormat(lang === 'zh-CN' ? 'zh-CN' : 'en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(major)
  return `${cents < 0 ? '-' : ''}${sym}${num}`
}

/** keypad display: grouping only, keeps raw decimals exactly as typed */
export function formatKeypad(input: string): string {
  if (!input) return ''
  const [int, dec] = input.split('.')
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return input.includes('.') ? `${grouped}.${dec ?? ''}` : grouped
}

/** keypad string -> cents (integer, or null if invalid/zero) */
export function parseAmountInput(input: string): number | null {
  if (!input || input === '.') return null
  const cents = Math.round(parseFloat(input) * 100)
  if (!Number.isFinite(cents) || cents <= 0) return null
  return cents
}

/** keypad input rules: single dot, max 2 decimals, max 7 integer digits */
export function pushKey(input: string, key: string): string {
  if (key === 'back') return input.slice(0, -1)
  if (key === '.') {
    if (input.includes('.')) return input
    return input === '' ? '0.' : input + '.'
  }
  if (/[0-9]/.test(key)) {
    if (input.includes('.')) {
      const dec = input.split('.')[1] ?? ''
      if (dec.length >= 2) return input
      return input + key
    }
    const int = input.replace(/^0+(?=\d)/, '')
    if (int === '0') return key
    if (int.length >= 7) return int
    return int + key
  }
  return input
}
