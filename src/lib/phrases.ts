// Gợi ý nội dung và thống nhất cách viết: "an sang" gợi ý "ăn sáng".
// Nguồn chính là các nội dung đã ghi, nên cụm từ mới tự có trong gợi ý mà không cần lưu danh sách riêng.
import type { Category, Kind, Txn } from '../types'
import { KEYWORDS } from '../data/keywords'
import { normalize } from './match'

/** Cách viết thường, giữ nguyên dấu: dùng để biết hai nội dung có phải cùng một cụm từ. */
const lowerKey = (s: string) => s.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim()

export const hasMarks = (s: string) => /\p{M}|đ/u.test(s.normalize('NFD').toLowerCase())

interface Variant {
  /** Cách viết hay dùng nhất của biến thể này (kể cả chữ hoa, chữ thường). */
  text: string
  marked: boolean
  count: number
  last: string
  spellings: Map<string, number>
  kinds: Set<Kind>
}

/** Gom nội dung đã ghi theo dạng không dấu; mỗi nhóm gồm các cách viết khác nhau. */
export type Phrases = Map<string, Map<string, Variant>>

export function buildPhrases(txns: Txn[], categories: Category[] = []): Phrases {
  const kindOf = new Map(categories.map((c) => [c.id, c.kind]))
  const out: Phrases = new Map()
  for (const t of txns) {
    if (t.summary || t.deleted) continue
    const text = t.note.replace(/\s+/g, ' ').trim()
    const base = normalize(text)
    if (!base) continue
    const group = out.get(base) ?? new Map<string, Variant>()
    out.set(base, group)
    const key = lowerKey(text)
    const v = group.get(key) ?? { text, marked: hasMarks(text), count: 0, last: '', spellings: new Map(), kinds: new Set<Kind>() }
    group.set(key, v)
    v.count += 1
    const when = `${t.date} ${t.time}`
    if (when > v.last) v.last = when
    const n = (v.spellings.get(text) ?? 0) + 1
    v.spellings.set(text, n)
    if (n >= (v.spellings.get(v.text) ?? 0)) v.text = text
    const k = kindOf.get(t.categoryId)
    if (k) v.kinds.add(k)
  }
  return out
}

/**
 * Cách viết sẽ được lưu.
 * - Gõ không dấu: chỉ tự thêm dấu khi trước đây đúng MỘT cách viết có dấu khớp cả cụm. Có hai cách trở lên
 *   (ví dụ "mua cá" và "mua cà") thì giữ nguyên, không đoán.
 * - Gõ có dấu: dùng lại đúng chữ hoa, chữ thường đã quen của cụm đó.
 */
export function unify(note: string, phrases: Phrases): string {
  const text = note.replace(/\s+/g, ' ').trim()
  const group = phrases.get(normalize(text))
  if (!group) return note
  if (hasMarks(text)) return group.get(lowerKey(text))?.text ?? note
  const marked = [...group.values()].filter((v) => v.marked)
  return marked.length === 1 ? marked[0].text : note
}

/** Từ điển có sẵn trong app: chỉ để gợi ý khi đang gõ, không bao giờ tự sửa chữ đã gõ. */
const DICT = Object.entries(KEYWORDS).flatMap(([id, words]) =>
  words.filter((w) => w.includes(' ') && hasMarks(w)).map((text) => ({ id, text })),
)

/** Mỗi từ đang gõ phải là phần đầu của một từ trong cụm, theo đúng thứ tự. */
function matches(query: string[], phrase: string[]): boolean {
  let i = 0
  for (const w of phrase) if (i < query.length && w.startsWith(query[i])) i += 1
  return i === query.length
}

export function suggestNotes(typed: string, phrases: Phrases, categories: Category[], kind: Kind, limit = 6): string[] {
  const q = normalize(typed)
  const words = q ? q.split(' ') : []
  const found: { text: string; head: number; mine: number; count: number; last: string }[] = []
  for (const [base, group] of phrases) {
    if (words.length && !matches(words, base.split(' '))) continue
    const all = [...group.values()]
    const marked = all.filter((v) => v.marked)
    // Đã có bản có dấu thì không gợi ý bản không dấu nữa.
    for (const v of marked.length ? marked : all) {
      if (v.kinds.size && !v.kinds.has(kind)) continue
      const count = marked.length === 1 ? all.reduce((s, x) => s + x.count, 0) : v.count
      found.push({ text: v.text, head: base.startsWith(q) ? 1 : 0, mine: 1, count, last: v.last })
    }
  }
  if (words.length) {
    const kindOf = new Map(categories.map((c) => [c.id, c.kind]))
    for (const d of DICT) {
      const base = normalize(d.text)
      if (kindOf.get(d.id) !== kind || phrases.has(base) || !matches(words, base.split(' '))) continue
      found.push({ text: d.text, head: base.startsWith(q) ? 1 : 0, mine: 0, count: 0, last: '' })
    }
  }
  found.sort((a, b) => b.mine - a.mine || b.head - a.head || b.count - a.count || b.last.localeCompare(a.last))
  const current = lowerKey(typed)
  return [...new Set(found.map((f) => f.text))].filter((t) => lowerKey(t) !== current).slice(0, limit)
}
