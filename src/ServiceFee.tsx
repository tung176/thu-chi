// Tab Phí Dịch Vụ: chốt số điện từng tầng, tạo tin nhắn thu tiền, ghi khoản đã thu.
import { useState } from 'react'
import type { Txn } from './types'
import { vnd } from './lib/aggregate'
import { addMonths } from './lib/plan'
import {
  billOf,
  defaultPayDate,
  FLOORS,
  isHistory,
  getMeterConfig,
  LAUNDRY_FLOOR,
  messageOf,
  meterId,
  paidOf,
  paymentCategory,
  paymentPrefix,
  periodLabel,
  TENANT_FLOORS,
  type MeterConfig,
  type MeterRecord,
} from './lib/meter'

interface Props {
  records: MeterRecord[]
  txns: Txn[]
  /** YYYY-MM-DD */
  today: string
  onSave: (r: MeterRecord) => void
  onAdd: (t: Txn) => void
  onOpenSettings: () => void
}

const digits = (s: string) => {
  const d = s.replace(/\D/g, '')
  return d ? Number(d) : null
}

/** Cuối tháng thì chốt tháng này, còn lại là chốt tháng vừa hết. */
const defaultPeriod = (today: string) =>
  Number(today.slice(8)) >= 25 ? today.slice(0, 7) : addMonths(today.slice(0, 7), -1)

export function ServiceFee({ records, txns, today, onSave, onAdd, onOpenSettings }: Props) {
  const [month, setMonth] = useState(() => defaultPeriod(today))
  const config = getMeterConfig()
  const find = (m: string, floor: number) => records.find((r) => r.id === meterId(m, floor))

  const totals = TENANT_FLOORS.reduce(
    (s, floor) => {
      const r = find(month, floor)
      const b = r && billOf(r)
      if (!b) return s
      const paid = paidOf(txns, month, floor)
      return { due: s.due + b.total, paid: s.paid + paid, left: s.left + Math.max(0, b.total - paid), count: s.count + 1 }
    },
    { due: 0, paid: 0, left: 0, count: 0 },
  )

  const card = (floor: number) => (
    <FloorCard
      key={`${month}|${floor}`}
      month={month}
      floor={floor}
      record={find(month, floor)}
      before={find(addMonths(month, -1), floor)?.curr ?? null}
      config={config}
      txns={txns}
      today={today}
      onSave={onSave}
      onAdd={onAdd}
    />
  )

  return (
    <div className="page fee">
      <div className="fee-period">
        <button className="chip big" onClick={() => setMonth(addMonths(month, -1))} aria-label="Tháng trước">
          ‹
        </button>
        <b>Điện dùng tháng {periodLabel(month)}</b>
        <button className="chip big" onClick={() => setMonth(addMonths(month, 1))} aria-label="Tháng sau">
          ›
        </button>
      </div>

      {isHistory(month) && <div className="card fee-old">Tháng cũ: đã thu hết. Số điện giữ để xem và làm số cũ.</div>}

      {!isHistory(month) && (
      <section className="card fee-total">
        <div>
          Phải thu ({totals.count}/{TENANT_FLOORS.length} tầng)<b>{vnd(totals.due)}</b>
        </div>
        <div>
          Đã thu<b className="thu">{vnd(totals.paid)}</b>
        </div>
        <div>
          Còn thiếu<b className={totals.left ? 'chi' : ''}>{vnd(totals.left)}</b>
        </div>
      </section>
      )}

      {!isHistory(month) && !config.account.trim() && (
        <button className="todo-btn" onClick={onOpenSettings}>
          Chưa có số tài khoản trong tin nhắn. Chạm để nhập ở Cài đặt.
        </button>
      )}

      {TENANT_FLOORS.map(card)}
      {FLOORS.filter((f) => f === LAUNDRY_FLOOR).map(card)}
    </div>
  )
}

interface CardProps {
  month: string
  floor: number
  record: MeterRecord | undefined
  /** Số chốt của tháng trước, nếu có. */
  before: number | null
  config: MeterConfig
  txns: Txn[]
  today: string
  onSave: (r: MeterRecord) => void
  onAdd: (t: Txn) => void
}

