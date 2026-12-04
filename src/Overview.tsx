import { useMemo, useState } from 'react'
import type { Category, Txn } from './types'
import { buildTree, kindTotal, sumByLeafMonth, vnd } from './lib/aggregate'
import { computeGap, GAPS } from './lib/overview'
import { CategoryChart } from './CategoryChart'
import { Debts } from './Debts'
import { balanceOn, interestTo } from './lib/overdraft'
import { planStatuses } from './lib/plan'
import { LAUNDRY_ELEC_ID, laundryElecByMonth, type MeterRecord } from './lib/meter'

interface Props {
  meter: MeterRecord[]
  categories: Category[]
  txns: Txn[]
  /** Giao dịch thật đã lưu (không gồm số suy ra), dùng cho phần nợ. */
  realTxns: Txn[]
  /** Mọi tháng có thể xem, từ cũ đến mới (gồm cả tháng hiện tại dù chưa có số). */
  months: string[]
  /** Tháng mở lên đầu tiên (tháng gần nhất có dữ liệu). */
  initialMonth: string
  thisMonth: string
  today: string
  onAdd: (t: Txn) => void
  onAddCategory: (c: Category) => void
  onRemoveCategory: (id: string) => void
  colorOf?: (id: string) => string | undefined
  onMenu?: (id: string) => void
}

const monthTitle = (m: string) => `Tháng ${Number(m.slice(5))}/${m.slice(0, 4)}`

