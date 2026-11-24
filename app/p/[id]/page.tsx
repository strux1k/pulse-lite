import '@/styles/overview.css'
import Link from 'next/link'
import CountUp from '@/components/k/CountUp'
import DailyChart from '@/components/k/DailyChart'
import Icon from '@/components/k/Icon'
import Plates from '@/components/k/Plates'
import { dayLabel, money, nf, NB, pc, romiText } from '@/lib/format'
import { alerts, dailyCrm, dirStatus, kpi } from '@/lib/insights'
import { OTHER, dailySeries, hasActivity, monthToDate, zero } from '@/lib/metrics'
import { loadPage } from '@/lib/page'
import { monthEnd, periodQuery, today } from '@/lib/period'

type SP = Record<string, string | undefined>

export default async function Overview({ params, searchParams }: { params: { id: string }; searchParams: SP }) {
  const { project, period, ds, model, prev } = await loadPage(params.id, searchParams)
  const cur = project.currency
  const base = `/p/${project.id}`
  const qs = periodQuery(searchParams)
  const withQs = (href: string) => href + (qs ? (href.includes('?') ? '&' : '?') + qs : '')
  const sheet = ds.leads !== null
  const T = kpi(model.total)
  const P = kpi(prev.total)

  if (!hasActivity(model.total)) {
    return (
      <div className="s-overview">
        <Plates ds={ds} project={project} />
        <div className="empty-k rise">
          <b>За {period.label === 'Этот месяц' ? 'этот месяц' : period.label.toLowerCase()} расхода нет</b>
          <span>Кампании в эти дни не работали. Посмотрите прошлый месяц или выберите другой период.</span>
          <Link href={`${base}?p=prev`}>Показать прошлый месяц</Link>
        </div>
      </div>
    )
  }

  // месяц, в котором заканчивается период: для плана и темпа
  const upTo = period.to < today() ? period.to : today()
  const month = monthToDate(ds, project, upTo)
  const pace = month.closed ? 1 : month.dayOfMonth / month.daysInMonth
  const plan = project.plans[month.key]
  const monthName = new Date(month.key + '-01T00:00:00Z').toLocaleDateString('ru-RU', { month: 'long', timeZone: 'UTC' })
  const M = month.model.total

  const acts = alerts(model, prev, project, sheet, base).map(a => ({ ...a, href: withQs(a.href) }))
  const mult = T.spend > 0 ? T.revenue / T.spend : 0
  const romiDelta = T.romi != null && P.romi != null ? T.romi - P.romi : null

  // направления
  const defs = [...project.directions.map(d => ({ id: d.id, name: d.name, color: d.color, cap: d.cplCap })), { ...OTHER, cap: undefined }]
  const dirs = defs.filter(d => model.byDirection[d.id] || month.model.byDirection[d.id]).map(d => {
    const t = model.byDirection[d.id] ?? zero()
    const mt = month.model.byDirection[d.id] ?? zero()
    const dp = plan?.directions?.[d.id]
    return { ...d, t: kpi(t), mt, plan: dp, status: dirStatus(mt, dp, pace, d.cap) }
  })

  // график
  const daily = dailySeries(ds, project, period)
  const crm = sheet ? dailyCrm(ds, project, period) : null
  const chartOptions = defs.filter(d => daily.series[d.id]?.spend.some(v => v > 0)).map(d => ({ id: d.id, name: d.name, color: d.color }))

  // путь заявки
  const per100 = T.leads > 0 ? Math.round((T.sales / T.leads) * 100) : 0
  const share = T.leads > 0 ? Math.round((T.crmLeads / T.leads) * 100) : 0

  const planRows = [
    { l: 'Расход', f: M.spend, p: plan?.budget, money: true, c: 'var(--ad)', spend: true },
    { l: 'Заявки', f: M.leads, p: plan?.leads, money: false, c: 'var(--ad)' },
    { l: 'Квалы', f: M.quals, p: plan?.quals, money: false, c: 'var(--mo)', crm: true },
    { l: 'Продажи', f: M.sales, p: plan?.sales, money: false, c: 'var(--mo)', crm: true },
    { l: 'Выручка', f: M.revenue, p: plan?.revenue, money: true, c: 'var(--mo)', crm: true },
  ].filter(r => r.p && (sheet || !r.crm))
  const fm = (v: number, m: boolean) => (m ? money(v, cur, 0) : nf(v))
  const endLabel = dayLabel(monthEnd(upTo))

  return (
    <div className="s-overview">
      <Plates ds={ds} project={project} />
      <div className="grid">
        <div className="col">
          {sheet ? (
            <section className="bank rise" aria-label="Окупаемость">
              <div className="bt"><span className="brand"><Icon name="pulse" />Pulse Lite</span><span>{period.label}</span></div>
              <div className="bl">Окупаемость рекламы</div>
              <div className="bv"><CountUp value={T.romi ?? 0} kind="romi" /></div>
              <div className="bb">
                <div><span>Вложили</span><b><CountUp value={T.spend} kind="money" currency={cur} /></b></div>
                <div><span>Вернулось</span><b><CountUp value={T.revenue} kind="money" currency={cur} /></b></div>
                <div className="bx">×{nf(mult, 1)}<small>к вложенному</small></div>
              </div>
            </section>
          ) : (
            <section className="bank blue rise" aria-label="Реклама за период">
              <div className="bt"><span className="brand"><Icon name="pulse" />Pulse Lite</span><span>{period.label}</span></div>
              <div className="bl">Реклама за период</div>
              <div className="bv"><CountUp value={T.spend} kind="money" currency={cur} /></div>
              <div className="bb">
                <div><span>Заявки</span><b>{nf(T.leads)}</b></div>
                <div><span>CPL</span><b>{money(T.cpl, cur)}</b></div>
                <div className="bx" style={{ color: 'var(--ink3)' }}>—<small>окупаемость</small></div>
              </div>
            </section>
          )}
          <div className="under rise">
            {sheet
              ? <><span>Каждый <b>{money(1, cur, 0)}</b> рекламы вернул <b>{money(mult, cur, 2)}</b></span>{romiDelta != null && <span>ROMI <span className={`dl ${romiDelta >= 0 ? 'good' : 'bad'}`}>{romiDelta >= 0 ? '↑+' : '↓−'}{nf(Math.abs(romiDelta))} п.{NB}п.</span> <em className="vs">к прошлому периоду</em></span>}</>
              : <span>Продажи и окупаемость появятся, когда подключите таблицу</span>}
          </div>

          <section className="card c-plan rise" aria-label={`План на ${monthName}`}>
            <div className="ch"><h2>План на {monthName}</h2><span className="aside">{month.closed ? 'месяц закрыт' : `${month.dayOfMonth} из ${month.daysInMonth} дней`}</span></div>
            {planRows.length === 0 ? (
              <p className="noplan">Плана на {monthName} нет. Задайте его в <code>projects.config.ts</code>, поле <code>plans</code>, и здесь появятся полосы с прогнозом.</p>
            ) : planRows.map(r => {
              const fc = pace > 0 ? r.f / pace : r.f
              const ratio = (fc / r.p!) * 100
              const cls = r.spend ? (ratio <= 105 ? 'ok' : 'warn') : ratio >= 95 ? 'ok' : ratio >= 75 ? 'warn' : 'bad'
              return (
                <div className="prow" key={r.l}>
                  <div className="pt">{r.l}<span><b>{fm(r.f, r.money)}</b> из {fm(r.p!, r.money)}</span></div>
                  <div className="tr"><i style={{ width: `${Math.min(100, (r.f / r.p!) * 100)}%`, background: r.c }} />{!month.closed && <em style={{ left: `${pace * 100}%` }} data-tip={`Темп на сегодня|должно быть=${fm(r.p! * pace, r.money)}|есть=${fm(r.f, r.money)}`} />}</div>
                  <div className="fc"><span>{month.closed ? 'итог месяца' : `к ${endLabel} по темпу`}</span><b className={cls}>{fm(fc, r.money)} · {pc(ratio, 0)}</b></div>
                </div>
              )
            })}
          </section>
        </div>

        <div className="col">
          <section className="c-acts rise" aria-label="Что трогать сегодня">
            <div className="ch" style={{ padding: '0 4px' }}><h2>Что трогать сегодня</h2><span className="aside">по важности</span></div>
            <div className="acts">
              {acts.map((a, i) => (
                <Link key={i} className={`act ${a.level}`} href={a.href}>
                  <span className="lv"><i />{a.label}</span><b className="pad">{a.title}</b><span className="pad">{a.text}</span><span className="go"><Icon name="arrow" /></span>
                </Link>
              ))}
            </div>
          </section>

          <section className="card c-bub rise" aria-label="Путь заявки">
            <div className="ch"><h2>{sheet ? `Из 100 заявок до продажи доходят ${per100}` : 'Путь заявки'}</h2>{sheet && <span className="aside">Meta {nf(T.leads)} · в таблице {nf(T.crmLeads)} ({share}{NB}%)</span>}</div>
            <div id="bub"><Bubbles leads={T.leads} quals={T.quals} sales={T.sales} sheet={sheet} mob={false} /><Bubbles leads={T.leads} quals={T.quals} sales={T.sales} sheet={sheet} mob /></div>
            <div className="bcost">
              <div><span>Цена заявки</span><b style={{ color: 'var(--ad)' }}>{money(T.cpl, cur)}</b></div>
              <div><span>Цена квала</span><b style={{ color: 'var(--mo-d)' }}>{sheet ? money(T.cpql, cur) : '—'}</b></div>
              <div><span>Цена продажи</span><b style={{ color: 'var(--mo-d)' }}>{sheet ? money(T.cps, cur, 0) : '—'}</b></div>
            </div>
          </section>

          <section className="card c-dirs rise" aria-label="Направления">
            <div className="ch"><h2>Направления</h2><span className="aside">нажмите, чтобы открыть кампании</span></div>
            {dirs.map(d => (
              <Link key={d.id} className="drow" href={withQs(`${base}/campaigns?dir=${d.id}`)}>
                <span className="dav" style={{ background: d.color }}>{d.name[0]}</span>
                <div className="dn"><b>{d.name}</b><small>{d.status && <span className={`st ${d.status.tone}`}>{d.status.text}</span>}CPL {money(d.t.cpl, cur)}{d.cap ? ` из ${money(d.cap, cur, 0)}` : ''}</small></div>
                <div className="dp">
                  {d.plan?.leads ? (
                    <><small><span>за месяц</span><span><b>{nf(d.mt.leads)}</b> из {nf(d.plan.leads)}</span></small>
                      <div className="tr"><i style={{ width: `${Math.min(100, (d.mt.leads / d.plan.leads) * 100)}%`, background: d.color }} />{!month.closed && <em style={{ left: `${pace * 100}%` }} />}</div></>
                  ) : <small><span>заявки</span><span><b>{nf(d.t.leads)}</b></span></small>}
                </div>
                <div className="dr">
                  {sheet ? <><b className={(d.t.romi ?? 0) >= 0 ? 'pos' : 'neg'}>{romiText(d.t.romi)}</b><small>{money(d.t.revenue, cur, 0)} выручки</small></>
                    : <><b>{nf(d.t.leads)}</b><small>заявок</small></>}
                </div>
              </Link>
            ))}
          </section>
        </div>
      </div>

      <section className="card c-chart full rise" style={{ marginTop: 20 }} aria-label="По дням">
        <DailyChart dates={daily.dates} series={daily.series} crm={crm} options={chartOptions} currency={cur} />
      </section>
    </div>
  )
}

