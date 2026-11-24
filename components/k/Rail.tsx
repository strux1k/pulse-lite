'use client'

import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import Icon from './Icon'

const ITEMS = [
  { sub: '', label: 'Обзор', icon: 'grid' },
  { sub: '/campaigns', label: 'Кампании', icon: 'list' },
  { sub: '/funnel', label: 'Воронка', icon: 'funnel' },
  { sub: '/creatives', label: 'Креативы', icon: 'image' },
  { sub: '/connections', label: 'Подключения', icon: 'plug' },
]

/** Панель слева (на телефоне снизу). Период из адреса переносится на другой экран */
export default function Rail({ projectId, demo, auth }: { projectId: string; demo: boolean; auth: boolean }) {
  const path = usePathname()
  const sp = useSearchParams()
  const q = new URLSearchParams()
  for (const k of ['p', 'from', 'to']) { const v = sp.get(k); if (v) q.set(k, v) }
  const qs = q.toString()
  const base = `/p/${projectId}`
  return (
    <nav className="rail" aria-label="Разделы">
      <span className="mk"><Icon name="pulse" /></span>
      {ITEMS.map(i => {
        const href = base + i.sub
        const on = i.sub === '' ? path === base : path.startsWith(href)
        return <Link key={i.sub} href={qs ? `${href}?${qs}` : href} className={on ? 'on' : ''} aria-current={on ? 'page' : undefined}><Icon name={i.icon} />{i.label}</Link>
      })}
      {demo && <span className="demo-dot">Демо</span>}
      {auth && <form action="/api/logout" method="post" style={demo ? undefined : { marginTop: 'auto' }}><button className="out" type="submit">Выйти</button></form>}
    </nav>
  )
}
