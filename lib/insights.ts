/**
 * Выводы для экранов «Карты»: сводные цифры, карточки «что трогать сегодня», статус направлений,
 * продажи по дням из таблицы. Только расчёт, без разметки.
 */
import { change, money, romiText } from './format'
import { derive, makeDirectionOf, type Model, type Node, type Range, type Totals } from './metrics'
import { makeAttributor } from './attribution'
import { eachDate } from './period'
import type { Dataset, Plan, Project } from './types'

export interface Kpi extends Totals { cpl: number | null; cpql: number | null; cps: number | null; romi: number | null; ctr: number | null }
export const kpi = (t: Totals): Kpi => ({ ...t, ...derive(t) })

/** Изменение в процентах к прошлому периоду, null если сравнивать не с чем */
export function deltaPct(cur: number | null, prev: number | null): number | null {
  if (cur == null || prev == null || prev === 0) return null
  return ((cur - prev) / Math.abs(prev)) * 100
}

// ─── Что трогать сегодня ─────────────────────────────────────────────────────

export interface Alert { level: 'r' | 'y' | 'g'; label: string; title: string; text: string; href: string }

function flatten(tree: Node[]): { node: Node; level: Node['level'] }[] {
  const out: { node: Node; level: Node['level'] }[] = []
  const walk = (n: Node) => { out.push({ node: n, level: n.level }); n.children.forEach(walk) }
  tree.forEach(walk)
  return out
}

/** До четырёх карточек: срочно, проверить CPL, проверить продажи, хорошо */
export function alerts(model: Model, prev: Model, project: Project, sheet: boolean, base: string): Alert[] {
  const cur = project.currency
  const T = kpi(model.total)
  const caps = new Map(project.directions.map(d => [d.id, d.cplCap]))
  const out: Alert[] = []
  const camps = model.tree

  // Срочно: кампания тратит заметные деньги без продаж (или без заявок, если таблицы нет)
  const burnLimit = Math.max(T.cps ?? 0, model.total.spend * 0.08)
  const burning = camps
    .filter(c => (sheet ? c.totals.sales === 0 && c.totals.spend >= burnLimit : c.totals.leads === 0 && c.totals.spend >= 2 * (T.cpl ?? Infinity)))
    .sort((a, b) => b.totals.spend - a.totals.spend)[0]
  if (burning) out.push({ level: 'r', label: 'Срочно', title: burning.name, text: `${money(burning.totals.spend, cur, 0)} расхода и ни одной ${sheet ? 'продажи' : 'заявки'}`, href: `${base}/campaigns?dir=${burning.directionId}` })

  // Проверить: группа с CPL выше потолка направления, самая дорогая
  const over = flatten(camps)
    .filter(x => x.level === 'adset')
    .map(x => ({ n: x.node, cpl: derive(x.node.totals).cpl, cap: caps.get(x.node.directionId) }))
    .filter(x => x.cap != null && x.cpl != null && x.cpl > x.cap)
    .sort((a, b) => b.n.totals.spend - a.n.totals.spend)[0]
  if (over) out.push({ level: 'y', label: 'Проверить', title: over.n.name, text: `CPL ${money(over.cpl, cur)} выше потолка ${money(over.cap!, cur)}`, href: `${base}/campaigns?dir=${over.n.directionId}` })

  // Проверить: продажи упали сильнее заявок
  if (sheet) {
    const ds = deltaPct(model.total.sales, prev.total.sales)
    const dl = deltaPct(model.total.leads, prev.total.leads)
    if (ds != null && ds <= -10 && (dl == null || dl > ds + 10)) {
      out.push({ level: 'y', label: 'Проверить', title: `Продажи ${change(model.total.sales, prev.total.sales, true).text.slice(1)} к прошлому периоду`, text: `Заявок ${dl == null ? 'столько же' : change(model.total.leads, prev.total.leads, true).text.slice(1)}. Посмотрите, как работает отдел продаж`, href: `${base}/funnel` })
    }
  }

  // Хорошо: лучшая окупаемость среди заметных кампаний
  const best = camps
    .filter(c => c.totals.spend >= model.total.spend * 0.05)
    .map(c => ({ c, d: derive(c.totals) }))
    .filter(x => (sheet ? x.d.romi != null && x.d.romi > 0 : x.d.cpl != null))
    .sort((a, b) => (sheet ? (b.d.romi ?? 0) - (a.d.romi ?? 0) : (a.d.cpl ?? 0) - (b.d.cpl ?? 0)))[0]
  if (best) out.push({ level: 'g', label: 'Хорошо', title: best.c.name, text: sheet ? `Лучший ROMI ${romiText(best.d.romi)}, CPL ${money(best.d.cpl, cur)}` : `Самый дешёвый CPL ${money(best.d.cpl, cur)}`, href: `${base}/campaigns?dir=${best.c.directionId}` })

  if (!out.length) out.push({ level: 'g', label: 'Спокойно', title: 'Всё идёт по плану', text: 'Нет кампаний без продаж и групп с CPL выше потолка', href: `${base}/campaigns` })
  return out.slice(0, 4)
}

// ─── Направления ─────────────────────────────────────────────────────────────

export interface DirStatus { text: string; tone: 'ok' | 'warn' | 'bad' }

/** По плану, отстаёт, превышен CPL. pace: доля месяца, которая уже прошла */
export function dirStatus(month: Totals, plan: Plan | undefined, pace: number, cap: number | undefined): DirStatus | null {
  const cpl = derive(month).cpl
  if (cap != null && cpl != null && cpl > cap) return { text: 'Превышен CPL', tone: 'bad' }
  if (!plan?.leads) return null
  const r = month.leads / plan.leads
  if (r >= pace * 0.95) return { text: 'По плану', tone: 'ok' }
  if (r >= pace * 0.75) return { text: 'Отстаёт', tone: 'warn' }
  return { text: 'Сильно отстаёт', tone: 'bad' }
}

// ─── Таблица по дням ─────────────────────────────────────────────────────────

/** Квалы, продажи и выручка по дню заявки (когорта), по всем направлениям и по каждому */
export function dailyCrm(ds: Dataset, project: Project, range: Range): Record<string, { quals: number[]; sales: number[]; revenue: number[] }> {
  const dates = eachDate(range.from, range.to)
  const idx = new Map(dates.map((d, i) => [d, i]))
  const dirOf = makeDirectionOf(project)
  const attribute = makeAttributor(ds)
  const camp = new Map(ds.campaigns.map(c => [c.id, c.name]))
  const blank = () => ({ quals: dates.map(() => 0), sales: dates.map(() => 0), revenue: dates.map(() => 0) })
  const out: Record<string, ReturnType<typeof blank>> = { all: blank() }
  for (const l of ds.leads ?? []) {
    const i = idx.get(l.createdAt)
    if (i === undefined) continue
    const ref = attribute(l)
    const keys = ['all']
    if (ref) keys.push(dirOf(camp.get(ref.campaignId) ?? ''))
    for (const k of keys) {
      const s = (out[k] ??= blank())
      if (l.status === 'qual' || l.status === 'won') s.quals[i] += 1
      if (l.status === 'won') { s.sales[i] += 1; s.revenue[i] += l.amount }
    }
  }
  return out
}
