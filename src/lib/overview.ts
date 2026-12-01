import type { Category } from '../types'
import { expandIds, hasTxn, sumIds } from './aggregate'
import { SEGMENTS } from './business'
import { LAUNDRY_ELEC_ID } from './meter'

export interface PieSlice {
  key: string
  label: string
  /** Id danh mục hoặc nhóm (tự gồm cả con). */
  ids: string[]
  color: string
  /** Lát "còn lại": mọi khoản chưa thuộc lát nào khác. */
  rest?: boolean
}

// Màu theo bảng Cove, gán cố định theo từng mục (không đổi theo thứ hạng).
const C = {
  blue: '#2a78d6',
  orange: '#eb6834',
  aqua: '#1baf7a',
  yellow: '#eda100',
  magenta: '#e87ba4',
  green: '#008300',
  violet: '#6250d6',
  red: '#e34948',
  // Các màu thêm cho Bảo hiểm, Ăn ngoài và Di chuyển (bảng Cove chỉ có 8 màu). Mỗi lát đều ghi % và số tiền nên không chỉ phân biệt bằng màu.
  teal: '#0e7490',
  brown: '#a0673a',
  slate: '#4f6d8a',
  gray: '#898781',
}

export const PIE_THU: PieSlice[] = [
  { key: 'luong', label: 'Tiền lương', ids: ['thu-luong'], color: C.blue },
  { key: 'phong', label: 'Tiền cho thuê phòng', ids: ['thu-phong'], color: C.orange },
  { key: 'kd', label: 'Kinh doanh (số cũ)', ids: ['thu-kinhdoanh'], color: C.aqua },
  { key: 'giatla', label: 'Doanh thu giặt là', ids: ['g-thu-giatla'], color: C.violet },
  { key: 'dropship', label: 'Doanh thu dropship', ids: ['g-thu-dropship'], color: C.teal },
  { key: 'dv', label: 'Phí dịch vụ của khách', ids: ['thu-dv'], color: C.yellow },
  { key: 'thukhac', label: 'Thu khác (phát sinh)', ids: ['thu-phatsinh'], color: C.gray },
]

export const PIE_CHI: PieSlice[] = [
  { key: 'gopnha', label: 'Trả góp nhà', ids: ['chi-gopnha'], color: C.blue },
  { key: 'angd', label: 'Chi tiêu bố mẹ', ids: ['chi-angd'], color: C.orange },
  { key: 'ancon', label: 'Chi tiêu vợ con', ids: ['chi-ancon'], color: C.aqua },
  { key: 'anngoai', label: 'Ăn ngoài, cà phê', ids: ['chi-anngoai', 'chi-cafe'], color: C.brown },
  { key: 'dichuyen', label: 'Di chuyển', ids: ['g-chi-dichuyen'], color: C.slate },
  { key: 'dien', label: 'Điện', ids: ['chi-dien'], color: C.yellow },
  { key: 'nuoc', label: 'Nước', ids: ['chi-nuoc'], color: C.magenta },
  { key: 'hoctap', label: 'Học tập', ids: ['g-chi-hoctap'], color: C.green },
  { key: 'dautu', label: 'Đầu tư dropship', ids: ['chi-dautu'], color: C.violet },
  {
    key: 'no',
    label: 'Trả góp và thẻ',
    ids: ['chi-gopbd', 'chi-thedao', 'chi-tranno'],
    color: C.red,
  },
  { key: 'baohiem', label: 'Bảo hiểm', ids: ['chi-baohiem'], color: C.teal },
  // Mọi thứ còn lại (mua sắm, sức khỏe, con cái...). Chạm vào để xem tách ra.
  { key: 'khac', label: 'Khác', ids: [], color: C.gray, rest: true },
]

export interface Gap {
  key: string
  title: string
  /** Bên "thu vào" (cột xanh). */
  inLabel: string
  inIds: string[]
  /** Bên "chi ra" (cột đỏ). */
  outLabel: string
  outIds: string[]
  /** Chữ khi bên chi lớn hơn / nhỏ hơn bên thu. */
  worse: string
  better: string
  /** Id phải có giao dịch trong kỳ thì phép so sánh mới đủ số liệu. */
  required?: { ids: string[]; label: string }
}

export const GAPS: Gap[] = [
  {
    key: 'dien-nuoc',
    title: 'Điện nước cả tòa nhà so với phí dịch vụ',
    inLabel: 'Phí dịch vụ thu của khách',
    inIds: ['thu-dv'],
    outLabel: 'Tiền điện, điện 3 pha, tiền nước',
    outIds: ['chi-dien', 'chi-nuoc'],
    worse: 'Bù thêm',
    better: 'Dư',
    required: { ids: ['chi-nuoc-tien'], label: 'tiền nước' },
  },
  {
    key: 'gopnha',
    title: 'Trả góp nhà so với tiền phòng',
    inLabel: 'Tiền phòng thu được',
    inIds: ['thu-phong'],
    outLabel: 'Trả góp nhà',
    outIds: ['chi-gopnha'],
    worse: 'Bù thêm',
    better: 'Dư',
  },
  ...SEGMENTS.map((s) => ({
    key: s.key,
    title: `Mảng ${s.name}: thu so với chi`,
    inLabel: 'Thu',
    inIds: s.thu,
    outLabel: s.key === 'giatla' ? 'Chi và điện tầng 1 (tạm tính)' : 'Chi',
    outIds: s.key === 'giatla' ? [...s.chi, LAUNDRY_ELEC_ID] : s.chi,
    worse: 'Lỗ',
    better: 'Lãi',
  })),
]

export interface GapResult {
  gap: Gap
  inAmt: number
  outAmt: number
  /** Dương = bên chi lớn hơn bên thu. */
  diff: number
  /** Bên thu bù được bao nhiêu phần trăm bên chi (null nếu bên chi bằng 0). */
  coverPct: number | null
  missing: string | null
}

export function computeGap(
  gap: Gap,
  months: string[],
  leaf: Map<string, number>,
  categories: Category[],
): GapResult {
  const inAmt = sumIds(expandIds(gap.inIds, categories), months, leaf)
  const outAmt = sumIds(expandIds(gap.outIds, categories), months, leaf)
  let missing: string | null = null
  if (gap.required) {
    const ids = expandIds(gap.required.ids, categories)
    // Chỉ báo thiếu khi chọn đúng một tháng và tháng đó chưa có giao dịch.
    if (months.length === 1 && !hasTxn(ids, months, leaf)) missing = gap.required.label
  }
  return {
    gap,
    inAmt,
    outAmt,
    diff: outAmt - inAmt,
    coverPct: outAmt > 0 ? Math.round((inAmt / outAmt) * 100) : null,
    missing,
  }
}
