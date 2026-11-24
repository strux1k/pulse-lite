import { getProject, loadDataset } from '@/lib/data'
import { fileName, toXlsx, type Cell } from '@/lib/export'
import { OTHER, buildModel, dailySeries, derive, type Node } from '@/lib/metrics'
import { parsePeriod } from '@/lib/period'

/** Excel с цифрами выбранного периода: сводка, направления, кампании и дни */
export async function GET(req: Request, { params }: { params: { id: string } }) {
  const project = getProject(params.id)
  if (!project) return new Response('Клиент не найден', { status: 404 })
  const sp = Object.fromEntries(new URL(req.url).searchParams)
  const period = parsePeriod(sp)
  const ds = await loadDataset(project, period)
  const model = buildModel(ds, project, period)

  const line = (name: string, t: Node['totals']): Cell[] => {
    const d = derive(t)
    return [name, t.spend, t.impressions, t.clicks, t.lpv, t.leads, d.cpl, t.crmLeads, t.quals, d.cpql, t.sales, d.cps, t.revenue, d.romi == null ? null : d.romi / 100]
  }
  const headers = ['Название', 'Расход', 'Показы', 'Клики', 'Просмотры посадочной', 'Заявки Meta', 'CPL', 'Заявки в таблице', 'Квалы', 'Цена квала', 'Продажи', 'Цена продажи', 'Выручка', 'ROMI']

  const dirs = [...project.directions, OTHER].filter(d => model.byDirection[d.id])
  const campRows: Cell[][] = []
  for (const c of model.tree) {
    campRows.push(['Кампания', c.name, '', '', ...line('', c.totals).slice(1)])
    for (const s of c.children) {
      campRows.push(['Группа', c.name, s.name, '', ...line('', s.totals).slice(1)])
      for (const a of s.children) campRows.push(['Объявление', c.name, s.name, a.name, ...line('', a.totals).slice(1)])
    }
  }
  if (ds.leads) campRows.push(['Без UTM', '', '', '', ...line('', model.noUtm).slice(1)])

  const daily = dailySeries(ds, project, period)
  const days: Cell[][] = daily.dates.map((d, i) => [d, daily.series.all.spend[i], daily.series.all.leads[i], daily.series.all.leads[i] ? daily.series.all.spend[i] / daily.series.all.leads[i] : null])

  const bytes = toXlsx([
    { name: 'Сводка', headers, rows: [line(`${project.name}: ${period.from} – ${period.to}`, model.total)] },
    { name: 'Направления', headers, rows: dirs.map(d => line(d.name, model.byDirection[d.id])) },
    { name: 'Кампании', headers: ['Уровень', 'Кампания', 'Группа', 'Объявление', ...headers.slice(1)], rows: campRows },
    { name: 'По дням', headers: ['Дата', 'Расход', 'Заявки Meta', 'CPL'], rows: days },
  ])
  const name = fileName(`Pulse Lite ${project.name}`)
  return new Response(new Blob([bytes.buffer as ArrayBuffer]), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="pulse-lite.xlsx"; filename*=UTF-8''${encodeURIComponent(name)}`,
    },
  })
}