/** Пузыри: площадь пропорциональна количеству. Без таблицы квалы и продажи пунктиром */
function Bubbles({ leads, quals, sales, sheet, mob }: { leads: number; quals: number; sales: number; sheet: boolean; mob: boolean }) {
  const W = mob ? 360 : 720, H = mob ? 200 : 210, R = mob ? 66 : 84, cy = H / 2 - 8
  const st = [
    { n: leads, l: 'заявки', c: '#2F6BFF' },
    { n: quals, l: 'квалы', c: '#18AE6A' },
    { n: sales, l: 'продажи', c: '#08793F' },
  ].map(s => ({ ...s, r: leads > 0 ? Math.max(10, R * Math.sqrt(s.n / leads)) : 10 }))
  const xs = mob ? [R + 6, W * 0.62, W - 34] : [R + 20, W * 0.52, W - 70]
  const conv = [leads ? pc((quals / leads) * 100, 0) : '—', quals ? pc((sales / quals) * 100, 0) : '—']
  return (
    <div className={mob ? 'bub-m' : 'bub-d'}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Заявки ${leads}, квалы ${quals}, продажи ${sales}`}>
        <path d={`M${xs[0]} ${cy} L${xs[2]} ${cy}`} stroke="#E7EAF1" strokeWidth="3" strokeDasharray="2 7" strokeLinecap="round" />
        {sheet && [0, 1].map(i => {
          const mx = (xs[i] + st[i].r + xs[i + 1] - st[i + 1].r) / 2
          return <g key={i}><rect x={mx - 30} y={cy - 13} width="60" height="26" rx="13" fill="#fff" stroke="#E7EAF1" /><text x={mx} y={cy + 4.5} textAnchor="middle" fontSize="12.5" fontWeight="800" fill="#111318">→ {conv[i]}</text></g>
        })}
        {st.map((p, i) => {
          const off = !sheet && i > 0
          const r = off ? 34 - i * 6 : p.r
          const big = r > 34
          return (
            <g key={i} style={{ transformOrigin: `${xs[i]}px ${cy}px`, animation: `pop .6s ${0.15 + i * 0.12}s cubic-bezier(.2,.7,.2,1) both` }}>
              <circle cx={xs[i]} cy={cy} r={r} fill={off ? 'none' : p.c} stroke={off ? '#C9CEDA' : 'none'} strokeWidth="2" strokeDasharray={off ? '4 4' : undefined} />
              {off ? <text x={xs[i]} y={cy + 5} textAnchor="middle" fontSize="13" fontWeight="800" fill="#878C9D">—</text>
                : big ? <text x={xs[i]} y={cy + (r > 60 ? 12 : 8)} textAnchor="middle" fontSize={r > 60 ? 34 : 22} fontWeight="800" fill="#fff" letterSpacing="-1">{nf(p.n)}</text>
                  : <text x={xs[i]} y={cy - r - 10} textAnchor="middle" fontSize="22" fontWeight="800" fill="#111318" letterSpacing="-1">{nf(p.n)}</text>}
              <text x={xs[i]} y={cy + Math.max(r, 26) + 22} textAnchor="middle" fontSize="13" fontWeight="700" fill="#555B6C">{p.l}</text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}
