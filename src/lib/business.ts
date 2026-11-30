// Ba mảng kinh doanh, bảng điện nước cả tòa nhà, và khoản nào còn phải phân loại.
import type { Category, Txn } from '../types'

export const SEGMENTS = [
  { key: 'thuenha', name: 'Cho thuê nhà', thu: ['thu-phong'], chi: ['g-chi-thuenha'] },
  { key: 'giatla', name: 'Giặt là', thu: ['g-thu-giatla'], chi: ['g-chi-giatla'] },
  { key: 'dropship', name: 'Dropship', thu: ['g-thu-dropship'], chi: ['g-chi-dropship'] },
]

/** Phí dịch vụ thu của khách (đã gồm 70k nước mỗi người) so với tiền điện, điện 3 pha, tiền nước cả tòa nhà.
 *  Internet và truyền hình không tính: khách được dùng miễn phí. */
export const UTILITY = {
  thu: { label: 'Phí dịch vụ thu của khách', ids: ['thu-dv'] },
  chi: [
    { label: 'Chi tiền điện', ids: ['chi-dien'], without: ['chi-dien-3pha'] },
    { label: 'Chi tiền điện 3 pha', ids: ['chi-dien-3pha'], without: [] as string[] },
    { label: 'Chi tiền nước', ids: ['chi-nuoc'], without: [] as string[] },
  ],
}

/** Từ tháng này doanh thu kinh doanh được nhập riêng từng mảng. */
const SPLIT_FROM = '2026-11'

const UNNAMED = ['chi-phatsinh', 'thu-phatsinh']

/** Danh mục "tiền không tên": nhóm Chưa phân loại, hoặc mục app từng tự tạo nằm trong đó. */
export function isUnnamed(cat: Category | undefined, cats: Category[]): boolean {
  if (!cat) return true
  if (UNNAMED.includes(cat.id)) return true
  if (!cat.id.startsWith('u-')) return false
  let pid = cat.parentId
  while (pid) {
    if (UNNAMED.includes(pid)) return true
    pid = cats.find((c) => c.id === pid)?.parentId ?? null
  }
  return false
}

/** Khoản phải chọn lại mục trước khi gửi lên Sheet. */
export function needsClassify(t: Txn, cats: Category[]): boolean {
  if (t.deleted) return false
  if (t.categoryId === 'chi-kd-khac') return true
  if (t.categoryId === 'thu-kinhdoanh') return t.date.slice(0, 7) >= SPLIT_FROM
  return isUnnamed(
    cats.find((c) => c.id === t.categoryId),
    cats,
  )
}
