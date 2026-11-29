import type { Lang } from '../types'
import { zh } from './zh'
import { en } from './en'
import { useDb } from '../store/db'

const dicts = { 'zh-CN': zh, en }

export function tr(lang: Lang, key: string, vars?: Record<string, string | number>): string {
  const dict = dicts[lang] as Record<string, string>
  let s = dict[key] ?? (zh as Record<string, string>)[key] ?? key
  if (vars) {
    for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v))
  }
  return s
}

export function useT() {
  const db = useDb()
  return (key: string, vars?: Record<string, string | number>) => tr(db.settings.lang, key, vars)
}
