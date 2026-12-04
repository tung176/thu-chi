// Bảng thao tác dùng chung: hiện giữa màn hình khi giữ một dòng.
import type { ReactNode } from 'react'

export interface MenuAction {
  label: string
  onClick: () => void
  /** Chữ xám, dùng cho Hủy và các việc phụ. */
  muted?: boolean
}

interface Props {
  title: string
  subtitle?: string
  actions: MenuAction[]
  onClose: () => void
  children?: ReactNode
}

export function ActionMenu({ title, subtitle, actions, onClose, children }: Props) {
  return (
    <div className="pop-back" onClick={onClose}>
      <div className="pop" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="pop-head">
          <div>{title}</div>
          {subtitle && <div className="muted di-sub">{subtitle}</div>}
        </div>
        {children}
        {actions.map((a) => (
          <button key={a.label} className={`pop-item${a.muted ? ' muted' : ''}`} onClick={a.onClick}>
            {a.label}
          </button>
        ))}
      </div>
    </div>
  )
}
