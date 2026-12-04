// Biểu đồ vòng theo nhóm lớn, cùng nhóm với Bảng tháng và Google Sheet.
// Chạm một nhóm để xem các mục nhỏ, chạm tiếp để xem từng khoản.
import { useMemo, useState } from 'react'
import type { Category, Kind, Txn } from './types'
import { buildTree, leafIds, nodeTotal, sumIds, vnd } from './lib/aggregate'
import { pathOf } from './lib/entry'
import { groupLook } from './lib/groupLook'
import { TxnSheet, type Picked } from './TxnSheet'
import { Press } from './Press'

interface Props {
  categories: Category[]
  txns: Txn[]
  period: string[]
  leaf: Map<string, number>
  /** Số tiền kỳ trả góp đến hạn chưa ghi: có ở đây nhưng không có trong Bảng tháng. */
  dueExtra: number
  /** Màu do người dùng chọn cho nhóm lớn. */
  colorOf?: (id: string) => string | undefined
  /** Giữ một dòng danh mục: mở bảng thao tác của danh mục đó. */
  onMenu?: (id: string) => void
}

interface Slice {
  id: string
  name: string
  value: number
  ids: string[]
  color: string
  icon: string
  start: number
  share: number
}

// Khung vẽ: vòng ở giữa, hai bên chừa chỗ ghi tên các nhóm lớn nhất.
const W = 360
const H = 250
const CX = 180
const CY = 125
const R = 62
const STROKE = 28
const LABELS = 3

const percent = (share: number) => (share > 0 && share < 1 ? '<1%' : `${Math.round(share)}%`)
const short = (s: string) => (s.length > 15 ? `${s.slice(0, 14)}…` : s)

/** Điểm trên vòng tròn tại vị trí tính theo phần trăm, bắt đầu từ đỉnh, theo chiều kim đồng hồ. */
const point = (at: number, radius: number) => {
  const a = (at / 100) * Math.PI * 2 - Math.PI / 2
  return { x: CX + radius * Math.cos(a), y: CY + radius * Math.sin(a) }
}

/** Đặt nhãn cho các nhóm lớn nhất sang hai bên, đẩy ra để không đè nhau. */
function labelsOf(slices: Slice[]) {
  const items = slices.slice(0, LABELS).map((s) => {
    const mid = s.start + s.share / 2
    const from = point(mid, R + STROKE / 2)
    const right = from.x >= CX
    return { s, from, right, y: Math.min(H - 22, Math.max(22, point(mid, R + 34).y)) }
  })
  for (const side of [true, false]) {
    const col = items.filter((i) => i.right === side).sort((a, b) => a.y - b.y)
    for (let i = 1; i < col.length; i++) col[i].y = Math.max(col[i].y, col[i - 1].y + 36)
    const over = col.length ? col[col.length - 1].y - (H - 22) : 0
    if (over > 0) for (const c of col) c.y -= over
  }
  return items
}

