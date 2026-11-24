import '@/styles/funnel.css'
import Plates from '@/components/k/Plates'
import { MONTHS_SHORT, money, nf, NB, pc, pcAuto, plural, romiText } from '@/lib/format'
import { kpi } from '@/lib/insights'
import { OTHER, derive, hasActivity, history } from '@/lib/metrics'
import { loadPage } from '@/lib/page'

interface Step { k: string; v: number; s: string; c: 'ad' | 'mo'; money?: boolean }

export default async function Funnel({ params, searchParams }: { params: { id: string }; searchParams: Record<string, string | undefined> }) {
  const { project, period, ds, model } = await loadPage(params.id, searchParams)
  const cur = project.currency
  const m = (v: number | null, d?: number) => money(v, cur, d)
  const sheet = ds.leads !== null
  const T = kpi(model.total)

  if (!hasActivity(model.total)) {
    return (
      <div className="s-funnel">
        <Plates ds={ds} project={project} />
        <div className="empty-k rise"><b>За этот период расхода нет</b><span>Воронке нечего показать. Выберите другой период.</span><a href={`/p/${project.id}/funnel?p=prev`}>Показать прошлый месяц</a></div>
      </div>
    )
  }

  // сквозная воронка
  const ST: Step[] = [
    { k: 'Показы', v: T.impressions, s: `CPM ${m(T.impressions ? (T.spend / T.impressions) * 1000 : null)}`, c: 'ad' },
    { k: 'Клики', v: T.clicks, s: `CPC ${m(T.clicks ? T.spend / T.clicks : null)}`, c: 'ad' },
    { k: 'Просмотры сайта', v: T.lpv, s: `${m(T.lpv ? T.spend / T.lpv : null)} за просмотр`, c: 'ad' },
    { k: 'Заявки Meta', v: T.leads, s: `CPL ${m(T.cpl)}`, c: 'ad' },
  ]
  if (sheet) ST.push(
    { k: 'Заявки в таблице', v: T.crmLeads, s: 'пришли по вебхуку', c: 'mo' },
    { k: 'Квалы', v: T.quals, s: `${m(T.cpql)} за квал`, c: 'mo' },
    { k: 'Продажи', v: T.sales, s: `${m(T.cps, 0)} за продажу`, c: 'mo' },
    { k: 'Выручка', v: T.revenue, s: `ROMI ${romiText(T.romi)}`, c: 'mo', money: true },
  )
  const n = ST.length
  const lastCount = sheet ? T.sales : T.leads
  // переход в процентах из предыдущего шага; у выручки перехода нет
  const CV = ST.map((s, i) => (i === 0 || s.money || !ST[i - 1].v ? null : (s.v / ST[i - 1].v) * 100))
  // самый слабый переход после клика, где доходит меньше всего
  let wi = -1
  for (let i = 2; i < n; i++) if (CV[i] != null && (wi < 0 || CV[i]! < CV[wi]!)) wi = i
  const fmtv = (s: Step) => (s.money ? m(s.v, 0) : nf(s.v))
  const title = sheet ? `Из ${nf(T.impressions)} показов вышло ${plural(T.sales, 'продажа', 'продажи', 'продаж')} на ${m(T.revenue, 0)}` : `Из ${nf(T.impressions)} показов вышло ${plural(T.leads, 'заявка', 'заявки', 'заявок')}`
  const seamPct = 50

  // лента: высота по логарифму, чтобы сотни тысяч и десятки поместились на одном рисунке
  const W = 1200, H = 150, cw = W / n
  const mxL = Math.log10(Math.max(10, T.impressions)), mnL = 1
  const hs = ST.map((s, i) => { const v = Math.max(1, s.money ? lastCount : s.v); return 22 + ((H - 30) * (Math.log10(Math.max(10, v)) - mnL)) / Math.max(0.01, mxL - mnL) })
  const pts: [number, number][] = []
  hs.forEach((h, i) => { pts.push([i * cw + 6, h], [(i + 1) * cw - 6, h]) })
  const yT = (h: number) => (H - h) / 2, yB = (h: number) => (H + h) / 2
  let top = `M0 ${yT(hs[0])}`
  pts.forEach((p, i) => { if (!i) { top += ` L${p[0]} ${yT(p[1])}`; return } const q = pts[i - 1], mm = (q[0] + p[0]) / 2; top += ` C${mm} ${yT(q[1])} ${mm} ${yT(p[1])} ${p[0]} ${yT(p[1])}` })
  top += ` L${W} ${yT(hs[n - 1])} L${W} ${yB(hs[n - 1])}`
  const rp = [...pts].reverse()
  let bot = ''
  rp.forEach((p, i) => { if (!i) { bot += ` L${p[0]} ${yB(p[1])}`; return } const q = rp[i - 1], mm = (q[0] + p[0]) / 2; bot += ` C${mm} ${yB(q[1])} ${mm} ${yB(p[1])} ${p[0]} ${yB(p[1])}` })
  bot += ` L0 ${yB(hs[0])} Z`
  const lost = wi > 0 ? ST[wi - 1].v - ST[wi].v : 0

  // Meta и таблица
  const share = T.leads ? Math.round((T.crmLeads / T.leads) * 100) : 0
  const warn = share < 80

  // направления
  const defs = [...project.directions, { ...OTHER, cplCap: undefined }]
  const rows = defs.filter(d => model.byDirection[d.id]).map(d => ({ ...d, t: kpi(model.byDirection[d.id]) }))
    .sort((a, b) => (sheet ? (b.t.romi ?? -1e9) - (a.t.romi ?? -1e9) : (a.t.cpl ?? 1e9) - (b.t.cpl ?? 1e9)))
  const rbar = (r: number | null) => {
    const v = r ?? 0, w = Math.min(50, (Math.abs(v) / 300) * 50)
    return <div className="rb"><span className="t"><i style={v >= 0 ? { left: '50%', width: `${w}%`, background: 'var(--mo)' } : { right: '50%', width: `${w}%`, background: 'var(--bad)' }} /></span><b className={v >= 0 ? 'pos' : 'neg'}>{romiText(r)}</b></div>
  }
  const line = (k: string, name: string, color: string, t: ReturnType<typeof kpi>, cap: number | undefined, total = false) => (
    <div key={k} className={`dtab dline${total ? ' dtot' : ''}`}>
      <span className="nm"><i style={{ background: color }}>{total ? '∑' : name[0]}</i><span><b>{name}</b>
        <small className="desk-s">{sheet ? `выручка ${m(t.revenue, 0)}` : `${nf(t.leads)} заявок`}</small>
        <small className="mob">{m(t.spend, 0)} · {plural(t.leads, 'заявка', 'заявки', 'заявок')}{sheet ? ` · ${plural(t.sales, 'продажа', 'продажи', 'продаж')}` : ''}</small></span></span>
      <span className="hm">{m(t.spend, 0)}</span>
      <span className="hm">{nf(t.leads)}</span>
      <span className="hm"><span className={cap != null && t.cpl != null && t.cpl > cap ? 'over' : ''}>{m(t.cpl)}</span><small>{cap != null ? `потолок ${m(cap, 0)}` : NB}</small></span>
      <span className="hm">{sheet ? nf(t.quals) : '—'}</span>
      <span className="hm">{sheet ? nf(t.sales) : '—'}</span>
      {sheet ? rbar(t.romi) : <span className="hm" />}
    </div>
  )

  // тепловая карта CPL по месяцам
  const hist = history(ds, project, period.to)
  const short = (s: string) => (s.length > 8 ? s.slice(0, 6) + '.' : s)

  return (
    <div className="s-funnel">
      <Plates ds={ds} project={project} />
      <section className="card flow rise" aria-label="Сквозная воронка">
        <div className="ch"><h2>{title}</h2><span className="aside">реклама → деньги</span></div>
        <p className="lead">{sheet ? 'Синяя часть считает Meta, зелёная берётся из таблицы заявок.' : 'Пока видна только часть Meta. Квалы, продажи и выручка появятся, когда подключите таблицу.'}</p>
        <div className="steps" style={{ gridTemplateColumns: `repeat(${n},minmax(0,1fr))` }}>
          {ST.map(s => <div key={s.k} className={`stp ${s.c}`}><div className="k">{s.k}</div><div className="v">{fmtv(s)}</div><div className="s">{s.s}</div></div>)}
        </div>
        <div className="ribbon">
          <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Лента воронки">
            <defs>
              <linearGradient id="rg" x1="0" x2="1">{sheet ? <><stop offset="0" stopColor="#2F6BFF" /><stop offset=".44" stopColor="#2F6BFF" /><stop offset=".56" stopColor="#13A06A" /><stop offset="1" stopColor="#08793F" /></> : <><stop offset="0" stopColor="#2F6BFF" /><stop offset="1" stopColor="#1C4FDB" /></>}</linearGradient>
              <clipPath id="rc"><rect x="0" y="0" width={W} height={H} style={{ transformOrigin: 'left', animation: 'grow .7s cubic-bezier(.2,.7,.2,1) both' }} /></clipPath>
            </defs>
            <g clipPath="url(#rc)">
              <path d={top + bot} fill="url(#rg)" />
              {ST.slice(1).map((_, i) => <line key={i} x1={(i + 1) * cw} x2={(i + 1) * cw} y1="0" y2={H} stroke="#fff" strokeWidth="2" opacity=".55" />)}
              {wi > 0 && <rect x={wi * cw - cw + 6} y={yT(hs[wi - 1]) - 4} width={cw * 2 - 12} height={hs[wi - 1] + 8} rx="14" fill="none" stroke="#E1393C" strokeWidth="3" strokeDasharray="6 5" />}
            </g>
          </svg>
          {sheet && <><span className="seam" style={{ left: `${seamPct}%` }} /><span className="seam-l" style={{ left: `${seamPct}%` }}>здесь кончается Meta, начинается таблица</span></>}
        </div>
        <div className="convs" style={{ gridTemplateColumns: `repeat(${n},minmax(0,1fr))` }}>
          {CV.map((c, i) => <div key={i} className={`cv${i === wi ? ' weak' : ''}`}>{c != null && <span>→ {pcAuto(c)}</span>}</div>)}
        </div>
        {wi > 0 && <div className="weak-note desk"><span className="tag">Здесь теряется больше всего</span><span><b>{nf(lost)} из {nf(ST[wi - 1].v)}</b> ({pc(100 - CV[wi]!, 0)}) на шаге «{ST[wi - 1].k} → {ST[wi].k}». {hint(ST[wi].k)}</span></div>}
        <div className="vflow">
          {ST.map((s, i) => {
            const v = Math.max(10, s.money ? lastCount : s.v)
            const w = 12 + (88 * (Math.log10(v) - mnL)) / Math.max(0.01, mxL - mnL)
            return (
              <div key={s.k}>
                {sheet && s.k === 'Заявки в таблице' ? <div className="vseam">здесь кончается Meta, начинается таблица</div>
                  : CV[i] != null && <span className={`vc${i === wi ? ' weak' : ''}`}>→ {pcAuto(CV[i])}{i === wi ? ' · теряется больше всего' : ''}</span>}
                <div className={`vs ${s.c}`}><span className="k">{s.k}</span><span className="v">{fmtv(s)}</span><span className="bar" style={{ width: `${w}%`, background: s.c === 'ad' ? '#2F6BFF' : '#0C9A56' }} /><span className="s">{s.s}</span></div>
              </div>
            )
          })}
        </div>
      </section>

      <div className="row2">
        {sheet ? (
          <section className={`sync rise${warn ? ' warn' : ''}`} aria-label="Meta и таблица">
            <div className="top2"><h2>Meta и таблица</h2><span className="ok" style={warn ? { background: 'var(--warn-b)', color: '#3D2600' } : undefined}>{warn ? 'Проверьте вебхук' : '✓ В норме'}</span></div>
            <div className="big" style={warn ? { color: 'var(--warn)' } : undefined}>{share}{NB}%<small>заявок дошли до таблицы</small></div>
            <p>Meta насчитала <b>{plural(T.leads, 'заявку', 'заявки', 'заявок')}</b>, в таблицу пришло <b>{nf(T.crmLeads)}</b>.</p>
            <div className="sbar">
              <div>Meta<span className="t"><i style={{ width: '100%', background: 'var(--ad)' }} /></span><b>{nf(T.leads)}</b></div>
              <div>Таблица<span className="t"><i style={{ width: `${Math.min(100, share)}%`, background: 'var(--mo)' }} /><em style={{ left: '80%' }} /></span><b>{nf(T.crmLeads)}</b></div>
            </div>
            <span className="hint">{warn ? 'Меньше 80 % заявок дошли до таблицы. Проверьте, что форма или CRM отправляют каждую заявку на вебхук (раздел 5 README).' : 'Отметка на 80 %: ниже неё дашборд предупредит и подскажет проверить вебхук.'}</span>
          </section>
        ) : (
          <section className="sync warn rise" aria-label="Meta и таблица">
            <div className="top2"><h2>Meta и таблица</h2><span className="ok" style={{ background: 'var(--warn-b)', color: '#3D2600' }}>Не подключена</span></div>
            <p>Meta насчитала <b>{plural(T.leads, 'заявку', 'заявки', 'заявок')}</b>. Чтобы сверить их с таблицей и увидеть продажи, подключите таблицу в разделе «Подключения».</p>
          </section>
        )}
        <section className="card rise" aria-label="По направлениям">
          <div className="ch"><h2>По направлениям</h2><span className="aside">{sheet ? 'худшие снизу' : 'дорогие снизу'}</span></div>
          <div className="dtab dhead"><span>Направление</span><span className="m">Расход</span><span className="m">Заявки</span><span className="m">CPL</span><span className="t">Квалы</span><span className="t">Продажи</span><span className="t" style={{ textAlign: 'left', paddingLeft: 4 }}>ROMI</span></div>
          {rows.map(d => line(d.id, d.name, d.color, d.t, d.cplCap))}
          {line('total', 'Все направления', 'var(--grad)', T, undefined, true)}
        </section>
      </div>

      <section className="card c-heat rise" style={{ marginTop: 20 }} aria-label="CPL по месяцам">
        <div className="ch"><h2>CPL по месяцам</h2><span className="aside">цвет по потолку CPL направления</span></div>
        {hist.rows.length === 0 ? <p className="lead">За последние полгода расхода нет.</p> : (
          <div className="heat">
            <span />
            {hist.months.map((mo, i) => <span key={mo} className={`mh${i ? '' : ' h0'}`}>{MONTHS_SHORT[Number(mo.slice(5)) - 1]}</span>)}
            {hist.rows.map(r => (
              <Row key={r.id} r={r} months={hist.months} m={m} short={short(r.name)} />
            ))}
          </div>
        )}
        <div className="hleg"><span><i style={{ background: '#0C9A56' }} />дешевле потолка на 20 % и больше</span><span><i style={{ background: '#8FDDB4' }} />ниже потолка</span><span><i style={{ background: '#FFD27A' }} />у потолка, до +10 %</span><span><i style={{ background: '#E1393C' }} />выше потолка</span><span><i style={{ background: 'var(--sub)' }} />нет расхода или потолка</span></div>
      </section>
    </div>
  )
}

