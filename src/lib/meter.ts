// Chốt số điện hằng tháng: tính phí dịch vụ của khách và điện tầng giặt là.
// Số đo lưu trong một kho riêng (thu-chi-dien) nên không đụng tới kho thu chi.
import type { Txn } from '../types'
import { addMonths } from './plan'

/** Tầng giặt là: chỉ tính tiền điện cho mảng giặt là, không thu của ai. */
export const LAUNDRY_FLOOR = 1
export const TENANT_FLOORS = [2, 3, 4]
export const FLOORS = [LAUNDRY_FLOOR, ...TENANT_FLOORS]

/** Kỳ đầu tiên app tính tiền. Các tháng trước đã thu xong từ trước, chỉ giữ số điện để xem và làm số cũ. */
const FIRST_BILL_MONTH = '2026-11'
export const isHistory = (month: string) => month < FIRST_BILL_MONTH

/** Ngày thu điền sẵn: thu sớm thì tính vào ngày 01 của tháng sau tháng dùng điện, còn lại là hôm nay. */
export const defaultPayDate = (month: string, today: string) => {
  const first = `${addMonths(month, 1)}-01`
  return today < first ? first : today
}

/** Tiền điện thu của khách làm tròn xuống đến mức này. */
const ROUND_DOWN = 10000

export interface MeterRecord {
  /** `${month}|${floor}` */
  id: string
  /** Tháng dùng điện, YYYY-MM. */
  month: string
  floor: number
  prev: number | null
  curr: number | null
  /** Ngày chốt số, YYYY-MM-DD. */
  date: string
  /** Giá và số người ghi lại lúc chốt, để tháng cũ không đổi khi đổi giá. */
  persons: number
  /** Tiền phòng của kỳ này (đồng). Chỉ lưu trên máy, không gửi lên Sheet. */
  rent?: number
  kwhPrice: number
  waterPrice: number
  updatedAt: number
}

export interface Bill {
  used: number
  elec: number
  water: number
  total: number
}

/** null = tháng cũ, chưa đủ hai số, hoặc số mới nhỏ hơn số cũ. */
export function billOf(r: MeterRecord): Bill | null {
  if (isHistory(r.month) || r.prev === null || r.curr === null || r.curr < r.prev) return null
  const used = r.curr - r.prev
  const raw = used * r.kwhPrice
  if (r.floor === LAUNDRY_FLOOR) return { used, elec: raw, water: 0, total: raw }
  const elec = Math.floor(raw / ROUND_DOWN) * ROUND_DOWN
  const water = r.persons * r.waterPrice
  return { used, elec, water, total: elec + water }
}

export const meterId = (month: string, floor: number) => `${month}|${floor}`

/** Điện tầng giặt là dùng trong tháng M tính vào cột tháng M+1, cùng chỗ với doanh thu giặt là của tháng M. */
export function laundryElecByMonth(records: MeterRecord[]): Map<string, number> {
  const out = new Map<string, number>()
  for (const r of records) {
    if (r.floor !== LAUNDRY_FLOOR) continue
    const b = billOf(r)
    if (b) out.set(addMonths(r.month, 1), b.elec)
  }
  return out
}

/** Mã giả để đưa điện giặt là vào các phép so sánh của mảng giặt là (không phải một khoản chi). */
export const LAUNDRY_ELEC_ID = 'x-dien-giatla'

// ---------- Khoản thu tạo từ nút "Đã thu" ----------

/** Mã khoản thu mang sẵn kỳ và tầng, nên khôi phục sang máy khác vẫn biết đã thu bao nhiêu. */
export const paymentPrefix = (month: string, floor: number) => `dv-${month}-t${floor}-`

export const paidOf = (txns: Txn[], month: string, floor: number) =>
  txns
    .filter((t) => !t.deleted && t.id.startsWith(paymentPrefix(month, floor)))
    .reduce((s, t) => s + t.amount, 0)

export const paymentCategory = (floor: number) => `thu-dv-t${floor}`

/** Tiền phòng thu cùng lúc: khoản thu mang mã `tp-` để biết đã thu bao nhiêu, kể cả sau khi khôi phục. */
export const rentPrefix = (month: string, floor: number) => `tp-${month}-t${floor}-`

export const paidRentOf = (txns: Txn[], month: string, floor: number) =>
  txns
    .filter((t) => !t.deleted && t.id.startsWith(rentPrefix(month, floor)))
    .reduce((s, t) => s + t.amount, 0)

export const rentCategory = (floor: number) => `thu-phong-t${floor}`

// ---------- Tin nhắn thu tiền ----------

const comma = (n: number) => new Intl.NumberFormat('en-US').format(n)
export const periodLabel = (month: string) => `${Number(month.slice(5))}/${month.slice(0, 4)}`
const shortDate = (d: string) => `${Number(d.slice(8))}/${Number(d.slice(5, 7))}`

