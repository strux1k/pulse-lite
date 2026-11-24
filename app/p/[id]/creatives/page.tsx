import '@/styles/creatives.css'
import Icon from '@/components/k/Icon'
import Plates from '@/components/k/Plates'
import CreativeBoard, { type CType, type CardData } from '@/components/k/CreativeBoard'
import { money, nf, plural, romiText } from '@/lib/format'
import { OTHER, derive } from '@/lib/metrics'
import { loadPage } from '@/lib/page'

const MAX = 60
const TYN: Record<CType, string> = { video: 'Видео', carousel: 'Карусель', photo: 'Фото' }
const typeOf = (n: string): CType => (/видео|video|reel/i.test(n) ? 'video' : /карусел|carousel/i.test(n) ? 'carousel' : 'photo')
const TYI: Record<CType, string> = { video: 'video', carousel: 'carousel', photo: 'image' }
const cap1 = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export default async function Creatives({ params, searchParams }: { params: { id: string }; searchParams: Record<string, string | undefined> }) {
  const { project, ds, model } = await loadPage(params.id, searchParams)
  const cur = project.currency
  const sheet = ds.leads !== null
  const adById = new Map(ds.ads.map(a => [a.id, a]))
  const adsetById = new Map(ds.adsets.map(a => [a.id, a]))
  const campById = new Map(ds.campaigns.map(c => [c.id, c]))
  const dirs = [...project.directions.map(d => ({ id: d.id, name: d.name, color: d.color, cap: d.cplCap })), { ...OTHER, cap: undefined as number | undefined }]
  const dirOf = (id: string) => dirs.find(d => d.id === id) ?? dirs[dirs.length - 1]

  const active = model.ads.filter(a => a.totals.spend > 0).sort((a, b) => b.totals.spend - a.totals.spend)
  const totalSpend = active.reduce((s, a) => s + a.totals.spend, 0)
  // средняя цена продажи: объявление, которое потратило больше неё и не продало, помечаем «0 продаж»
  const cps = model.total.sales > 0 ? model.total.spend / model.total.sales : Infinity

  // креатив целиком: группируем по названию
  const groups = new Map<string, { name: string; type: CType; n: number; spend: number; leads: number; sales: number; revenue: number }>()
  for (const a of active) {
    const g = groups.get(a.name) ?? { name: a.name, type: typeOf(a.name), n: 0, spend: 0, leads: 0, sales: 0, revenue: 0 }
    g.n++; g.spend += a.totals.spend; g.leads += a.totals.leads; g.sales += a.totals.sales; g.revenue += a.totals.revenue
    groups.set(a.name, g)
  }
  const GS = [...groups.values()].map(g => ({ ...g, romi: g.spend > 0 ? ((g.revenue - g.spend) / g.spend) * 100 : null, cpl: g.leads > 0 ? g.spend / g.leads : null }))
    .sort(sheet ? (a, b) => (b.romi ?? -Infinity) - (a.romi ?? -Infinity) : (a, b) => (a.cpl ?? Infinity) - (b.cpl ?? Infinity))
    .slice(0, 4)
  const mx = Math.max(1, ...GS.map(g => Math.max(g.spend, g.revenue)))

  // карточки
  const topRomi = new Set(sheet ? active.map(a => ({ id: a.id, r: derive(a.totals).romi })).filter(x => x.r != null && x.r > 0).sort((a, b) => b.r! - a.r!).slice(0, 3).map(x => x.id) : [])
  const shown = active.slice(0, MAX)
  const cards: CardData[] = shown.map(a => {
    const t = a.totals, d = derive(t)
    const meta = adById.get(a.id)
    const set = meta ? adsetById.get(meta.adsetId) : undefined
    const camp = meta ? campById.get(meta.campaignId) : undefined
    const dir = dirOf(a.directionId)
    const tags: CardData['tags'] = []
    if (topRomi.has(a.id)) tags.push(['best', 'Лучший'])
    if (t.leads === 0 && dir.cap && t.spend > 2 * dir.cap) tags.push(['burn', 'Тратит без заявок'])
    if (sheet && t.leads > 0 && t.sales === 0 && totalSpend > 0 && t.spend >= Math.max(1, cps)) tags.push(['nos', '0 продаж'])
    const paused = a.status !== 'ACTIVE'
    if (paused) tags.push(['pause', 'Пауза'])
    return {
      id: a.id, name: a.name, type: typeOf(a.name), group: set?.name ?? camp?.name ?? '—', dirId: dir.id, dirColor: dir.color,
      image: meta?.creative?.image, paused, tags, spend: t.spend, leads: t.leads, quals: t.quals, sales: t.sales, cpl: d.cpl, romi: d.romi, cap: dir.cap,
    }
  })
  const dirChips = dirs.filter(d => cards.some(c => c.dirId === d.id)).map(({ id, name, color }) => ({ id, name, color }))

  return (
    <div className="s-creatives">
      <Plates ds={ds} project={project} />
      {active.length === 0 ? (
        <div className="empty-k rise">
          <b>За выбранный период у объявлений нет расхода</b>
          <span>Выберите другой период в шапке: например, прошлый месяц.</span>
        </div>
      ) : (
        <>
          <div className="ch rise" style={{ padding: '0 4px' }}><h2>Какой креатив окупается во всех кампаниях</h2><span className="aside">сумма по всем объявлениям с этим креативом</span></div>
          <section className="sum" aria-label="Креативы целиком">
            {GS.map((g, i) => {
              const nm = g.name.includes(': ') ? cap1(g.name.slice(g.name.indexOf(': ') + 2)) : g.name
              return (
                <article key={g.name} className={`sc rise${i === 0 ? ' best' : ''}`}>
                  {i === 0 && <span className="crown">лучший формат</span>}
                  <span className="ty"><Icon name={TYI[g.type]} />{TYN[g.type]} · {plural(g.n, 'объявление', 'объявления', 'объявлений')}</span>
                  <b className="nm">{nm}</b>
                  {sheet
                    ? <div className={`rv ${(g.romi ?? 0) >= 0 ? 'pos' : 'neg'}`}>{romiText(g.romi == null ? null : Math.round(g.romi))}<small>ROMI</small></div>
                    : <div className="rv">{money(g.cpl, cur, 2)}<small>CPL</small></div>}
                  <div className="io">
                    <div>Вложили<i style={{ width: `${(g.spend / mx) * 100}%`, background: i === 0 ? 'rgba(255,255,255,.55)' : 'var(--ad)' }} /><b>{money(g.spend, cur)}</b></div>
                    {sheet && <div>Вернули<i style={{ width: `${(g.revenue / mx) * 100}%`, background: i === 0 ? '#fff' : 'var(--mo)' }} /><b>{money(g.revenue, cur)}</b></div>}
                  </div>
                  <span className="meta">{plural(g.leads, 'заявка', 'заявки', 'заявок')}{sheet ? ` · ${plural(g.sales, 'продажа', 'продажи', 'продаж')}` : ''}{sheet ? ` · CPL ${money(g.cpl, cur, 2)}` : ''}</span>
                </article>
              )
            })}
          </section>
          <CreativeBoard cards={cards} dirs={dirChips} currency={cur} sheet={sheet} demo={ds.demo} />
          {active.length > MAX && <p className="more">Показаны {nf(MAX)} из {nf(active.length)}</p>}
        </>
      )}
    </div>
  )
}