function hint(step: string): string {
  switch (step) {
    case 'Клики': return 'Проверьте креативы и аудиторию: объявление не цепляет.'
    case 'Просмотры сайта': return 'Люди кликают, но не дожидаются страницы: проверьте скорость загрузки.'
    case 'Заявки Meta': return 'Проверьте посадочную: оффер, форму и скорость загрузки.'
    case 'Заявки в таблице': return 'Часть заявок не доходит до таблицы: проверьте вебхук.'
    case 'Квалы': return 'Много нецелевых заявок: проверьте аудиторию и обещание в рекламе.'
    case 'Продажи': return 'Квалы не покупают: посмотрите, как работает отдел продаж.'
    default: return ''
  }
}

const MF = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь']

function Row({ r, months, m, short }: { r: { id: string; name: string; color: string; cap?: number; spend: number[]; leads: number[] }; months: string[]; m: (v: number | null, d?: number) => string; short: string }) {
  return (
    <>
      <span className="rn"><i style={{ background: r.color }} /><span><span className="full">{r.name}</span><span className="short">{short}</span><small>{r.cap != null ? `потолок ${m(r.cap, 0)}` : 'без потолка'}</small></span></span>
      {months.map((mo, i) => {
        const last = i === months.length - 1
        const name = MF[Number(mo.slice(5)) - 1]
        if (r.spend[i] <= 0) return <span key={mo} className={`cell na${i ? '' : ' h0'}`} data-tip={`${name}|нет расхода`}>—</span>
        const cpl = r.leads[i] > 0 ? r.spend[i] / r.leads[i] : null
        const ratio = cpl == null ? Infinity : r.cap ? cpl / r.cap : null
        const cls = ratio == null ? 'na' : ratio <= 0.8 ? 'g1' : ratio <= 1 ? 'g2' : ratio <= 1.1 ? 'y' : 'r'
        const diff = ratio != null && isFinite(ratio) ? Math.round((ratio - 1) * 100) : null
        const tip = [name, `Расход=${m(r.spend[i], 0)}`, `Заявки=${nf(r.leads[i])}`, `CPL=${cpl == null ? 'заявок нет' : m(cpl)}`,
          r.cap != null && diff != null ? (diff <= 0 ? `дешевле потолка на ${Math.abs(diff)} %` : `дороже потолка на ${diff} %`) : ''].join('|')
        return <span key={mo} className={`cell ${cls}${last ? ' now' : ''}${i ? '' : ' h0'}`} tabIndex={0} data-tip={tip}>{cpl == null ? '∞' : m(cpl, cpl >= 100 ? 0 : 2)}</span>
      })}
    </>
  )
}
