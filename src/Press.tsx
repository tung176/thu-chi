// Quy ước chung của app: GIỮ một dòng khoảng nửa giây thì hiện bảng thao tác của dòng đó.
// Chạm thường vẫn làm việc như cũ (xem, mở).
import { createElement, useRef, type ElementType, type HTMLAttributes, type PointerEvent, type ReactNode } from 'react'

interface Props extends HTMLAttributes<HTMLElement> {
  as?: ElementType
  onLong: () => void
  children?: ReactNode
}

const HOLD_MS = 500
const MOVE_LIMIT = 10

export function Press({ as = 'div', onLong, children, ...rest }: Props) {
  const timer = useRef<number | null>(null)
  const from = useRef({ x: 0, y: 0 })
  const fired = useRef(false)

  const clear = () => {
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = null
  }

  return createElement(
    as,
    {
      ...rest,
      onPointerDown: (e: PointerEvent) => {
        fired.current = false
        clear()
        from.current = { x: e.clientX, y: e.clientY }
        timer.current = window.setTimeout(() => {
          timer.current = null
          fired.current = true
          onLong()
        }, HOLD_MS)
        rest.onPointerDown?.(e as never)
      },
      onPointerMove: (e: PointerEvent) => {
        if (timer.current !== null && Math.hypot(e.clientX - from.current.x, e.clientY - from.current.y) > MOVE_LIMIT) clear()
      },
      onPointerUp: clear,
      onPointerCancel: clear,
      onPointerLeave: clear,
      onContextMenu: (e: Event) => e.preventDefault(),
      // Sau khi giữ xong, lần "nhả tay" không được tính là một cú chạm.
      onClickCapture: (e: Event) => {
        if (fired.current) {
          fired.current = false
          e.stopPropagation()
          e.preventDefault()
        }
      },
      className: `${rest.className ?? ''} pressable`.trim(),
    },
    children,
  )
}
