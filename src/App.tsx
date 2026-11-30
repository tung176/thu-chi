import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { DayView } from './DayView'
import { Entry } from './Entry'
import { MonthTable } from './MonthTable'
import { Overview } from './Overview'
import { Settings } from './Settings'
import { CATEGORIES } from './data/categories'
import { delCategory, loadCategories, loadTxns, putMany, putTxn, replaceSummary } from './lib/db'
import {
  autoSyncOn,
  countPending,
  getSyncState,
  pushNow,
  syncReady,
  type SyncStatus,
} from './lib/sync'
import { loanIntent, nextDay, withLoanEvent } from './lib/overdraft'
import { addMonths } from './lib/plan'
import { withDerived } from './lib/derived'
import { isUnclassified, reclassTarget } from './lib/reclass'
import { buildPhrases, hasMarks, unify } from './lib/phrases'
import type { Category, History, Txn } from './types'

type Tab = 'entry' | 'days' | 'overview' | 'table' | 'settings'

const pad = (n: number) => String(n).padStart(2, '0')

// Tháng hiện tại theo lịch của máy, tính một lần khi mở app.
const NOW = new Date()
const thisMonth = `${NOW.getFullYear()}-${pad(NOW.getMonth() + 1)}`
const todayStr = `${thisMonth}-${pad(NOW.getDate())}`

/**
 * Danh mục của bản app (nhóm, tên, cách xếp) luôn lấy theo code để cập nhật được khi app đổi;
 * danh mục bạn tự tạo (u-...) giữ nguyên từ bộ nhớ trong máy.
 */
function mergeCategories(stored: Category[]): Category[] {
  const seeded = new Set(CATEGORIES.map((c) => c.id))
  return [...CATEGORIES, ...stored.filter((c) => !seeded.has(c.id))]
}

/** Mọi tháng từ tháng đầu có dữ liệu đến tháng hiện tại của lịch. */
function monthRange(first: string, last: string): string[] {
  const out: string[] = []
  let y = Number(first.slice(0, 4))
  let m = Number(first.slice(5))
  const ly = Number(last.slice(0, 4))
  const lm = Number(last.slice(5))
  while (y < ly || (y === ly && m <= lm)) {
    out.push(`${y}-${pad(m)}`)
    m++
    if (m > 12) {
      m = 1
      y++
    }
  }
  return out
}

