/**
 * Свод цифр: Meta (расход, клики, заявки) плюс таблица (квалы, продажи, выручка).
 * Когорта: берём заявки, созданные в периоде, и смотрим, что с ними стало сейчас.
 * Продажа считается в период заявки, даже если случилась позже.
 */
import { eachDate, monthEnd, monthStart, addMonths } from './period'
import { makeAttributor } from './attribution'
import type { Dataset, Fact, Lead, Project } from './types'

export interface Totals {
  spend: number
  impressions: number
  clicks: number
  lpv: number
  /** Заявки по данным Meta (один тип действия) */
  leads: number
  /** Заявки в таблице */
  crmLeads: number
  quals: number
  sales: number
  revenue: number
}

export const zero = (): Totals => ({ spend: 0, impressions: 0, clicks: 0, lpv: 0, leads: 0, crmLeads: 0, quals: 0, sales: 0, revenue: 0 })

export function sum(list: Totals[]): Totals {
  const t = zero()
  for (const x of list) for (const k of Object.keys(t) as (keyof Totals)[]) t[k] += x[k]
  return t
}

export interface Derived { cpl: number | null; cpql: number | null; cps: number | null; romi: number | null; ctr: number | null }

const div = (a: number, b: number) => (b > 0 ? a / b : null)

export function derive(t: Totals): Derived {
  return {
    cpl: div(t.spend, t.leads),
    cpql: div(t.spend, t.quals),
    cps: div(t.spend, t.sales),
    romi: t.spend > 0 ? ((t.revenue - t.spend) / t.spend) * 100 : null,
    ctr: div(t.clicks * 100, t.impressions),
  }
}

export const hasActivity = (t: Totals) => t.spend > 0 || t.leads > 0 || t.crmLeads > 0

// ─── Направления ─────────────────────────────────────────────────────────────

export const OTHER = { id: 'other', name: 'Прочее', color: '#8A90A0' }

export function makeDirectionOf(project: Project): (campaignName: string) => string {
  // g и y делают RegExp «с памятью» и дают случайные промахи, убираем их
  const list = project.directions.map(d => ({ id: d.id, re: new RegExp(d.match.source, d.match.flags.replace(/[gy]/g, '')) }))
  return name => list.find(d => d.re.test(name))?.id ?? OTHER.id
}

export interface Range { from: string; to: string }
const inRange = (d: string, r: Range) => d >= r.from && d <= r.to

function addMeta(t: Totals, f: Fact) {
  t.spend += f.spend
  t.impressions += f.impressions
  t.clicks += f.clicks
  t.lpv += f.lpv
  t.leads += f.leads
}

function addLead(t: Totals, l: Lead) {
  t.crmLeads += 1
  if (l.status === 'qual' || l.status === 'won') t.quals += 1
  if (l.status === 'won') {
    t.sales += 1
    t.revenue += l.amount
  }
}

// ─── Модель периода ──────────────────────────────────────────────────────────

export interface Node {
  id: string
  name: string
  level: 'campaign' | 'adset' | 'ad'
  status: string
  directionId: string
  totals: Totals
  children: Node[]
}

export interface Model {
  total: Totals
  byDirection: Record<string, Totals>
  /** Заявки из таблицы, которые не удалось привязать к рекламе (только поля таблицы) */
  noUtm: Totals
  tree: Node[]
  /** Объявления с активностью, для креативов */
  ads: Node[]
}

