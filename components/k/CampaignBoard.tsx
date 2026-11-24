'use client'

import { Fragment, useMemo, useState } from 'react'
import { money, nf, plural, NB, romiText, statusInfo } from '@/lib/format'
import Icon from './Icon'

export interface CRow {
  id: string; name: string; status: string; dir: string; level: 'campaign' | 'adset' | 'ad'
  spend: number; leads: number; cpl: number | null; quals: number; cpql: number | null
  sales: number; revenue: number; romi: number | null; children: CRow[]
}
export interface Paused { id: string; name: string; dir: string; note: string }
interface Dir { id: string; name: string; color: string; cap?: number }
interface Total { spend: number; leads: number; cpl: number | null; quals: number; sales: number; revenue: number; romi: number | null }

const GREENS = ['#0C9A56', '#13A865', '#1FB873', '#36C484']
const BLUES = ['#2F6BFF', '#4A80FF', '#6694FF', '#82A8FF']

/** Кампании карточками: куда ушёл бюджет, фильтры, раскрытие до объявлений, итог */
export default function CampaignBoard({ rows, paused, noUtm, dirs, sheet, currency, totalLabel, initialDir, total }: {
  rows: CRow[]; paused: Paused[]; noUtm: { leads: number; quals: number; sales: number; revenue: number } | null
  dirs: Dir[]; sheet: boolean; currency: string; totalLabel: string; initialDir: string; total: Total
}) {
  const D = useMemo(() => new Map(dirs.map(d => [d.id, d])), [dirs])
  const m = (v: number | null, d?: number) => money(v, currency, d)
  // худшая: самый низкий ROMI, при равенстве больший расход; без таблицы самый высокий CPL
  const worst = useMemo(() => {
    const score = (r: CRow) => (sheet ? (r.romi ?? 0) : -(r.cpl ?? 0))
    return rows.reduce((a, c) => (score(c) < score(a) || (score(c) === score(a) && c.spend > a.spend) ? c : a), rows[0])
  }, [rows, sheet])
  const best = useMemo(() => (sheet ? rows.filter(r => (r.romi ?? 0) > 0).sort((a, b) => (b.romi ?? 0) - (a.romi ?? 0))[0] : undefined), [rows, sheet])

  const [dir, setDir] = useState(dirs.some(d => d.id === initialDir) ? initialDir : 'all')
  const [status, setStatus] = useState<'all' | 'on' | 'off'>('all')
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<'worst' | 'best' | 'spend'>('worst')
  const [open, setOpen] = useState<Set<string>>(() => new Set(worst && worst.romi != null && worst.romi < 0 ? [worst.id, worst.children[0]?.id].filter(Boolean) as string[] : []))
  const toggle = (id: string) => setOpen(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })

  const lost = rows.filter(r => r.revenue < r.spend).reduce((s, r) => s + r.spend, 0)
  const noSale = rows.filter(r => r.sales === 0)
  const maxV = Math.max(1, ...rows.map(r => Math.max(r.spend, sheet ? r.revenue : 0)))

  const text = (r: CRow) => (r.name + ' ' + r.children.map(a => a.name + ' ' + a.children.map(x => x.name).join(' ')).join(' ')).toLowerCase()
  const list = rows
    .filter(r => (dir === 'all' || r.dir === dir) && (status === 'all' || (status === 'on') === (r.status === 'ACTIVE')) && (!q || text(r).includes(q.toLowerCase())))
    .sort(sort === 'spend' ? (a, b) => b.spend - a.spend
      : sort === 'best' ? (a, b) => (sheet ? (b.romi ?? -1e9) - (a.romi ?? -1e9) : (a.cpl ?? 1e9) - (b.cpl ?? 1e9))
        : (a, b) => (sheet ? (a.romi ?? 1e9) - (b.romi ?? 1e9) : (b.cpl ?? 0) - (a.cpl ?? 0)) || b.spend - a.spend)

  const tags = (r: CRow) => {
    const cap = D.get(r.dir)?.cap
    return <>
      {sheet && r.sales === 0 && r.spend > 0 && <span className="tg r">0 продаж</span>}
      {cap != null && r.cpl != null && r.cpl > cap && <span className="tg y">CPL выше потолка</span>}
      {r.level === 'campaign' && best && r.id === best.id && <span className="tg g">лучший ROMI</span>}
    </>
  }
  const w = (v: number, scale: number) => `calc((100% - 78px) * ${Math.max(v / scale, v ? 0.02 : 0).toFixed(3)})`
  const vv = (r: CRow, scale: number) => (
    <div className="vv">
      <div className="vl">вложили<div className="vb"><i style={{ width: w(r.spend, scale), background: 'var(--ad)' }} /><b>{m(r.spend, 0)}</b></div></div>
      {sheet && <div className="vl">вернули<div className="vb">{r.revenue ? <><i style={{ width: w(r.revenue, scale), background: 'var(--mo)' }} /><b>{m(r.revenue, 0)}</b></> : <b className="no">{m(0, 0)}, продаж нет</b>}</div></div>}
    </div>
  )
  const mf = (r: CRow) => {
    const cap = D.get(r.dir)?.cap
    const over = cap != null && r.cpl != null && r.cpl > cap
    return (
      <div className="mf">
        <div><b>{nf(r.leads)}</b><span>заявки</span><small className={over ? 'over' : ''} data-tip={over ? `CPL выше потолка|CPL=${m(r.cpl)}|потолок=${m(cap!, 0)}` : undefined}>{r.cpl != null ? (over ? '↑ ' : '') + m(r.cpl) : '—'}</small></div>
        {sheet && <><em>›</em><div><b>{nf(r.quals)}</b><span>квалы</span><small>{r.cpql != null ? m(r.cpql) : '—'}</small></div>
          <em>›</em><div className={r.sales ? '' : 'zero'}><b>{nf(r.sales)}</b><span>продажи</span><small>{NB}</small></div></>}
      </div>
    )
  }
  const rm = (r: CRow) => sheet
    ? <div className="rm"><b className={r.romi == null ? '' : r.romi < 0 ? 'n' : r.romi >= 200 ? 'pp' : 'p'}>{romiText(r.romi)}</b><span>ROMI</span></div>
    : <div className="rm"><b className="p" style={{ background: 'var(--ad-s)', color: 'var(--ad-d)' }}>{m(r.cpl)}</b><span>CPL</span></div>
  const segColor = (() => { let g = 0, b = 0; return (r: CRow) => (sheet ? (r.revenue >= r.spend ? GREENS[g++ % 4] : 'var(--bad)') : BLUES[b++ % 4]) })()

  return (
    <>
      <div className="hrow rise">
        <h1>Кампании</h1>
        <div className="tabs" role="group" aria-label="Порядок">
          {([['worst', 'Худшие сначала'], ['best', 'Лучшие сначала'], ['spend', 'По расходу']] as const).map(([k, n]) => (
            <button key={k} type="button" className={sort === k ? 'on' : ''} aria-pressed={sort === k} onClick={() => setSort(k)}>{n}</button>
          ))}
        </div>
      </div>

      <section className="card budget rise" aria-label="Куда ушёл бюджет">
        <p className="say">
          {sheet ? <>Из <b>{m(total.spend, 0)}</b> окупились <b>{m(total.spend - lost, 0)}</b>.{' '}
            {lost > 0 && <span className="r"><b className="r">{m(lost, 0)}</b> ({Math.round((lost / total.spend) * 100)}{NB}%) ушли в {noSale.length && noSale.reduce((s, r) => s + r.spend, 0) === lost ? (noSale.length === 1 ? 'кампанию без продаж' : 'кампании без продаж') : 'кампании, которые не окупились'}.</span>}</>
            : <>Расход <b>{m(total.spend, 0)}</b> по кампаниям. Окупаемость появится, когда подключите таблицу.</>}
        </p>
        <div className="bar">
          {[...rows].sort((a, b) => b.spend - a.spend).map((r, k) => (
            <a key={r.id} className="seg" href={`#c-${r.id}`} onClick={() => { setDir('all'); setOpen(s => new Set(s).add(r.id)) }}
              style={{ flex: `${(r.spend / total.spend) * 100} 1 0`, background: segColor(r), animationDelay: `${k * 60}ms` }}
              data-tip={`${r.name}|расход=${m(r.spend, 0)}${sheet ? `|выручка=${m(r.revenue, 0)}|ROMI=${romiText(r.romi)}` : `|CPL=${m(r.cpl)}`}`}>
              <b>{m(r.spend, 0)}</b><span>{r.name.split(' · ')[1] ?? r.name}</span>
            </a>
          ))}
        </div>
        <div className="leg">
          {sheet ? <><span><i style={{ background: 'var(--mo)' }} />окупилась</span><span><i style={{ background: 'var(--bad)' }} />не окупилась</span></> : <span><i style={{ background: 'var(--ad)' }} />расход</span>}
          <span>ширина = доля расхода, наведите, чтобы увидеть кампанию</span>
        </div>
      </section>

      <div className="filters rise">
        {[{ id: 'all', name: 'Все', color: '' }, ...dirs].map(d => (
          <button key={d.id} type="button" className={`fc ${dir === d.id ? 'on' : ''}`} aria-pressed={dir === d.id} onClick={() => setDir(d.id)}>{d.color && <i style={{ background: d.color }} />}{d.name}</button>
        ))}
        {([['all', 'Любой статус'], ['on', 'Работают'], ['off', 'На паузе']] as const).map(([k, n]) => (
          <button key={k} type="button" className={`fc ${status === k ? 'on' : ''}`} aria-pressed={status === k} onClick={() => setStatus(k)}>{n}</button>
        ))}
        <label className="search"><Icon name="search" /><input placeholder="Поиск по названию" value={q} onChange={e => setQ(e.target.value)} aria-label="Поиск по названию" /></label>
      </div>

      <div className="list">
        {list.length === 0 && <div className="empty-k"><b>Ничего не нашлось</b><span>Снимите фильтр или измените поиск.</span></div>}
        {list.map(c => {
          const d = D.get(c.dir)
          const isO = open.has(c.id)
          const st = statusInfo(c.status)
          const sc = Math.max(c.spend, sheet ? c.revenue : 0) * 0.75
          return (
            <article key={c.id} id={`c-${c.id}`} className={`cc${c === worst && (!sheet || (c.romi ?? 0) < 0) ? ' worst' : ''}${isO ? ' open' : ''}`}>
              <div className="crow" role="button" tabIndex={0} aria-expanded={isO} onClick={() => toggle(c.id)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(c.id) } }}>
                <span className="cav" style={{ background: d?.color ?? '#8A90A0' }}>{(d?.name ?? '?')[0]}</span>
                <div className="cn"><b title={c.name}>{c.name}</b><small>{st.text} · {d?.name ?? 'Прочее'} {tags(c)}</small></div>
                {vv(c, maxV)}{mf(c)}{rm(c)}<span className="tog"><Icon name="chev" /></span>
              </div>
              {isO && (
                <div className="inner">
                  <div className="lh">Группы объявлений</div>
                  {c.children.map(a => {
                    const ao = open.has(a.id)
                    return (
                      <Fragment key={a.id}>
                        <div className={`sr${ao ? ' open' : ''}`}>
                          <div className="cn"><b title={a.name}>{a.name}</b><small>{a.status !== 'ACTIVE' && statusInfo(a.status).text}{tags(a)}</small></div>
                          {vv(a, sc)}{mf(a)}{rm(a)}
                          {a.children.length > 0 ? <button className="mini-tog" type="button" aria-label={ao ? 'Скрыть объявления' : 'Показать объявления'} aria-expanded={ao} onClick={() => toggle(a.id)}><Icon name="chev" /></button> : <span />}
                        </div>
                        {ao && a.children.map(ad => (
                          <div key={ad.id} className="sr ad">
                            <div className="cn"><b title={ad.name}>{ad.name}</b><small>объявление{ad.status !== 'ACTIVE' ? ' · ' + statusInfo(ad.status).text.toLowerCase() : ''} {tags(ad)}</small></div>
                            {vv(ad, sc)}{mf(ad)}{rm(ad)}<span />
                          </div>
                        ))}
                      </Fragment>
                    )
                  })}
                </div>
              )}
            </article>
          )
        })}

        {dir === 'all' && status !== 'on' && !q && paused.map(p => {
          const d = D.get(p.dir)
          return (
            <article key={p.id} className="cc paused">
              <div className="crow" style={{ cursor: 'default' }}>
                <span className="cav" style={{ background: d?.color ?? '#8A90A0', opacity: 0.5 }}>{(d?.name ?? '?')[0]}</span>
                <div className="cn"><b>{p.name}</b><small>Пауза · {p.note}</small></div><span /><span /><span /><span />
              </div>
            </article>
          )
        })}

        {noUtm && dir === 'all' && !q && (
          <article className="cc noutm">
            <div className="crow" style={{ cursor: 'default' }}>
              <span className="cav" style={{ background: '#C5CAD6' }}>?</span>
              <div className="cn"><b>Без UTM-метки<span className="help" data-tip="Почему эта строка есть|Заявки из таблицы без метки кампании.|Расхода у них нет, поэтому CPL и ROMI не считаются.|Поставьте UTM во всех объявлениях: строка для копирования в «Подключениях».">?</span></b><small>{plural(noUtm.leads, 'заявка пришла', 'заявки пришли', 'заявок пришли')} в таблицу без метки</small></div>
              <div className="vv"><div className="vl">вернули<div className="vb"><i style={{ width: w(noUtm.revenue, maxV), background: 'var(--mo)' }} /><b>{m(noUtm.revenue, 0)}</b></div></div></div>
              <div className="mf"><div><b>{nf(noUtm.leads)}</b><span>заявки</span></div><em>›</em><div><b>{nf(noUtm.quals)}</b><span>квалы</span></div><em>›</em><div><b>{nf(noUtm.sales)}</b><span>продажи</span></div></div>
              <span /><span />
            </div>
          </article>
        )}

        <div className="total">
          <div className="tt">{totalLabel}</div>
          <div><span>Вложили</span><b>{m(total.spend, 0)}</b></div>
          <div><span>Заявки · CPL</span><b>{nf(total.leads)} · {m(total.cpl)}</b></div>
          {sheet && <div><span>Квалы · продажи</span><b>{nf(total.quals)} · {nf(total.sales)}</b></div>}
          {sheet && <div><span>Вернули</span><b>{m(total.revenue, 0)}</b></div>}
          {sheet && <div><span>ROMI</span><b>{romiText(total.romi)}</b></div>}
        </div>
      </div>
    </>
  )
}
