// Bảng chọn danh mục: ô tìm nằm trên cùng, chỉ danh sách bên dưới cuộn.
import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { Category } from './types'
import { pathOf } from './lib/entry'
import { normalize } from './lib/match'

interface Props {
  title: string
  sub?: string
  /** Phần thêm dưới tiêu đề, ví dụ nút chọn Chi hay Thu. */
  extra?: ReactNode
  cats: Category[]
  categories: Category[]
  current?: string | null
  closeLabel?: string
  onClose: () => void
  /** Chạm ra ngoài bảng thì đóng. */
  closeOnBackdrop?: boolean
  onPick: (c: Category) => void
}

export function CategorySheet({
  title,
  sub,
  extra,
  cats,
  categories,
  current,
  closeLabel = 'Đóng',
  onClose,
  closeOnBackdrop,
  onPick,
}: Props) {
  const [query, setQuery] = useState('')

  // Khóa trang phía sau để thao tác vuốt không bị nó nhận mất (hay gặp trên iPhone).
  useEffect(() => {
    const main = document.querySelector<HTMLElement>('.main')
    if (!main) return
    const before = main.style.overflow
    main.style.overflow = 'hidden'
    return () => {
      main.style.overflow = before
    }
  }, [])

  // Gõ có dấu hay không dấu đều được; mỗi từ phải có trong tên mục hoặc tên nhóm.
  const words = normalize(query).split(' ').filter(Boolean)
  const shown = cats
    .map((c) => ({ c, path: pathOf(c, categories), all: normalize(fullName(c, categories)) }))
    .filter((x) => words.every((w) => x.all.includes(w)))

  // Gắn thẳng vào body, không nằm trong vùng cuộn của trang.
  return createPortal(
    <div className="backdrop" onClick={closeOnBackdrop ? onClose : undefined}>
      <div className="sheet picker" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <div>
            <div className="sheet-title">{title}</div>
            {sub && <div className="sheet-sub">{sub}</div>}
          </div>
          <button className="close" onClick={onClose} aria-label={closeLabel}>
            ✕
          </button>
        </div>
        <div className="picker-top">
          {extra}
          <label className="picker-search">
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" strokeWidth="2" />
              <path d="M15.5 15.5L21 21" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
            <input
              type="search"
              placeholder="Tìm mục..."
              aria-label="Tìm mục"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              enterKeyHint="search"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              autoComplete="off"
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
              }}
            />
          </label>
        </div>
        <ul className="txn-list">
          {shown.map(({ c, path }) => (
            <li key={c.id} className="pick" onClick={() => onPick(c)}>
              <div className="t-main">{path}</div>
              {current === c.id && <div className="thu">✓</div>}
            </li>
          ))}
          {shown.length === 0 && <li className="muted">Không có mục nào khớp "{query}".</li>}
        </ul>
      </div>
    </div>,
    document.body,
  )
}

/** Tên mục cùng mọi nhóm phía trên, kể cả tầng bị lược bớt khi hiển thị. */
function fullName(c: Category, categories: Category[]): string {
  const names: string[] = []
  let cur: Category | undefined = c
  while (cur) {
    names.push(cur.name)
    const pid: string | null = cur.parentId
    cur = pid ? categories.find((x) => x.id === pid) : undefined
  }
  return names.join(' ')
}