function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <path d={d} fill="none" stroke="#fff" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function CategoryChart({ categories, txns, period, leaf, dueExtra, colorOf, onMenu }: Props) {
  const [kind, setKind] = useState<Kind>('chi')
  const [detail, setDetail] = useState<Slice | null>(null)
  const [picked, setPicked] = useState<Picked | null>(null)
  const tree = useMemo(() => buildTree(categories, kind), [categories, kind])

  const found = tree
    .map((n) => ({
      id: n.category.id,
      name: n.category.name,
      ids: leafIds(n),
      value: period.reduce((s, m) => s + nodeTotal(n, m, leaf), 0),
    }))
    .filter((g) => g.value > 0)
    .sort((a, b) => b.value - a.value)
  const total = found.reduce((s, g) => s + g.value, 0)
  const slices: Slice[] = found.map((g, i) => {
    const look = groupLook(g.id, i)
    return {
      ...g,
      ...look,
      color: colorOf?.(g.id) ?? look.color,
      share: (g.value / total) * 100,
      start: (found.slice(0, i).reduce((s, x) => s + x.value, 0) / total) * 100,
    }
  })
  const title = kind === 'chi' ? 'Chi tiêu' : 'Thu nhập'

  const rows = detail
    ? detail.ids
        .map((id) => {
          const c = categories.find((x) => x.id === id)
          return { id, label: c ? pathOf(c, categories) : id, amount: sumIds([id], period, leaf) }
        })
        .filter((r) => r.amount !== 0)
        .sort((a, b) => b.amount - a.amount)
    : []

  return (
    <section className="card chart">
      <div className="seg" role="tablist" aria-label="Loại">
        <button className={kind === 'chi' ? 'on chi' : ''} onClick={() => setKind('chi')}>
          Chi
        </button>
        <button className={kind === 'thu' ? 'on thu' : ''} onClick={() => setKind('thu')}>
          Thu
        </button>
      </div>

      {total === 0 ? (
        <p className="muted empty">Chưa có giao dịch trong kỳ này.</p>
      ) : (
        <>
          <svg viewBox={`0 0 ${W} ${H}`} className="donut" role="img" aria-label={`${title} ${vnd(total)} đồng`}>
            <g transform={`rotate(-90 ${CX} ${CY})`}>
              {slices.map((s) => {
                // Chừa khe giữa các phần; phần rất nhỏ vẫn còn thấy được.
                const gap = slices.length > 1 ? Math.min(0.7, s.share / 3) : 0
                const len = Math.max(s.share - gap, 0.3)
                return (
                  <circle
                    key={s.id}
                    cx={CX}
                    cy={CY}
                    r={R}
                    fill="none"
                    stroke={s.color}
                    strokeWidth={STROKE}
                    pathLength={100}
                    strokeDasharray={`${len} ${100 - len}`}
                    strokeDashoffset={-s.start}
                    onClick={() => setDetail(s)}
                  >
                    <title>{`${s.name}: ${vnd(s.value)} ₫ (${percent(s.share)})`}</title>
                  </circle>
                )
              })}
            </g>
            <text x={CX} y={CY - 17} textAnchor="middle" className="donut-sub">
              {title}
            </text>
            <text x={CX} y={CY + 4} textAnchor="middle" className={`donut-total ${kind}`}>
              {vnd(total)}
            </text>
            <text x={CX} y={CY + 23} textAnchor="middle" className="donut-sub">
              {slices.length} danh mục
            </text>
            {labelsOf(slices).map(({ s, from, right, y }) => {
              const x = right ? 262 : 98
              return (
                <g key={s.id} onClick={() => setDetail(s)}>
                  <path d={`M${from.x},${from.y} L${right ? x - 4 : x + 4},${y}`} stroke={s.color} fill="none" />
                  <text x={x} y={y - 1} textAnchor={right ? 'start' : 'end'} className="donut-name">
                    {short(s.name)}
                  </text>
                  <text x={x} y={y + 15} textAnchor={right ? 'start' : 'end'} className="donut-pct" fill={s.color}>
                    {percent(s.share)}
                  </text>
                </g>
              )
            })}
          </svg>

          <ul className="cat-rows">
            {slices.map((s) => (
              <Press as="li" key={s.id} onLong={() => onMenu?.(s.id)}>
                <button onClick={() => setDetail(s)}>
                  <span className="cat-ico" style={{ background: s.color }}>
                    <Icon d={s.icon} />
                  </span>
                  <span className="cat-mid">
                    <span className="cat-line">
                      <span className="cat-name">{s.name}</span>
                      <b>{vnd(s.value)}</b>
                    </span>
                    <span className="cat-track">
                      <span style={{ width: `${Math.max(s.share, 1)}%`, background: s.color }} />
                    </span>
                  </span>
                  <span className="cat-pct">{percent(s.share)}</span>
                  <span className="cat-go" aria-hidden="true">
                    ›
                  </span>
                </button>
              </Press>
            ))}
          </ul>
        </>
      )}

      {kind === 'chi' && dueExtra !== 0 && (
        <p className="muted small">
          Chi ở đây {dueExtra > 0 ? 'nhiều' : 'ít'} hơn Bảng tháng {vnd(Math.abs(dueExtra))} ₫ do kỳ trả góp đến hạn chưa
          ghi.
        </p>
      )}

      {detail && (
        <div className="backdrop" onClick={() => setDetail(null)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-head">
              <div>
                <div className="sheet-title">{detail.name}</div>
                <div className="sheet-sub">
                  {rows.length} mục · {vnd(detail.value)} ₫
                </div>
              </div>
              <button className="close" onClick={() => setDetail(null)} aria-label="Đóng">
                ✕
              </button>
            </div>
            <ul className="txn-list">
              {rows.map((r) => (
                <Press
                  as="li"
                  key={r.id}
                  className="pick"
                  onLong={() => onMenu?.(r.id)}
                  onClick={() => setPicked({ title: r.label, months: period, ids: [r.id] })}
                >
                  <div className="t-main">{r.label}</div>
                  <div className="t-amt">{vnd(r.amount)}</div>
                </Press>
              ))}
            </ul>
          </div>
        </div>
      )}

      {picked && <TxnSheet picked={picked} txns={txns} categories={categories} onClose={() => setPicked(null)} />}
    </section>
  )
}
