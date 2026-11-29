import type { ReactNode } from 'react'

interface ModalProps {
  title?: string
  children: ReactNode
  actions: ReactNode
}

export function Modal({ title, children, actions }: ModalProps) {
  return (
    <div className="modal-backdrop" onClick={(e) => e.stopPropagation()}>
      <div className="modal" role="alertdialog" aria-label={title}>
        {title && <div className="m-title">{title}</div>}
        <div className="m-body">{children}</div>
        <div className="m-actions">{actions}</div>
      </div>
    </div>
  )
}