export default function App() {
  const [tab, setTab] = useState<Tab>('entry')
  const [categories, setCategories] = useState<Category[]>(CATEGORIES)
  const [txns, setTxns] = useState<Txn[] | null>(null)
  const [started, setStarted] = useState(false)
  const [error, setError] = useState('')

  const importHistory = async (h: History) => {
    await replaceSummary(h.txns)
    setCategories(mergeCategories(await loadCategories()))
    setTxns((await loadTxns()).filter((t) => !t.deleted))
  }

  // Mở app: đọc dữ liệu trong máy. Khi chạy `npm run dev` thì nạp lại data/history.json.
  useEffect(() => {
    let alive = true
    ;(async () => {
      if (import.meta.env.DEV) {
        try {
          const r = await fetch('/__data/history.json')
          if (r.ok && alive) {
            await importHistory((await r.json()) as History)
            return
          }
        } catch {
          // không có file thì dùng dữ liệu đã lưu
        }
      }
      const [t, c] = await Promise.all([loadTxns(), loadCategories()])
      if (!alive) return
      if (c.length > 0) setCategories(mergeCategories(c))
      setTxns(t.filter((x) => !x.deleted))
    })().catch((e) => window.__fatal?.('Không đọc được dữ liệu trong máy.', e))
    return () => {
      alive = false
    }
  }, [])

  const onPick = async (file: File | undefined) => {
    if (!file) return
    try {
      await importHistory(JSON.parse(await file.text()) as History)
      setError('')
    } catch {
      setError('Không đọc được file này. Hãy chọn file history.json.')
    }
  }

  /** Đọc lại dữ liệu từ bộ nhớ trong máy (sau khi nhập file sao lưu). */
  const reload = async () => {
    const [t, c] = await Promise.all([loadTxns(), loadCategories()])
    setCategories(mergeCategories(c))
    setTxns(t.filter((x) => !x.deleted))
  }

  const addTxn = (raw: Txn) => {
    // Gõ không dấu mà trước đây đã ghi cụm đó có dấu thì lưu bản có dấu.
    const t = { ...raw, note: unify(raw.note, buildPhrases(txns ?? [])) }
    setTxns((cur) => [...(cur ?? []), t])
    void putTxn(t)
  }

  const addCategory = (c: Category) => {
    setCategories((cur) => (cur.some((x) => x.id === c.id) ? cur.map((x) => (x.id === c.id ? c : x)) : [...cur, c]))
    void putMany('categories', [c])
  }

  const removeCategory = (id: string) => {
    setCategories((cur) => cur.filter((c) => c.id !== id))
    void delCategory(id)
  }

  const updateTxn = (t: Txn) => {
    setTxns((cur) => (cur ?? []).map((x) => (x.id === t.id ? t : x)))
    void putTxn(t)
  }

  const deleteTxn = (id: string) => {
    const t = txns?.find((x) => x.id === id)
    if (!t) return
    setTxns((cur) => (cur ?? []).filter((x) => x.id !== id))
    void putTxn({ ...t, deleted: true, updatedAt: Date.now() })
  }

  // Một lần khi mở app: khoản vay thấu chi lỡ ghi nhầm vào Chi thì chuyển sang mục Thấu chi (không tính vào Chi).
  const migrated = useRef(false)
  useEffect(() => {
    if (!txns || migrated.current) return
    migrated.current = true
    let od = categories.find((c) => c.overdraft)
    let changed = false
    const gone = new Set<string>()
    const goneTxn = new Set<string>()
    for (const t of txns) {
      if (t.summary || t.deleted) continue
      const cat = categories.find((c) => c.id === t.categoryId)
      if (!cat || !cat.id.startsWith('u-') || cat.overdraft) continue
      if (loanIntent(t.note) !== 'draw') continue
      od = withLoanEvent(od, { date: nextDay(t.date), amount: t.amount })
      changed = true
      deleteTxn(t.id)
      goneTxn.add(t.id)
      gone.add(cat.id)
    }
    if (changed && od) addCategory(od)
    // Mục tự tạo ra từ khoản đó (tên giống câu đã gõ) giờ rỗng thì bỏ đi.
    for (const id of gone) {
      if (!txns.some((x) => x.categoryId === id && !x.deleted && !goneTxn.has(x.id))) removeCategory(id)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [txns])

  // Một lần: cột tháng M trong file cũ là khoản thu chi của bảng tháng M nhưng thực hiện ở tháng M+1
  // (nhận lương tháng M, tiêu tháng M+1). Dời mọi số tổng hợp sang ngày 01 của tháng sau.
  // Khoản đã dời (ngày 01) thì không dời lại.
  const shifted = useRef(false)
  useEffect(() => {
    if (!txns || shifted.current) return
    shifted.current = true
    for (const t of txns) {
      if (!t.summary || t.deleted) continue
      if (Number(t.date.slice(8)) < 28) continue
      updateTxn({ ...t, date: addMonths(t.date.slice(0, 7), 1) + '-01', updatedAt: Date.now() })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [txns])

  // Một lần: khoản cũ đang ở "Chưa phân loại" mà anh đã dặn mục đúng thì chuyển sang mục đó; mục tự tạo bị bỏ trống thì xóa.
  const reclassed = useRef(false)
  useEffect(() => {
    if (!txns || reclassed.current) return
    reclassed.current = true
    const moved = new Set<string>()
    const from = new Set<string>()
    // Lần đầu (v2): mọi khoản Chi còn ở "Chưa phân loại" mà không có quy tắc riêng thì xếp vào Tiền ăn gia đình (chi tiêu bố mẹ), theo lời anh.
    let sweep = false
    try {
      sweep = localStorage.getItem('tc-sweep-v2') !== '1'
      if (sweep) localStorage.setItem('tc-sweep-v2', '1')
    } catch {
      sweep = false
    }
    for (const t of txns) {
      if (t.deleted) continue
      const cat = categories.find((c) => c.id === t.categoryId)
      if (!isUnclassified(cat, categories)) continue
      const target = t.summary ? null : reclassTarget(t.note)
      const dest = target ?? (sweep && cat?.kind !== 'thu' ? 'chi-angd' : null)
      if (!dest || t.categoryId === dest) continue
      updateTxn({ ...t, categoryId: dest, updatedAt: Date.now() })
      moved.add(t.id)
      from.add(t.categoryId)
    }
    for (const id of from) {
      if (!id.startsWith('u-')) continue
      if (!txns.some((x) => x.categoryId === id && !x.deleted && !moved.has(x.id))) removeCategory(id)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [txns])

  // Khoản cũ ghi không dấu: khi đã có đúng một cách viết có dấu của cả cụm thì sửa theo, để một cụm chỉ có một cách viết.
  useEffect(() => {
    if (!txns) return
    const phrases = buildPhrases(txns)
    for (const t of txns) {
      if (t.summary || t.deleted || !t.note || hasMarks(t.note)) continue
      const note = unify(t.note, phrases)
      if (note !== t.note) updateTxn({ ...t, note, updatedAt: Date.now() })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [txns])

  // ----- Sao lưu lên Google Sheets (nếu đã nhập địa chỉ Apps Script trong Cài đặt) -----
  const [sync, setSync] = useState<SyncStatus>(() => ({
    phase: syncReady() ? 'idle' : 'off',
    at: getSyncState().lastAt,
    msg: '',
    pending: 0,
  }))
  const syncing = useRef(false)

  const runSync = useCallback(async (force = false) => {
    if (!syncReady() || syncing.current) return
    if (!navigator.onLine) {
      setSync((s) => ({ ...s, phase: 'idle', msg: 'Chưa có mạng, sẽ sao lưu sau.' }))
      return
    }
    syncing.current = true
    setSync((s) => ({ ...s, phase: 'syncing', msg: '' }))
    try {
      await pushNow(force)
      setSync({ phase: 'ok', at: getSyncState().lastAt, msg: '', pending: await countPending() })
    } catch (e) {
      setSync((s) => ({ ...s, phase: 'error', msg: e instanceof Error ? e.message : 'Lỗi sao lưu.' }))
    } finally {
      syncing.current = false
    }
  }, [])

  const syncConfigChanged = useCallback(() => {
    setSync((s) => ({ ...s, phase: syncReady() ? 'idle' : 'off', msg: '', at: getSyncState().lastAt }))
  }, [])

  // Mỗi lần dữ liệu đổi (và khi mở app): đợi 3 giây rồi đẩy lên Sheet. Có mạng lại thì tự đẩy tiếp.
  useEffect(() => {
    if (!txns || !syncReady() || !autoSyncOn()) return
    void countPending().then((p) => setSync((s) => ({ ...s, pending: p })))
    const timer = setTimeout(() => void runSync(), 3000)
    return () => clearTimeout(timer)
  }, [txns, categories, runSync])

  useEffect(() => {
    const onOnline = () => {
      if (autoSyncOn()) void runSync()
    }
    window.addEventListener('online', onOnline)
    return () => window.removeEventListener('online', onOnline)
  }, [runSync])

  const syncLabel = (() => {
    if (sync.phase === 'off') return ''
    if (sync.phase === 'syncing') return 'Đang sao lưu…'
    if (sync.phase === 'error') return 'Lỗi sao lưu'
    if (sync.pending > 0) return `Chờ sao lưu ${sync.pending}`
    if (sync.at) {
      const d = new Date(sync.at)
      return `Đã sao lưu ${pad(d.getHours())}:${pad(d.getMinutes())}`
    }
    return 'Chưa sao lưu'
  })()

  // ----- Có bản mới của app trên mạng: báo để bạn bấm cập nhật (không tự tải lại khi bạn đang gõ) -----
  const [newVersion, setNewVersion] = useState(false)
  useEffect(() => {
    if (!import.meta.env.PROD) return
    const current = [...document.scripts]
      .map((s) => s.src)
      .find((s) => /assets\/index-[^/]+\.js/.test(s))
      ?.match(/index-[^/]+\.js/)?.[0]
    if (!current) return
    const check = async () => {
      try {
        // Tham số v để yêu cầu này luôn đi thẳng ra mạng, không bị lấy từ bộ nhớ đệm.
        const r = await fetch(`${import.meta.env.BASE_URL}index.html?v=${Date.now()}`, { cache: 'no-store' })
        const m = (await r.text()).match(/assets\/(index-[^"']+\.js)/)
        if (m && m[1] !== current) setNewVersion(true)
      } catch {
        // không có mạng thì thôi
      }
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') void check()
    }
    document.addEventListener('visibilitychange', onVisible)
    void check()
    const timer = setInterval(check, 30 * 60 * 1000)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      clearInterval(timer)
    }
  }, [])

  const { months, latest } = useMemo(() => {
    if (!txns || txns.length === 0) return { months: [thisMonth], latest: thisMonth }
    const ms = txns.map((t) => t.date.slice(0, 7)).sort()
    const lastData = ms[ms.length - 1]
    return {
      months: monthRange(ms[0] < thisMonth ? ms[0] : thisMonth, thisMonth > lastData ? thisMonth : lastData),
      // Khoản ghi trước cho tháng sau không làm các màn tự nhảy sang tháng đó.
      latest: lastData > thisMonth ? thisMonth : lastData,
    }
  }, [txns])

  // Số liệu để xem: thêm vay/trả thấu chi và kỳ trả góp đến hạn (không lưu, không đồng bộ).
  const viewTxns = useMemo(() => withDerived(categories, txns ?? [], thisMonth), [categories, txns])

  if (txns === null) return <div className="app"><p className="hint">Đang tải…</p></div>

  if (txns.length === 0 && !started) {
    return (
      <div className="app">
        <header className="topbar"><h1>Thu Chi</h1></header>
        <div className="page">
          <p className="hint">
            Chưa có dữ liệu. Bạn có thể nạp lịch sử đã chuyển từ Google Sheet (history.json), hoặc bắt đầu ghi mới.
          </p>
          <input type="file" accept="application/json,.json" onChange={(e) => onPick(e.target.files?.[0])} />
          {error && <p className="chi">{error}</p>}
          <p>
            <button className="save thu" onClick={() => setStarted(true)}>Bắt đầu ghi mới</button>
          </p>
        </div>
      </div>
    )
  }

  const title =
    tab === 'entry'
      ? 'Nhập'
      : tab === 'days'
        ? 'Theo ngày'
        : tab === 'overview'
          ? 'Tổng quan'
          : tab === 'table'
            ? 'Bảng tháng'
            : 'Cài đặt'

  return (
    <div className="app">
      {newVersion && (
        <div className="update-bar" role="status">
          <span>Có bản mới của app.</span>
          <button onClick={() => window.location.reload()}>Cập nhật</button>
        </div>
      )}
      <header className="topbar">
        <h1>{title}</h1>
        {syncLabel && (
          <button className={`sync-pill ${sync.phase}`} onClick={() => setTab('settings')} title={sync.msg}>
            {syncLabel}
          </button>
        )}
        <button
          className={`gear ${tab === 'settings' ? 'on' : ''}${syncLabel ? '' : ' push'}`}
          onClick={() => setTab('settings')}
          aria-label="Cài đặt"
        >
          ⚙
        </button>
      </header>
      <main className="main">
        {tab === 'entry' && (
          <Entry
            categories={categories}
            txns={txns}
            onAdd={addTxn}
            onUpdate={updateTxn}
            onDelete={deleteTxn}
            onAddCategory={addCategory}
            onRemoveCategory={removeCategory}
          />
        )}
        {tab === 'days' && (
          <DayView
            categories={categories}
            txns={viewTxns}
            realTxns={txns}
            months={months}
            thisMonth={thisMonth}
            today={todayStr}
            onUpdate={updateTxn}
          />
        )}
        {tab === 'overview' && (
          <Overview
            categories={categories}
            txns={viewTxns}
            realTxns={txns}
            months={months}
            initialMonth={latest}
            thisMonth={thisMonth}
            today={todayStr}
            onAdd={addTxn}
            onAddCategory={addCategory}
            onRemoveCategory={removeCategory}
          />
        )}
        {tab === 'table' && (
          <>
            <p className="hint">Vuốt ngang để xem các tháng. Chạm tên nhóm để mở/gập, chạm một ô số để xem giao dịch.</p>
            <MonthTable categories={categories} txns={viewTxns} months={months} currentMonth={thisMonth} />
          </>
        )}
        {tab === 'settings' && (
          <Settings
            onImported={reload}
            sync={sync}
            onSyncNow={(force) => runSync(force)}
            onSyncConfigChanged={syncConfigChanged}
          />
        )}
      </main>
      <nav className="tabbar">
        <button className={tab === 'entry' ? 'on' : ''} onClick={() => setTab('entry')}>
          Nhập
        </button>
        <button className={tab === 'days' ? 'on' : ''} onClick={() => setTab('days')}>
          Theo ngày
        </button>
        <button className={tab === 'overview' ? 'on' : ''} onClick={() => setTab('overview')}>
          Tổng quan
        </button>
        <button className={tab === 'table' ? 'on' : ''} onClick={() => setTab('table')}>
          Bảng tháng
        </button>
      </nav>
    </div>
  )
}
