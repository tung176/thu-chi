// Bảng chọn danh mục: dòng trên cùng nửa tìm mục, nửa thêm mục; chỉ danh sách bên dưới cuộn.
import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { Category, Kind } from './types'
import { isUnnamed } from './lib/business'
import { pathOf, selectable } from './lib/entry'
import { newCategoryName, normalize } from './lib/match'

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
  /** Loại đang chọn: mục mới thêm sẽ thuộc loại này. */
  kind: Kind
  /** Lưu mục mới (và nhóm mới nếu có) rồi chọn luôn mục đó cho khoản đang làm. */
  onCreate: (c: Category, newGroup?: Category) => void
}

/** Mục mới không thuộc nhóm nào: tự thành một dòng lớn. */
const ALONE = 'alone'
/** Tạo nhóm mới cùng mục đầu tiên của nó. */
const NEW_GROUP = 'new'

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
  kind,
  onCreate,
}: Props) {
  const [query, setQuery] = useState('')
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [group, setGroup] = useState('')
  const [groupName, setGroupName] = useState('')
  const [addKind, setAddKind] = useState<Kind>(kind)

  // Chỉ cho đặt vào nhóm đang có mục con. Không có "Chưa phân loại" và "Thu khác": mục tự tạo ở đó bị coi là chưa phân loại.
  const groups = categories.filter(
    (c) =>
      c.kind === addKind &&
      !c.archived &&
      c.id !== 'chi-phatsinh' &&
      c.id !== 'thu-phatsinh' &&
      !isUnnamed(c, categories) &&
      categories.some((x) => x.parentId === c.id && !x.archived),
  )
  // Trùng tên (kể cả gõ không dấu) thì không tạo thêm; tính riêng trong từng loại.
  const findSame = (text: string) =>
    normalize(text)
      ? categories.find(
          (c) => c.kind === addKind && !c.archived && !isUnnamed(c, categories) && normalize(c.name) === normalize(text),
        )
      : undefined
  const same = findSame(name)
  const sameUsable = !!same && selectable(categories, addKind).some((c) => c.id === same.id)
  const sameGroup = group === NEW_GROUP ? findSame(groupName) : undefined
  const canAdd =
    !!normalize(name) && !!group && !same && (group !== NEW_GROUP || (!!normalize(groupName) && !sameGroup))

  const newId = () => `u-${crypto.randomUUID().slice(0, 8)}`
  const create = () => {
    if (!canAdd) return
    const parent: Category | undefined =
      group === NEW_GROUP
        ? { id: newId(), name: newCategoryName(groupName), kind: addKind, parentId: null, container: true }
        : undefined
    onCreate(
      {
        id: newId(),
        name: newCategoryName(name),
        kind: addKind,
        parentId: parent ? parent.id : group === ALONE ? null : group,
      },
      parent,
    )
  }

  const switchAddKind = (k: Kind) => {
    setAddKind(k)
    setGroup('')
  }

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
        {!adding && (
          <>
        <div className="picker-top">
          {extra}
          <div className="picker-row">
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
          <button
            type="button"
            className="picker-add"
            onClick={() => {
              setName(query.trim())
              setGroup('')
              setGroupName('')
              setAddKind(kind)
              setAdding(true)
            }}
          >
            + Thêm mục
          </button>
          </div>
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
          </>
        )}

        {adding && (
          <form
            className="picker-form"
            onSubmit={(e) => {
              e.preventDefault()
              create()
            }}
          >
            <div className="picker-form-title">Thêm danh mục</div>
            <div className="seg" role="tablist" aria-label="Loại">
              <button type="button" className={addKind === 'chi' ? 'on chi' : ''} onClick={() => switchAddKind('chi')}>
                Chi
              </button>
              <button type="button" className={addKind === 'thu' ? 'on thu' : ''} onClick={() => switchAddKind('thu')}>
                Thu
              </button>
            </div>
            {addKind !== kind && (
              <div className="picker-dup">Khoản này sẽ chuyển thành {addKind === 'chi' ? 'Chi' : 'Thu'}</div>
            )}
            <label>
              Thuộc nhóm
              <select value={group} onChange={(e) => setGroup(e.target.value)}>
                <option value="">Chọn nhóm</option>
                <option value={NEW_GROUP}>+ Tạo nhóm mới</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {pathOf(g, categories)}
                  </option>
                ))}
                <option value={ALONE}>Không thuộc nhóm nào</option>
              </select>
            </label>
            {group === NEW_GROUP && (
              <label>
                Tên nhóm mới
                <input value={groupName} onChange={(e) => setGroupName(e.target.value)} maxLength={40} autoComplete="off" />
              </label>
            )}
            {sameGroup && (
              <div className="picker-dup" role="alert">
                Đã có "{pathOf(sameGroup, categories)}". Hãy chọn trong "Thuộc nhóm" hoặc đặt tên khác.
              </div>
            )}
            <label>
              Tên mục
              <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoComplete="off" />
            </label>
            {same && (
              <div className="picker-dup" role="alert">
                Đã có mục "{pathOf(same, categories)}".
                {sameUsable && (
                  <button type="button" className="chip" onClick={() => onPick(same)}>
                    Chọn mục này
                  </button>
                )}
              </div>
            )}
            <div className="row2">
              <button type="button" className="chip big" onClick={() => setAdding(false)}>
                Hủy
              </button>
              <button type="submit" className="chip big sel" disabled={!canAdd}>
                Thêm
              </button>
            </div>
          </form>
        )}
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