export function messageOf(r: MeterRecord, account: string): string {
  const b = billOf(r)
  if (!b) return ''
  return [
    `Tiền phí dịch vụ tháng ${periodLabel(r.month)} của tầng ${r.floor} như sau:`,
    '',
    `- Tiền điện sử dụng từ số ${r.prev} - chốt số ${r.curr} ngày ${shortDate(r.date)} -> sử dụng ${b.used} số = ${comma(b.elec)}`,
    `- Tiền nước = ${comma(b.water)}`,
    '',
    `TỔNG ${comma(b.total)}`,
    '',
    'Hình thức thanh toán:',
    '- Tiền mặt',
    ...(account.trim() ? [`- Chuyển khoản vào số tài khoản sau: ${account.trim()} < ƯU TIÊN >`] : []),
    '',
    'Vui lòng thanh toán muộn nhất sau 5 ngày kể từ ngày thông báo',
  ].join('\n')
}

// ---------- Cài đặt (chỉ lưu trên máy này; số tài khoản không gửi đi đâu) ----------

export interface MeterConfig {
  kwhPrice: number
  waterPrice: number
  persons: Record<number, number>
  /** Tiền phòng mỗi tầng. Không ghi sẵn trong mã vì mã nguồn công khai: nhập trong Cài đặt. */
  rent: Record<number, number>
  /** Số tài khoản, tên chủ, ngân hàng: chỉ dùng để ghép vào tin nhắn. */
  account: string
}

const K_CONFIG = 'thu-chi-dien-config'
const DEFAULT_CONFIG: MeterConfig = { kwhPrice: 3500, waterPrice: 70000, persons: { 2: 3, 3: 2, 4: 2 }, rent: {}, account: '' }

export function getMeterConfig(): MeterConfig {
  try {
    const c = JSON.parse(localStorage.getItem(K_CONFIG) || '{}') as Partial<MeterConfig>
    return { ...DEFAULT_CONFIG, ...c, persons: { ...DEFAULT_CONFIG.persons, ...c.persons }, rent: { ...c.rent } }
  } catch {
    return DEFAULT_CONFIG
  }
}

/** Trả false nếu trình duyệt không cho lưu. */
export function setMeterConfig(c: MeterConfig): boolean {
  try {
    localStorage.setItem(K_CONFIG, JSON.stringify(c))
    return true
  } catch {
    return false
  }
}

// ---------- Kho số điện ----------

let dbPromise: Promise<IDBDatabase> | null = null

function open(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open('thu-chi-dien', 1)
      req.onupgradeneeded = () => {
        req.result.createObjectStore('meter', { keyPath: 'id' })
      }
      const timer = setTimeout(() => {
        dbPromise = null
        reject(new Error('Không mở được kho số điện sau 8 giây.'))
      }, 8000)
      req.onsuccess = () => {
        clearTimeout(timer)
        resolve(req.result)
      }
      req.onerror = () => {
        clearTimeout(timer)
        dbPromise = null
        reject(req.error)
      }
    })
  }
  return dbPromise
}

export function loadMeter(): Promise<MeterRecord[]> {
  return open().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction('meter', 'readonly')
        const req = tx.objectStore('meter').getAll()
        tx.oncomplete = () => resolve(req.result as MeterRecord[])
        tx.onerror = () => reject(tx.error)
        tx.onabort = () => reject(tx.error)
      }),
  )
}

export function putMeter(records: MeterRecord[]): Promise<void> {
  return open().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction('meter', 'readwrite')
        for (const r of records) tx.objectStore('meter').put(r)
        tx.oncomplete = () => resolve()
        tx.onerror = () => reject(tx.error)
        tx.onabort = () => reject(tx.error)
      }),
  )
}

const numOrNull = (v: unknown) => v === null || (typeof v === 'number' && Number.isFinite(v))

export const isMeterRecord = (r: unknown): r is MeterRecord => {
  const x = r as MeterRecord
  return (
    !!x &&
    typeof x.month === 'string' &&
    /^\d{4}-\d{2}$/.test(x.month) &&
    FLOORS.includes(x.floor) &&
    x.id === meterId(x.month, x.floor) &&
    numOrNull(x.prev) &&
    numOrNull(x.curr) &&
    [x.persons, x.kwhPrice, x.waterPrice, x.updatedAt].every((n) => typeof n === 'number' && Number.isFinite(n))
  )
}

/** Gộp số điện từ file sao lưu hoặc Sheet: chỉ thêm hoặc lấy bản mới hơn, không xóa gì. */
export async function mergeMeter(incoming: unknown): Promise<number> {
  if (!Array.isArray(incoming)) return 0
  const have = new Map((await loadMeter()).map((r) => [r.id, r]))
  const write = incoming.filter(
    (r): r is MeterRecord => isMeterRecord(r) && r.updatedAt > (have.get(r.id)?.updatedAt ?? -1),
  )
  if (write.length) await putMeter(write)
  return write.length
}
