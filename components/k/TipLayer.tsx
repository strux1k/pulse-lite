'use client'

import { usePathname, useSearchParams } from 'next/navigation'
import { useEffect } from 'react'

/**
 * Одна подсказка на страницу. Любой элемент с data-tip показывает её при наведении.
 * Формат data-tip: «Заголовок|подпись=значение|ещё строка». Строка без «=» выводится целиком.
 * Ещё раскладывает очередь появления блоков .rise (шаг 40 мс).
 */
export default function TipLayer() {
  const path = usePathname()
  const qs = useSearchParams().toString()
  useEffect(() => {
    document.querySelectorAll<HTMLElement>('.rise').forEach((e, i) => e.style.setProperty('--i', String(Math.min(i, 14))))
  }, [path, qs])
  useEffect(() => {
    const t = document.createElement('div')
    t.className = 'tip'
    t.setAttribute('role', 'tooltip')
    document.body.appendChild(t)
    const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!))
    const move = (e: MouseEvent) => {
      const el = (e.target as HTMLElement).closest?.('[data-tip]') as HTMLElement | null
      if (!el) { t.style.opacity = '0'; return }
      const [head, ...rows] = (el.dataset.tip ?? '').split('|')
      t.innerHTML = `<b>${esc(head)}</b>` + rows.filter(Boolean).map(r => { const i = r.indexOf('='); return i < 0 ? `<div><span>${esc(r)}</span></div>` : `<div><span>${esc(r.slice(0, i))}</span><span>${esc(r.slice(i + 1))}</span></div>` }).join('')
      t.style.opacity = '1'
      const w = t.offsetWidth, h = t.offsetHeight
      let l = e.clientX + 16, tp = e.clientY + 16
      if (l + w > innerWidth - 8) l = e.clientX - w - 16
      if (tp + h > innerHeight - 8) tp = e.clientY - h - 16
      t.style.left = l + 'px'; t.style.top = tp + 'px'
    }
    document.addEventListener('mousemove', move)
    return () => { document.removeEventListener('mousemove', move); t.remove() }
  }, [])
  return null
}
