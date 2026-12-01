import type { Category } from '../types'
import { expandIds, hasTxn, sumIds } from './aggregate'
import { SEGMENTS } from './business'
import { LAUNDRY_ELEC_ID } from './meter'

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