function FloorCard({ month, floor, record, before, config, txns, today, onSave, onAdd }: CardProps) {
  const laundry = floor === LAUNDRY_FLOOR
  const persons = laundry ? 0 : config.persons[floor]
  const [copied, setCopied] = useState('')
  const [paying, setPaying] = useState<number | null | undefined>(undefined)
  const [payDate, setPayDate] = useState('')
  const old = isHistory(month)

  const current: MeterRecord = record ?? {
    id: meterId(month, floor),
    month,
    floor,
    prev: before,
    curr: null,
    date: today,
    persons,
    kwhPrice: config.kwhPrice,
    waterPrice: config.waterPrice,
    updatedAt: 0,
  }
  // Chưa nhập số cũ thì lấy số chốt tháng trước.
  const shown = { ...current, prev: current.prev ?? before }
  const bill = billOf(shown)
  const paid = paidOf(txns, month, floor)
  const left = bill ? Math.max(0, bill.total - paid) : 0

  const priceNow = { persons, kwhPrice: config.kwhPrice, waterPrice: config.waterPrice }
  // Sửa số thì lấy giá hiện tại; đã thu tiền rồi thì giữ giá đã dùng để tính.
  const save = (patch: Partial<MeterRecord>) =>
    onSave({ ...shown, ...(paid ? {} : priceNow), ...patch, updatedAt: Date.now() })
  const outdated =
    !!record &&
    !paid &&
    (record.kwhPrice !== config.kwhPrice ||
      (!laundry && (record.waterPrice !== config.waterPrice || record.persons !== persons)))

  // Khoản phí dịch vụ ghi tay trong tháng thu, để khỏi ghi hai lần.
  const collectMonth = addMonths(month, 1)
  const manual = txns
    .filter(
      (t) =>
        !t.deleted &&
        !t.summary &&
        t.categoryId === paymentCategory(floor) &&
        t.date.slice(0, 7) === collectMonth &&
        !t.id.startsWith('dv-'),
    )
    .reduce((s, t) => s + t.amount, 0)

  const message = laundry ? '' : messageOf(shown, config.account)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message)
      setCopied('Đã sao chép. Mở Zalo rồi dán.')
    } catch {
      setCopied('Không sao chép được. Hãy chạm giữ vào tin nhắn bên dưới để chọn và sao chép.')
    }
  }

  const pay = () => {
    if (!paying) return
    const now = new Date()
    onAdd({
      id: paymentPrefix(month, floor) + crypto.randomUUID().slice(0, 8),
      date: payDate,
      time: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
      amount: paying,
      categoryId: paymentCategory(floor),
      note: `Phí dịch vụ tầng ${floor} tháng ${periodLabel(month)}`,
      updatedAt: Date.now(),
    })
    // Giữ nguyên số đã tính khi khách đã trả.
    if (record) onSave({ ...record, prev: shown.prev, updatedAt: Date.now() })
    setPaying(undefined)
  }

  const numberInput = (label: string, value: number | null, onValue: (v: number | null) => void) => (
    <label>
      {label}
      <input
        className="note"
        inputMode="numeric"
        value={value ?? ''}
        onChange={(e) => {
          setCopied('')
          onValue(digits(e.target.value))
        }}
        autoComplete="off"
      />
    </label>
  )

  return (
    <section className="card fee-card">
      <div className="card-head">
        <h2>{laundry ? `Tầng ${floor} – giặt là` : `Tầng ${floor}`}</h2>
        <span className={old && !laundry && record ? 'thu' : 'muted'}>
          {laundry
            ? 'Không thu tiền'
            : `${record ? record.persons : persons} người${old && record ? ' · Đã thu' : ''}`}
        </span>
      </div>

      <div className="fee-inputs">
        {numberInput('Số cũ', shown.prev, (v) => save({ prev: v }))}
        {numberInput('Số mới', shown.curr, (v) => save({ curr: v }))}
        {!old && (
          <label className="fee-date">
            Ngày chốt
            <input
              className="note"
              type="date"
              value={shown.date}
              onChange={(e) => e.target.value && save({ date: e.target.value })}
            />
          </label>
        )}
      </div>

      {before !== null && shown.prev !== null && shown.prev !== before && (
        <div className="fee-warn">
          Số chốt tháng trước là {before}.
          <button className="chip" onClick={() => save({ prev: before })}>
            Lấy số này
          </button>
        </div>
      )}
      {shown.prev !== null && shown.curr !== null && shown.curr < shown.prev && (
        <div className="msg bad">Số mới đang nhỏ hơn số cũ.</div>
      )}
      {outdated && !old && (
        <div className="fee-warn">
          Giá hoặc số người trong Cài đặt đã đổi.
          <button className="chip" onClick={() => save({})}>
            Tính lại theo số mới
          </button>
        </div>
      )}

      {old && shown.prev !== null && shown.curr !== null && shown.curr >= shown.prev && (
        <div>Dùng {shown.curr - shown.prev} số.</div>
      )}

      {!bill && !old && (
        <div className="muted small">
          {shown.curr !== null && shown.prev === null
            ? 'Đã lưu số mới. Chưa có số cũ nên kỳ này chỉ làm mốc.'
            : 'Nhập đủ số cũ và số mới để tính tiền.'}
        </div>
      )}

      {bill && laundry && (
        <>
          <div>
            Dùng {bill.used} số × {vnd(shown.kwhPrice)}
          </div>
          <div className="fee-sum chi">Điện giặt là (tạm tính) {vnd(bill.elec)}</div>
          <div className="muted small">
            Tính vào mảng giặt là ở cột tháng {periodLabel(collectMonth)}. Không tạo thêm khoản chi.
          </div>
        </>
      )}

      {bill && !laundry && (
        <>
          <div>
            Dùng {bill.used} số. Điện {vnd(bill.elec)}. Nước {vnd(bill.water)}.
          </div>
          <div className="fee-sum">Tổng {vnd(bill.total)}</div>
          <pre className="fee-msg">{message}</pre>
          {copied && <div className="msg ok">{copied}</div>}
          {paid > 0 && (
            <div className={left ? 'chi' : 'thu'}>
              Đã thu {vnd(paid)}
              {left ? `, còn thiếu ${vnd(left)}` : paid > bill.total ? `, dư ${vnd(paid - bill.total)}` : ', đủ'}
            </div>
          )}
          {manual > 0 && (
            <div className="fee-warn">
              Tháng {periodLabel(collectMonth)} đã có {vnd(manual)} phí dịch vụ tầng {floor} ghi tay. Kiểm tra để không
              ghi hai lần.
            </div>
          )}
          <div className="row2">
            <button className="chip big" onClick={() => void copy()}>
              Sao chép tin nhắn
            </button>
            <button
              className="chip big"
              disabled={!left || paying !== undefined}
              onClick={() => {
                setPaying(left)
                setPayDate(defaultPayDate(month, today))
              }}
            >
              {paid && !left ? 'Đã thu đủ' : 'Đã thu'}
            </button>
          </div>
          {paying !== undefined && (
            <form
              className="fee-pay"
              onSubmit={(e) => {
                e.preventDefault()
                pay()
              }}
            >
              <label>
                Số tiền khách trả
                <input
                  className="note"
                  inputMode="numeric"
                  value={paying === null ? '' : vnd(paying)}
                  onChange={(e) => setPaying(digits(e.target.value))}
                />
              </label>
              <label>
                Ngày thu
                <input
                  className="note"
                  type="date"
                  value={payDate}
                  onChange={(e) => e.target.value && setPayDate(e.target.value)}
                />
              </label>
              <div className="fee-into">Tính vào tháng {periodLabel(payDate.slice(0, 7))}</div>
              <div className="row2">
                <button type="button" className="chip big" onClick={() => setPaying(undefined)}>
                  Hủy
                </button>
                <button type="submit" className="chip big sel" disabled={!paying}>
                  Ghi khoản thu
                </button>
              </div>
            </form>
          )}
        </>
      )}
    </section>
  )
}
