/** Период в адресе страницы: ?p=7d или ?from=ГГГГ-ММ-ДД&to=ГГГГ-ММ-ДД. Все даты это строки ГГГГ-ММ-ДД. */

export interface Period { key: string; from: string; to: string; label: string }

export const PRESETS = [
  { key: 'month', label: 'Этот месяц' },
  { key: 'prev', label: 'Прошлый месяц' },
  { key: '7d', label: '7 дней' },
  { key: '30d', label: '30 дней' },
]

const ISO = /^\d{4}-\d{2}-\d{2}$/
const toIso = (d: Date) => d.toISOString().slice(0, 10)
const fromIso = (s: string) => new Date(s + 'T00:00:00Z')

export function today(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function addDays(iso: string, n: number): string {
  const d = fromIso(iso)
  d.setUTCDate(d.getUTCDate() + n)
  return toIso(d)
}

export function daysBetween(a: string, b: string): number {
  return Math.round((fromIso(b).getTime() - fromIso(a).getTime()) / 86400000)
}

export const monthStart = (iso: string) => iso.slice(0, 7) + '-01'

export function monthEnd(iso: string): string {
  const d = fromIso(monthStart(iso))
  d.setUTCMonth(d.getUTCMonth() + 1)
  d.setUTCDate(0)
  return toIso(d)
}

export function addMonths(iso: string, n: number): string {
  const d = fromIso(monthStart(iso))
  d.setUTCMonth(d.getUTCMonth() + n)
  return toIso(d)
}

export function eachDate(from: string, to: string): string[] {
  const out: string[] = []
  for (let d = from; d <= to && out.length < 800; d = addDays(d, 1)) out.push(d)
  return out
}

type Params = Record<string, string | string[] | undefined>
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

export function parsePeriod(sp: Params): Period {
  const now = today()
  const from = one(sp.from)
  const to = one(sp.to)
  if (from && to && ISO.test(from) && ISO.test(to) && from <= to && daysBetween(from, to) < 400) {
    return { key: 'custom', from, to, label: `${from.slice(8)}.${from.slice(5, 7)}.${from.slice(0, 4)} – ${to.slice(8)}.${to.slice(5, 7)}.${to.slice(0, 4)}` }
  }
  switch (one(sp.p)) {
    case 'prev': {
      const start = addMonths(now, -1)
      return { key: 'prev', from: start, to: monthEnd(start), label: 'Прошлый месяц' }
    }
    case '7d': return { key: '7d', from: addDays(now, -6), to: now, label: '7 дней' }
    case '30d': return { key: '30d', from: addDays(now, -29), to: now, label: '30 дней' }
    default: return { key: 'month', from: monthStart(now), to: now, label: 'Этот месяц' }
  }
}

/** Предыдущий период такой же длины, сразу перед выбранным */
export function prevRange(p: { from: string; to: string }): { from: string; to: string } {
  const len = daysBetween(p.from, p.to) + 1
  return { from: addDays(p.from, -len), to: addDays(p.from, -1) }
}

/** Query-строка периода для ссылок (пустая строка для периода по умолчанию) */
export function periodQuery(sp: Params): string {
  const q = new URLSearchParams()
  for (const k of ['p', 'from', 'to']) {
    const v = one(sp[k])
    if (v) q.set(k, v)
  }
  return q.toString()
}
