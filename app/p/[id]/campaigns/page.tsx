import '@/styles/campaigns.css'
import CampaignBoard, { type CRow, type Paused } from '@/components/k/CampaignBoard'
import Plates from '@/components/k/Plates'
import { plural, rangeLabel } from '@/lib/format'
import { kpi } from '@/lib/insights'
import { OTHER, derive, hasActivity, type Node } from '@/lib/metrics'
import { loadPage } from '@/lib/page'
import { daysBetween, today } from '@/lib/period'

export default async function Campaigns({ params, searchParams }: { params: { id: string }; searchParams: Record<string, string | undefined> }) {
  const { project, period, ds, model } = await loadPage(params.id, searchParams)
  const sheet = ds.leads !== null
  const dirs = [...project.directions.map(d => ({ id: d.id, name: d.name, color: d.color, cap: d.cplCap })), { ...OTHER, cap: undefined as number | undefined }]
  const used = new Set(model.tree.map(n => n.directionId))

  const toRow = (n: Node): CRow => {
    const d = derive(n.totals)
    return {
      id: n.id, name: n.name, status: n.status, dir: n.directionId, level: n.level,
      spend: n.totals.spend, leads: n.totals.leads, cpl: d.cpl, quals: n.totals.quals, cpql: d.cpql,
      sales: n.totals.sales, revenue: n.totals.revenue, romi: d.romi, children: n.children.map(toRow),
    }
  }

  // кампании на паузе без расхода в периоде, но с расходом за последние 90 дней
  const active = new Set(model.tree.map(n => n.id))
  const lastSpend = new Map<string, string>()
  for (const f of ds.adsetFacts) if (f.spend > 0 && f.date > (lastSpend.get(f.campaignId) ?? '')) lastSpend.set(f.campaignId, f.date)
  const dirOf = (name: string) => project.directions.find(d => new RegExp(d.match.source, d.match.flags.replace(/[gy]/g, '')).test(name))?.id ?? OTHER.id
  const paused: Paused[] = ds.campaigns
    .filter(c => !active.has(c.id) && c.status !== 'ACTIVE' && lastSpend.has(c.id) && daysBetween(lastSpend.get(c.id)!, today()) <= 90)
    .map(c => ({ id: c.id, name: c.name, dir: dirOf(c.name), note: `последний расход ${plural(daysBetween(lastSpend.get(c.id)!, today()), 'день', 'дня', 'дней')} назад, в периоде расхода нет` }))

  const noUtm = sheet && hasActivity(model.noUtm) ? { leads: model.noUtm.crmLeads, quals: model.noUtm.quals, sales: model.noUtm.sales, revenue: model.noUtm.revenue } : null

  return (
    <div className="s-campaigns">
      <Plates ds={ds} project={project} />
      {model.tree.length === 0 ? (
        <div className="empty-k rise">
          <b>За {rangeLabel(period.from, period.to)} расхода нет</b>
          <span>Кампании в эти дни не работали. Выберите другой период.</span>
          <a href={`/p/${project.id}/campaigns?p=prev`}>Показать прошлый месяц</a>
        </div>
      ) : (
        <CampaignBoard
          rows={model.tree.map(toRow)}
          paused={paused}
          noUtm={noUtm}
          dirs={dirs.filter(d => used.has(d.id))}
          sheet={sheet}
          currency={project.currency}
          totalLabel={`Итого за ${rangeLabel(period.from, period.to, false)}`}
          initialDir={searchParams.dir ?? 'all'}
          total={kpi(model.total)}
        />
      )}
    </div>
  )
}