export function Overview({
  meter,
  categories,
  txns,
  realTxns,
  months,
  initialMonth,
  thisMonth,
  today,
  onAdd,
  onAddCategory,
  onRemoveCategory,
  colorOf,
  onMenu,
}: Props) {
  const leaf = useMemo(() => sumByLeafMonth(txns), [txns])
  const realLeaf = useMemo(() => sumByLeafMonth(realTxns), [realTxns])
  // Chỉ dùng cho phần so sánh: thêm điện giặt là, không tính vào tổng Chi.
  const gapLeaf = useMemo(() => {
    const m = new Map(leaf)
    for (const [month, v] of laundryElecByMonth(meter)) m.set(`${LAUNDRY_ELEC_ID}|${month}`, v)
    return m
  }, [leaf, meter])
  const thuTree = useMemo(() => buildTree(categories, 'thu'), [categories])
  const chiTree = useMemo(() => buildTree(categories, 'chi'), [categories])

  const [mode, setMode] = useState<'month' | 'year'>('month')
  const [month, setMonth] = useState(initialMonth)
  const year = month.slice(0, 4)

  const period = useMemo(
    () => (mode === 'month' ? [month] : months.filter((m) => m.startsWith(year))),
    [mode, month, months, year],
  )

  const idx = months.indexOf(month)
  const years = [...new Set(months.map((m) => m.slice(0, 4)))]
  const canPrev = mode === 'month' ? idx > 0 : years.indexOf(year) > 0
  const canNext = mode === 'month' ? idx < months.length - 1 : years.indexOf(year) < years.length - 1

  const go = (dir: -1 | 1) => {
    if (mode === 'month') setMonth(months[idx + dir])
    else {
      const ny = years[years.indexOf(year) + dir]
      // Giữ nguyên số tháng nếu có, không thì lấy tháng cuối có trong năm đó.
      const same = `${ny}-${month.slice(5)}`
      setMonth(months.includes(same) ? same : months.filter((m) => m.startsWith(ny)).slice(-1)[0])
    }
  }

  const sumKind = (tree: ReturnType<typeof buildTree>) =>
    period.reduce((s, m) => s + kindTotal(tree, m, leaf), 0)
  const thu = sumKind(thuTree)
  const chi = sumKind(chiTree)
  const left = thu - chi

  return (
    <div className="page">
      <div className="ov-head">
        <button className="nav" disabled={!canPrev} onClick={() => go(-1)} aria-label="Kỳ trước">
          ‹
        </button>
        <div className="ov-title">{mode === 'month' ? monthTitle(month) : `Cả năm ${year}`}</div>
        <button className="nav" disabled={!canNext} onClick={() => go(1)} aria-label="Kỳ sau">
          ›
        </button>
      </div>

      <div className="seg" role="tablist">
        <button className={mode === 'month' ? 'on' : ''} onClick={() => setMode('month')}>
          Tháng
        </button>
        <button className={mode === 'year' ? 'on' : ''} onClick={() => setMode('year')}>
          Cả năm
        </button>
      </div>

      {(() => {
        const od = categories.find((c) => c.overdraft)?.overdraft
        const plans = planStatuses(categories, realTxns, thisMonth)
        const odOwed = od ? balanceOn(od, today) : 0
        const odInterest = od ? interestTo(od, today).interest : 0
        const planOwed = plans.reduce((s, p) => s + p.remaining * p.plan.perMonth, 0)
        if (!od && plans.length === 0) return null
        return (
          <div className="card">
            <div className="card-head">
              <h2>Nợ ngắn hạn đang còn</h2>
              <b className="chi">{vnd(odOwed + odInterest + planOwed)} ₫</b>
            </div>
            {od && (
              <div className="plan-sub muted small">
                Thấu chi: gốc {vnd(odOwed)} ₫ + lãi tạm tính {vnd(odInterest)} ₫
              </div>
            )}
            {plans.map((p) => (
              <div className="plan-sub muted small" key={p.category.id}>
                {p.category.name}: còn {p.remaining} kỳ · {vnd(p.remaining * p.plan.perMonth)} ₫
              </div>
            ))}
          </div>
        )
      })()}

      <div className="tiles">
        <div className="tile">
          <span className="tile-ico thu" aria-hidden="true">
            <Arrow d="M16 8 8 16M8 9v7h7" />
          </span>
          <div className="tile-l">Thu</div>
          <div className="tile-v thu">{vnd(thu)}</div>
        </div>
        <div className="tile chi-tint">
          <span className="tile-ico chi" aria-hidden="true">
            <Arrow d="M8 16 16 8M9 8h7v7" />
          </span>
          <div className="tile-l">Chi</div>
          <div className="tile-v chi">{vnd(chi)}</div>
        </div>
        <div className="tile wide">
          <div className="tile-l">Còn lại</div>
          <div className={`tile-v big ${left < 0 ? 'chi' : 'thu'}`}>
            {left < 0 ? '−' : '+'}
            {vnd(Math.abs(left))}
          </div>
        </div>
      </div>

      <CategoryChart
        categories={categories}
        txns={txns}
        period={period}
        leaf={leaf}
        dueExtra={chi - period.reduce((s, m) => s + kindTotal(chiTree, m, realLeaf), 0)}
        colorOf={colorOf}
        onMenu={onMenu}
      />

      <h2 className="sec">So sánh thu và chi</h2>
      {GAPS.map((g) => {
        const r = computeGap(g, period, gapLeaf, categories)
        const max = Math.max(r.inAmt, r.outAmt, 1)
        const worse = r.diff > 0
        return (
          <div className="gap-card" key={g.key}>
            <div className="gap-title">{g.title}</div>
            <GapBar label={g.inLabel} amount={r.inAmt} pct={(r.inAmt / max) * 100} color="var(--thu)" />
            <GapBar label={g.outLabel} amount={r.outAmt} pct={(r.outAmt / max) * 100} color="var(--chi)" />
            {r.missing ? (
              <div className="gap-res muted">Chưa đủ số liệu: chưa có {r.missing} trong kỳ này.</div>
            ) : (
              <div className={`gap-res ${worse ? 'chi' : 'thu'}`}>
                {r.diff === 0 ? 'Cân bằng' : `${worse ? g.worse : g.better} ${vnd(Math.abs(r.diff))}`}
                {r.coverPct !== null && (
                  <span className="muted"> · bên thu bù được {r.coverPct}% bên chi</span>
                )}
              </div>
            )}
          </div>
        )
      })}

      <Debts
        categories={categories}
        txns={realTxns}
        thisMonth={thisMonth}
        today={today}
        onAdd={onAdd}
        onAddCategory={onAddCategory}
        onRemoveCategory={onRemoveCategory}
      />
    </div>
  )
}

function Arrow({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20">
      <path d={d} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function GapBar({
  label,
  amount,
  pct,
  color,
}: {
  label: string
  amount: number
  pct: number
  color: string
}) {
  return (
    <div className="gb">
      <div className="gb-row">
        <span>{label}</span>
        <span className="gb-amt">{vnd(amount)}</span>
      </div>
      <div className="gb-track">
        <div className="gb-fill" style={{ width: `${Math.max(pct, amount > 0 ? 1 : 0)}%`, background: color }} />
      </div>
    </div>
  )
}