export function buildModel(ds: Dataset, project: Project, range: Range): Model {
  const dirOf = makeDirectionOf(project)
  const attribute = makeAttributor(ds)
  const camp = new Map<string, Totals>()
  const adset = new Map<string, Totals>()
  const ad = new Map<string, Totals>()
  const slot = (m: Map<string, Totals>, id: string) => {
    let t = m.get(id)
    if (!t) m.set(id, (t = zero()))
    return t
  }

  for (const f of ds.adsetFacts) {
    if (!inRange(f.date, range)) continue
    addMeta(slot(camp, f.campaignId), f)
    addMeta(slot(adset, f.adsetId), f)
  }
  for (const f of ds.adFacts) if (f.adId && inRange(f.date, range)) addMeta(slot(ad, f.adId), f)

  const noUtm = zero()
  for (const l of ds.leads ?? []) {
    if (!inRange(l.createdAt, range)) continue
    const ref = attribute(l)
    if (!ref) { addLead(noUtm, l); continue }
    addLead(slot(camp, ref.campaignId), l)
    if (ref.adsetId) addLead(slot(adset, ref.adsetId), l)
    if (ref.adId) addLead(slot(ad, ref.adId), l)
  }

  const campName = new Map(ds.campaigns.map(c => [c.id, c.name]))
  const byDirection: Record<string, Totals> = {}
  for (const [id, t] of camp) {
    const d = dirOf(campName.get(id) ?? '')
    byDirection[d] = sum([byDirection[d] ?? zero(), t])
  }

  const node = (level: Node['level'], e: { id: string; name: string; status: string }, t: Totals, directionId: string, children: Node[]): Node =>
    ({ id: e.id, name: e.name, level, status: e.status, directionId, totals: t, children })
  const bySpend = (a: Node, b: Node) => b.totals.spend - a.totals.spend || b.totals.crmLeads - a.totals.crmLeads

  const ads: Node[] = []
  const tree = ds.campaigns
    .filter(c => camp.has(c.id) && hasActivity(camp.get(c.id)!))
    .map(c => {
      const dir = dirOf(c.name)
      const sets = ds.adsets
        .filter(s => s.campaignId === c.id && adset.has(s.id) && hasActivity(adset.get(s.id)!))
        .map(s => {
          const kids = ds.ads
            .filter(a => a.adsetId === s.id && ad.has(a.id) && hasActivity(ad.get(a.id)!))
            .map(a => node('ad', a, ad.get(a.id)!, dir, []))
            .sort(bySpend)
          ads.push(...kids)
          return node('adset', s, adset.get(s.id)!, dir, kids)
        })
        .sort(bySpend)
      return node('campaign', c, camp.get(c.id)!, dir, sets)
    })
    .sort(bySpend)

  return { total: sum([...Object.values(byDirection), noUtm]), byDirection, noUtm, tree, ads: ads.sort(bySpend) }
}

// ─── По дням и по месяцам ────────────────────────────────────────────────────

export interface Daily { dates: string[]; series: Record<string, { spend: number[]; leads: number[] }> }

/** Ряды по дням: «all» и по каждому направлению */
export function dailySeries(ds: Dataset, project: Project, range: Range): Daily {
  const dirOf = makeDirectionOf(project)
  const camp = new Map(ds.campaigns.map(c => [c.id, c.name]))
  const dates = eachDate(range.from, range.to)
  const idx = new Map(dates.map((d, i) => [d, i]))
  const ids = ['all', ...project.directions.map(d => d.id), OTHER.id]
  const series: Daily['series'] = Object.fromEntries(ids.map(id => [id, { spend: dates.map(() => 0), leads: dates.map(() => 0) }]))
  for (const f of ds.adsetFacts) {
    const i = idx.get(f.date)
    if (i === undefined) continue
    const dir = dirOf(camp.get(f.campaignId) ?? '')
    for (const id of ['all', dir]) {
      series[id].spend[i] += f.spend
      series[id].leads[i] += f.leads
    }
  }
  return { dates, series }
}

export interface History {
  months: string[]
  rows: { id: string; name: string; color: string; cap?: number; spend: number[]; leads: number[] }[]
}

/** Расход и заявки по месяцам и направлениям: n месяцев, последний это месяц endDate */
export function history(ds: Dataset, project: Project, endDate: string, n = 6): History {
  const dirOf = makeDirectionOf(project)
  const camp = new Map(ds.campaigns.map(c => [c.id, c.name]))
  const months = Array.from({ length: n }, (_, i) => addMonths(endDate, i - (n - 1)).slice(0, 7))
  const defs = [...project.directions, { ...OTHER, cplCap: undefined }]
  const rows = defs.map(d => ({ id: d.id, name: d.name, color: d.color, cap: d.cplCap, spend: months.map(() => 0), leads: months.map(() => 0) }))
  for (const f of ds.adsetFacts) {
    const mi = months.indexOf(f.date.slice(0, 7))
    if (mi < 0) continue
    const row = rows.find(r => r.id === dirOf(camp.get(f.campaignId) ?? ''))
    if (!row) continue
    row.spend[mi] += f.spend
    row.leads[mi] += f.leads
  }
  return { months, rows: rows.filter(r => r.spend.some(s => s > 0)) }
}

/** Итоги месяца, в котором лежит дата `upTo`: с первого числа по upTo */
export function monthToDate(ds: Dataset, project: Project, upTo: string) {
  const from = monthStart(upTo)
  const end = monthEnd(upTo)
  const m = buildModel(ds, project, { from, to: upTo < end ? upTo : end })
  const daysInMonth = Number(end.slice(8))
  return { key: upTo.slice(0, 7), model: m, dayOfMonth: Number(upTo.slice(8)), daysInMonth, closed: upTo >= end }
}

/** Заявки Meta по дням (для мини-графика направления): n последних дней до endDate */
export function sparkLeads(daily: Daily, dirId: string, n = 14): { date: string; v: number }[] {
  const s = daily.series[dirId]
  if (!s) return []
  const start = Math.max(0, daily.dates.length - n)
  return daily.dates.slice(start).map((date, i) => ({ date, v: s.leads[start + i] }))
}

