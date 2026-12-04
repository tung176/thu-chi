// Chuông nhắc ở góc trên: số = thông báo chưa đọc. Mở ra thấy từng khoản còn thiếu trong tháng.
import { useState } from 'react'
import type { Reminder } from './lib/reminders'

interface Props {
  reminders: Reminder[]
  read: string[]
  onRead: (keys: string[]) => void
  /** Bấm một dòng: đánh dấu đã đọc rồi đi tới tab Nhập. */
  onOpen: (r: Reminder) => void
}

export function Bell({ reminders, read, onRead, onOpen }: Props) {
  const [open, setOpen] = useState(false)
  const unread = reminders.filter((r) => !read.includes(r.key))

  return (
    <>
      <button className="bell" onClick={() => setOpen(true)} aria-label={`Thông báo, ${unread.length} chưa đọc`}>
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
          <path
            d="M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7zM10 19a2 2 0 0 0 4 0"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        {unread.length > 0 && <span className="bell-n">{unread.length}</span>}
      </button>

      {open && (
        <div className="backdrop" onClick={() => setOpen(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-head">
              <div>
                <div className="sheet-title">Thông báo</div>
                <div className="sheet-sub">{reminders.length === 0 ? 'Không có gì cần nhắc' : `${unread.length} chưa đọc`}</div>
              </div>
              <button className="close" onClick={() => setOpen(false)} aria-label="Đóng">
                ✕
              </button>
            </div>
            <ul className="txn-list">
              {reminders.map((r) => {
                const isRead = read.includes(r.key)
                return (
                  <li
                    key={r.key}
                    className="pick"
                    onClick={() => {
                      onRead([...new Set([...read, r.key])])
                      setOpen(false)
                      onOpen(r)
                    }}
                  >
                    <div className="t-main">
                      <span className={`bell-dot${isRead ? ' off' : ''}`} aria-hidden="true" />
                      {r.text}
                    </div>
                  </li>
                )
              })}
              {reminders.length === 0 && <li className="muted">Các khoản hằng tháng đã đủ.</li>}
            </ul>
            {unread.length > 0 && (
              <button className="pop-item" onClick={() => onRead([...new Set([...read, ...reminders.map((r) => r.key)])])}>
                Đánh dấu đã đọc hết
              </button>
            )}
          </div>
        </div>
      )}
    </>
  )
}
