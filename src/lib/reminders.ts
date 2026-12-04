// Chuông nhắc: mỗi tháng, khoản nào chưa có giao dịch thì hiện một thông báo.
// Chỉ tính trong máy khi mở app, không gửi gì ra ngoài.
import type { Category, Txn } from '../types'
import { pathOf } from './entry'

/** Các khoản phải có mỗi tháng. Thêm bớt ở đây. */
export const REMINDER_IDS = [
  'chi-angd', // tiền ăn gia đình
  'chi-ancon', // tiền ăn cho con
  'chi-gopnha',
  'chi-dien-tien',
  'chi-nuoc-tien',
  'chi-internet',
  'thu-phong-t2',
  'thu-phong-t3',
  'thu-phong-t4',
  'thu-dv-t2',
  'thu-dv-t3',
  'thu-dv-t4',
]

/** Giờ bắt đầu nhắc trong ngày mùng 1. */
export const START_HOUR = 12

export interface Reminder {
  /** `${tháng}|${mã danh mục}`, dùng để nhớ đã đọc. */
  key: string
  month: string
  categoryId: string
  text: string
}

const pad = (n: number) => String(n).padStart(2, '0')

/** Các khoản của tháng hiện tại chưa có giao dịch. Chưa đến 12:00 ngày mùng 1 thì chưa có gì. */
export function dueReminders(categories: Category[], txns: Txn[], now: Date): Reminder[] {
  if (now.getDate() === 1 && now.getHours() < START_HOUR) return []
  const month = `${now.getFullYear()}-${pad(now.getMonth() + 1)}`
  const has = new Set<string>()
  for (const t of txns) if (!t.deleted && t.date.startsWith(month)) has.add(t.categoryId)
  const out: Reminder[] = []
  for (const id of REMINDER_IDS) {
    const cat = categories.find((c) => c.id === id)
    if (!cat || has.has(id)) continue
    out.push({ key: `${month}|${id}`, month, categoryId: id, text: `Tháng ${now.getMonth() + 1} chưa ghi ${pathOf(cat, categories)}` })
  }
  return out
}

const KEY = 'thu-chi-bell-read'

export function loadRead(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

export function saveRead(keys: string[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(keys))
  } catch {
    // Không lưu được thì lần mở sau hiện lại là chưa đọc.
  }
}
