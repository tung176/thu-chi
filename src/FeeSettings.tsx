// Cài đặt cho tab Phí Dịch Vụ: giá điện, giá nước, số người, tài khoản nhận tiền.
import { useState } from 'react'
import { vnd } from './lib/aggregate'
import { getMeterConfig, setMeterConfig, TENANT_FLOORS, type MeterConfig } from './lib/meter'

const digits = (s: string) => Number(s.replace(/\D/g, '') || 0)

export function FeeSettings() {
  const [c, setC] = useState<MeterConfig>(getMeterConfig)
  const [failed, setFailed] = useState(false)

  const change = (next: MeterConfig) => {
    setC(next)
    setFailed(!setMeterConfig(next))
  }

  const field = (label: string, value: string, onValue: (v: string) => void) => (
    <label className="field">
      {label}
      <input
        className="note"
        inputMode="numeric"
        value={value}
        onChange={(e) => onValue(e.target.value)}
        autoComplete="off"
      />
    </label>
  )

  return (
    <section className="card">
      <h2>Phí dịch vụ</h2>
      {field('Giá điện mỗi số (đ)', c.kwhPrice ? vnd(c.kwhPrice) : '', (v) => change({ ...c, kwhPrice: digits(v) }))}
      {field('Tiền nước mỗi người (đ)', c.waterPrice ? vnd(c.waterPrice) : '', (v) =>
        change({ ...c, waterPrice: digits(v) }),
      )}
      {TENANT_FLOORS.map((f) => (
        <div key={f}>
          {field(`Số người tầng ${f}`, String(c.persons[f] || ''), (v) =>
            change({ ...c, persons: { ...c.persons, [f]: digits(v) } }),
          )}
        </div>
      ))}
      {TENANT_FLOORS.map((f) => (
        <div key={f}>
          {field(`Tiền phòng tầng ${f} (đ)`, c.rent[f] ? vnd(c.rent[f]) : '', (v) =>
            change({ ...c, rent: { ...c.rent, [f]: digits(v) } }),
          )}
        </div>
      ))}
      <label className="field">
        Tài khoản nhận tiền (số, tên, ngân hàng)
        <textarea
          className="note ms-text"
          rows={2}
          value={c.account}
          onChange={(e) => change({ ...c, account: e.target.value.replace(/\n/g, ' ') })}
          autoCorrect="off"
          spellCheck={false}
          autoComplete="off"
        />
      </label>
      <p className="muted small">
        {failed ? 'Trình duyệt không cho lưu.' : 'Tự lưu khi bạn gõ. Tiền phòng và tài khoản chỉ lưu trên máy này.'}
      </p>
    </section>
  )
}
