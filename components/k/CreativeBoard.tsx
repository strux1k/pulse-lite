'use client'

import { useState } from 'react'
import Icon from '@/components/k/Icon'
import { money, plural, romiText } from '@/lib/format'

export type CType = 'video' | 'carousel' | 'photo'
export interface CardData {
  id: string
  name: string
  type: CType
  group: string
  dirId: string
  dirColor: string
  image?: string
  paused: boolean
  tags: Array<['best' | 'burn' | 'nos' | 'pause', string]>
  spend: number
  leads: number
  quals: number
  sales: number
  cpl: number | null
  romi: number | null
  cap?: number
}
export interface DirChip { id: string; name: string; color: string }

const TYN: Record<CType, string> = { video: 'Видео', carousel: 'Карусель', photo: 'Фото' }
const TYI: Record<CType, string> = { video: 'video', carousel: 'carousel', photo: 'image' }
type SortKey = 'sales' | 'romi' | 'cpl' | 'spend'
const SORTS: Array<[SortKey, string]> = [['sales', 'По продажам'], ['romi', 'По ROMI'], ['cpl', 'По CPL'], ['spend', 'По расходу']]

const ASC_NULL_LAST = (a: number | null, b: number | null) => (a == null ? 1 : b == null ? -1 : a - b)

export default function CreativeBoard({ cards, dirs, currency, sheet, demo }: { cards: CardData[]; dirs: DirChip[]; currency: string; sheet: boolean; demo: boolean }) {
  const sorts = sheet ? SORTS : SORTS.filter(([k]) => k === 'cpl' || k === 'spend')
  const [sort, setSort] = useState<SortKey>(sheet ? 'sales' : 'spend')
  const [dir, setDir] = useState('all')

  const list = cards.filter(c => dir === 'all' || c.dirId === dir).sort((a, b) => {
    if (sort === 'sales') return b.sales - a.sales || (b.romi ?? -Infinity) - (a.romi ?? -Infinity)
    if (sort === 'romi') return (b.romi ?? -Infinity) - (a.romi ?? -Infinity)
    if (sort === 'cpl') return ASC_NULL_LAST(a.cpl, b.cpl)
    return b.spend - a.spend
  })

  return (
    <>
      <div className="bar rise">
        <span className="lb">Сортировка</span>
        <div className="chips" role="group" aria-label="Сортировка">
          {sorts.map(([k, n]) => <button key={k} type="button" className={k === sort ? 'on' : ''} onClick={() => setSort(k)}>{n}</button>)}
        </div>
        <span className="lb" style={{ marginLeft: 8 }}>Направление</span>
        <div className="chips" role="group" aria-label="Направление">
          <button type="button" className={dir === 'all' ? 'on' : ''} onClick={() => setDir('all')}>Все</button>
          {dirs.map(d => <button key={d.id} type="button" className={dir === d.id ? 'on' : ''} onClick={() => setDir(d.id)}><i style={{ background: d.color }} />{d.name}</button>)}
        </div>
        <span className="sp2" />
        <span className="cnt">{plural(list.length, 'объявление', 'объявления', 'объявлений')}</span>
      </div>
      <section className="cgrid" aria-label="Объявления">
        {list.map(a => {
          const r = a.romi
          const rc = r != null && r > 0 ? 'pos' : r != null && r < 0 ? 'neg' : 'zero'
          const showImg = !demo && !!a.image
          return (
            <article key={a.id} className={`cc${a.paused ? ' paused' : ''}`}>
              <div className="pv">
                <div className="tags">{a.tags.map(([c, t]) => <span key={c} className={`tg ${c}`}>{t}</span>)}</div>
                {showImg ? (
                  <div className="fr img">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={a.image} alt={a.name} loading="lazy" />
                    {a.type === 'video' && <span className="play sm"><svg viewBox="0 0 24 24"><path d="M7 4.5v15l13-7.5z" /></svg></span>}
                  </div>
                ) : (
                  <div className="fr">
                    {a.type === 'video' ? <span className="play"><svg viewBox="0 0 24 24"><path d="M7 4.5v15l13-7.5z" /></svg></span> : <Icon name={TYI[a.type]} />}
                    <span>{TYN[a.type]}</span>
                    {a.type === 'carousel' && <span className="dots"><i /><i /><i /><i /></span>}
                  </div>
                )}
              </div>
              <div className="nm">
                <b title={a.name}>{a.name}</b>
                <small title={a.group}><i style={{ background: a.dirColor }} />{a.group}</small>
              </div>
              <div className="big3">
                <div><span>Заявки</span><b className="ad">{a.leads}</b></div>
                <div><span>Продажи</span><b className={sheet && a.sales ? 'mo' : 'zero'}>{sheet ? a.sales : '—'}</b></div>
                <div><span>ROMI</span><b className={rc}>{sheet ? romiText(r) : '—'}</b></div>
              </div>
              <div className="sm3">
                <span>Расход <b>{money(a.spend, currency)}</b></span>
                <span>CPL <b className={a.cap && a.cpl != null && a.cpl > a.cap ? 'over' : ''}>{money(a.cpl, currency, 2)}</b></span>
                <span>Квалы <b>{sheet ? a.quals : '—'}</b></span>
              </div>
            </article>
          )
        })}
      </section>
    </>
  )
}
