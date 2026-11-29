import { useSyncExternalStore, useCallback } from 'react'

export interface ToastOptions {
  message: string
  actionLabel?: string
  onAction?: () => void
  tone?: 'default' | 'warn'
  /** ms; PRD FR-1.5 undo window = 5s */
  duration?: number
}

interface ToastState {
  id: number
  message: string
  actionLabel?: string
  onAction?: () => void
  tone: 'default' | 'warn'
}

let current: ToastState | null = null
let nextId = 1
let timer: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()

function emit() {
  listeners.forEach((fn) => fn())
}

export function showToast(opts: ToastOptions) {
  current = {
    id: nextId++,
    message: opts.message,
    actionLabel: opts.actionLabel,
    onAction: opts.onAction,
    tone: opts.tone ?? 'default',
  }
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => {
    current = null
    emit()
  }, opts.duration ?? 5000)
  emit()
}

export function dismissToast() {
  current = null
  if (timer) clearTimeout(timer)
  emit()
}

export function ToastHost() {
  const toast = useSyncExternalStore(
    (fn) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    () => current
  )

  const onAction = useCallback(() => {
    toast?.onAction?.()
    dismissToast()
  }, [toast])

  if (!toast) return null
  return (
    <div className={`toast ${toast.tone === 'warn' ? 'warn' : ''}`} key={toast.id} role="status">
      <span className="msg">{toast.message}</span>
      {toast.actionLabel && (
        <button className="act" onClick={onAction}>
          {toast.actionLabel}
        </button>
      )}
    </div>
  )
}
