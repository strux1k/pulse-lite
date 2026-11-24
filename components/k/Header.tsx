'use client'

import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { initial, rangeLabel } from '@/lib/format'
import { PRESETS, parsePeriod, prevRange } from '@/lib/period'
import Icon from './Icon'

const TITLES: Record<string, string> = { '': 'Обзор', campaigns: 'Кампании', funnel: 'Воронка', creatives: 'Креативы', connections: 'Подключения' }

/** Шапка: клиент, экран и период, демо-метка, выбор периода, выгрузка в Excel */
export default function Header({ projects, projectId, demo }: { projects: { id: string; name: string }[]; projectId: string; demo: boolean }) {
  const path = usePathname()
  const router = useRouter()
  const sp = useSearchParams()
  const sub = path.split('/').slice(3).join('/')
  const name = projects.find(p => p.id === projectId)?.name ?? ''
  const period = parsePeriod(Object.fromEntries(sp.entries()))
  const prev = prevRange(period)
  const isConn = sub === 'connections'
  const [open, setOpen] = useState(false)
  const [from, setFrom] = useState(sp.get('from') ?? period.from)
  const [to, setTo] = useState(sp.get('to') ?? period.to)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', close); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc) }
  }, [open])

  const subline = isConn ? 'Подключения · проверка при каждом открытии'
    : `${TITLES[sub] ?? ''} · ${rangeLabel(period.from, period.to)}${sub === '' ? `, сравнение с ${rangeLabel(prev.from, prev.to, false)}` : ''}`
  const qs = sp.toString()

  return (
    <header className="top rise">
      <div className="who">
        <span className="ava">{initial(name)}</span>
        <div>
          <b>{name}{demo && !/демо/i.test(name) ? ' · демо' : ''}{projects.length > 1 && <Icon name="chev" />}</b>
          <small>{subline}</small>
        </div>
        {projects.length > 1 && (
          <select aria-label="Клиент" value={projectId} onChange={e => router.push(`/p/${e.target.value}${sub ? '/' + sub : ''}${qs ? '?' + qs : ''}`)}>
            {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        )}
      </div>
      <span className="sp" />
      {demo && <span className="demo-chip">Демо-данные{!isConn && <> · <Link href={`/p/${projectId}/connections`}>подключить кабинет</Link></>}</span>}
      {!isConn && (
        <div className="per-wrap" ref={box}>
          <button className="pill-btn per" type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
            <Icon name="cal" />{period.key === 'custom' ? rangeLabel(period.from, period.to, false) : period.label}<Icon name="chev" />
          </button>
          {open && (
            <div className="per-menu" role="menu">
              {PRESETS.map(p => (
                <Link key={p.key} href={`${path}?p=${p.key}`} className={period.key === p.key ? 'on' : ''} onClick={() => setOpen(false)}>{p.label}</Link>
              ))}
              <div className="rng">
                <input type="date" value={from} onChange={e => setFrom(e.target.value)} aria-label="С даты" />
                <input type="date" value={to} onChange={e => setTo(e.target.value)} aria-label="По дату" />
                <button type="button" onClick={() => { if (from && to && from <= to) { router.push(`${path}?from=${from}&to=${to}`); setOpen(false) } }}>Показать свой период</button>
              </div>
            </div>
          )}
        </div>
      )}
      {!isConn && <a className="round" href={`/api/export/${projectId}${qs ? '?' + qs : ''}`} title="Выгрузить в Excel" aria-label="Выгрузить в Excel"><Icon name="down" /></a>}
    </header>
  )
}
