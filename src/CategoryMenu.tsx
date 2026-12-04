// Bảng thao tác của một danh mục: đổi tên, đổi màu, chuyển nhóm, gộp, ẩn. Chỉ đổi cách hiển thị.
import { useMemo, useState } from 'react'
import type { Category } from './types'
import { ActionMenu } from './ActionMenu'
import { pathOf } from './lib/entry'
import type { CatOverride, Overrides } from './lib/catOverride'

const COLORS = ['#2a78d6', '#1b9a68', '#eb6834', '#d4537e', '#6250d6', '#c98a00', '#0e7490', '#a0673a', '#898781', '#c0392b']

interface Props {
  id: string
  /** Danh mục đang hiển thị (đã áp thay đổi). */
  categories: Category[]
  /** Danh mục gốc theo bản app, để biết tên gốc. */
  base: Category[]
  overrides: Overrides
  onChange: (id: string, patch: Partial<CatOverride> | null) => void
  onClose: () => void
}

type Step = 'menu' | 'rename' | 'color' | 'move' | 'merge'

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').toLowerCase()

export function CategoryMenu({ id, categories, base, overrides, onChange, onClose }: Props) {
  const cat = categories.find((c) => c.id === id)
  const orig = base.find((c) => c.id === id)
  const [step, setStep] = useState<Step>('menu')
  const [name, setName] = useState(cat?.name ?? '')
  const [q, setQ] = useState('')
  const ov = overrides[id]

  const candidates = useMemo(() => {
    if (!cat) return []
    const isInside = (c: Category) => {
      let cur: string | null = c.parentId
      for (let i = 0; cur && i < 20; i++) {
        if (cur === id) return true
        cur = categories.find((x) => x.id === cur)?.parentId ?? null
      }
      return false
    }
    return categories
      .filter((c) => c.kind === cat.kind && c.id !== id && !c.archived && !isInside(c))
      .filter((c) => (step === 'move' ? !c.parentId || c.container || categories.some((x) => x.parentId === c.id) : true))
      .map((c) => ({ c, label: pathOf(c, categories) }))
      .filter((r) => norm(r.label).includes(norm(q.trim())))
  }, [categories, cat, id, q, step])

  if (!cat) return null
  const done = (patch: Partial<CatOverride> | null) => {
    onChange(id, patch)
    onClose()
  }

  if (step === 'menu') {
    return (
      <ActionMenu
        title={cat.name}
        subtitle={cat.name !== orig?.name && orig ? `Tên gốc: ${orig.name}` : undefined}
        onClose={onClose}
        actions={[
          { label: 'Đổi tên', onClick: () => setStep('rename') },
          ...(!cat.parentId ? [{ label: 'Đổi màu', onClick: () => setStep('color') }] : []),
          { label: 'Chuyển sang nhóm khác', onClick: () => setStep('move') },
          { label: 'Gộp vào...', onClick: () => setStep('merge') },
          { label: ov?.hidden ? 'Bỏ ẩn danh mục' : 'Ẩn danh mục', onClick: () => done({ hidden: ov?.hidden ? undefined : true }) },
          ...(ov ? [{ label: 'Khôi phục tên và vị trí gốc', onClick: () => done(null), muted: true }] : []),
          { label: 'Hủy', onClick: onClose, muted: true },
        ]}
      />
    )
  }

  if (step === 'rename') {
    const save = () => {
      const v = name.trim()
      if (!v) return
      done({ name: v === orig?.name ? undefined : v })
    }
    return (
      <div className="pop-back" onClick={onClose}>
        <div className="pop" role="dialog" aria-label="Đổi tên" onClick={(e) => e.stopPropagation()}>
          <div className="pop-head">Đổi tên danh mục</div>
          <div className="pop-date">
            <input
              aria-label="Tên danh mục"
              value={name}
              autoFocus
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && save()}
            />
            {orig && <div className="muted di-sub">Tên gốc: {orig.name}. Giao dịch cũ không đổi.</div>}
            <button className="chip sel" disabled={!name.trim()} onClick={save}>
              Lưu
            </button>
            <button className="chip" onClick={onClose}>
              Hủy
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (step === 'color') {
    return (
      <div className="pop-back" onClick={onClose}>
        <div className="pop" role="dialog" aria-label="Đổi màu" onClick={(e) => e.stopPropagation()}>
          <div className="pop-head">Đổi màu {cat.name}</div>
          <div className="pop-date">
            {COLORS.map((c) => (
              <button key={c} className="swatch" style={{ background: c }} aria-label={`Màu ${c}`} onClick={() => done({ color: c })} />
            ))}
            <button className="chip" onClick={onClose}>
              Hủy
            </button>
          </div>
        </div>
      </div>
    )
  }

  const moving = step === 'move'
  return (
    <div className="backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <div>
            <div className="sheet-title">{moving ? `Chuyển "${cat.name}" sang nhóm` : `Gộp "${cat.name}" vào`}</div>
            <div className="sheet-sub">{moving ? 'Chỉ đổi nơi hiện ra, giao dịch cũ giữ nguyên.' : 'Số của hai mục cộng lại khi xem. Gỡ gộp được.'}</div>
          </div>
          <button className="close" onClick={onClose} aria-label="Đóng">
            ✕
          </button>
        </div>
        <div className="pop-date">
          <input type="search" aria-label="Tìm mục" placeholder="Tìm mục..." value={q} autoFocus onChange={(e) => setQ(e.target.value)} />
        </div>
        <ul className="txn-list">
          {moving && norm('Làm nhóm lớn riêng').includes(norm(q.trim())) && (
            <li className="pick" onClick={() => done({ parentId: null })}>
              <div className="t-main">Làm nhóm lớn riêng</div>
              <div className="t-amt">{!cat.parentId ? '●' : '○'}</div>
            </li>
          )}
          {candidates.map(({ c, label }) => (
            <li
              key={c.id}
              className="pick"
              onClick={() => done(moving ? { parentId: c.id } : { mergeInto: c.id })}
            >
              <div className="t-main">{label}</div>
              {moving && <div className="t-amt">{cat.parentId === c.id ? '●' : '○'}</div>}
            </li>
          ))}
          {candidates.length === 0 && !moving && <li className="muted">Không có mục nào khớp.</li>}
        </ul>
      </div>
    </div>
  )
}
