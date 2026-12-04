// Thay đổi danh mục của người dùng (đổi tên, màu, ẩn, chuyển nhóm, gộp).
// Lưu riêng trong máy và chỉ áp dụng lúc hiển thị: giao dịch, mã danh mục và dữ liệu đồng bộ lên Sheet không bị sửa.
import type { Category, Txn } from '../types'

export interface CatOverride {
  name?: string
  /** Màu của nhóm lớn trong biểu đồ (mã #rrggbb). */
  color?: string
  /** Ẩn khỏi danh sách chọn khi nhập. Số liệu cũ vẫn được tính. */
  hidden?: boolean
  /** Nhóm cha mới. null = nhóm lớn riêng. */
  parentId?: string | null
  /** Gộp hiển thị vào danh mục này (giao dịch không bị chuyển). */
  mergeInto?: string
}

export type Overrides = Record<string, CatOverride>

const KEY = 'thu-chi-catov'

/** Lần đầu mở bản này: Điện và Nước tách thành hai nhóm lớn riêng (người dùng yêu cầu). Khôi phục được trong bảng thao tác. */
const DEFAULTS: Overrides = { 'chi-dien': { parentId: null }, 'chi-nuoc': { parentId: null } }

export function loadOverrides(): Overrides {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw === null) return DEFAULTS
    const v = JSON.parse(raw) as unknown
    return v && typeof v === 'object' ? (v as Overrides) : {}
  } catch {
    return DEFAULTS
  }
}

export function saveOverrides(o: Overrides) {
  try {
    localStorage.setItem(KEY, JSON.stringify(o))
  } catch {
    // Không lưu được thì bản này vẫn dùng đến khi đóng app.
  }
}

/** Gộp một thay đổi vào bảng. patch = null: bỏ mọi thay đổi của mục đó. Khóa có giá trị undefined bị bỏ. */
export function patchOverrides(cur: Overrides, id: string, patch: Partial<CatOverride> | null): Overrides {
  const next = { ...cur }
  if (patch === null) {
    delete next[id]
    return next
  }
  const merged: Record<string, unknown> = { ...next[id], ...patch }
  for (const k of Object.keys(merged)) if (merged[k] === undefined) delete merged[k]
  if (Object.keys(merged).length === 0) delete next[id]
  else next[id] = merged as CatOverride
  return next
}

const descendantOf = (cats: Category[], id: string, ancestor: string) => {
  let cur = cats.find((c) => c.id === id)?.parentId ?? null
  for (let i = 0; cur && i < 20; i++) {
    if (cur === ancestor) return true
    cur = cats.find((c) => c.id === cur)?.parentId ?? null
  }
  return false
}

/** Danh mục để hiển thị: bản gốc cộng thay đổi của người dùng. */
export function applyOverrides(cats: Category[], ov: Overrides): Category[] {
  if (Object.keys(ov).length === 0) return cats
  return cats.map((c) => {
    const o = ov[c.id]
    if (!o) return c
    const next: Category = { ...c }
    if (o.name && o.name.trim()) next.name = o.name.trim()
    if (o.parentId !== undefined) {
      if (o.parentId === null) next.parentId = null
      else {
        const parent = cats.find((x) => x.id === o.parentId)
        if (parent && parent.kind === c.kind && parent.id !== c.id && !descendantOf(cats, parent.id, c.id)) {
          next.parentId = parent.id
        }
      }
    }
    if (o.hidden || o.mergeInto) next.archived = true
    return next
  })
}

/** Danh mục nào được gộp hiển thị vào danh mục nào (theo chuỗi, có chống vòng lặp). */
export function mergeMap(ov: Overrides): Map<string, string> {
  const map = new Map<string, string>()
  for (const id of Object.keys(ov)) {
    let to = ov[id].mergeInto
    for (let i = 0; to && i < 10; i++) {
      const next = ov[to]?.mergeInto
      if (!next || next === id) break
      to = next
    }
    if (to && to !== id) map.set(id, to)
  }
  return map
}

export function applyMerge(txns: Txn[], map: Map<string, string>): Txn[] {
  if (map.size === 0) return txns
  return txns.map((t) => (map.has(t.categoryId) ? { ...t, categoryId: map.get(t.categoryId)! } : t))
}
