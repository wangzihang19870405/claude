import type { ReactNode } from 'react'
import { useEffect } from 'react'

interface SheetProps {
  title?: string
  onClose: () => void
  children: ReactNode
  className?: string
  closeLabel?: string
}

export function Sheet({ title, onClose, children, className, closeLabel = '✕' }: SheetProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [onClose])

  return (
    <>
      <div className="sheet-backdrop" onClick={onClose} />
      <div className={`sheet ${className ?? ''}`} role="dialog" aria-label={title}>
        <div className="grab" />
        {title !== undefined && (
          <div className="head">
            <span className="title">{title}</span>
            <button className="x" onClick={onClose} aria-label="close">
              {closeLabel}
            </button>
          </div>
        )}
        <div className="body">{children}</div>
      </div>
    </>
  )
}
