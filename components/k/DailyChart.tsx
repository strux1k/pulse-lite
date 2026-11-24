'use client'

import { useState } from 'react'
import { dayLabel, money, nf } from '@/lib/format'

interface Props {
  dates: string[]
  series: Record<string, { spend: number[]; leads: number[] }>
  /** Квалы, продажи, выручка по дню заявки из таблицы; null без таблицы */
  crm: Record<string, { quals: number[]; sales: number[]; revenue: number[] }> | null
  options: { id: string; name: string; color: string }[]
  currency: string
}

/** Заявки областью, CPL линией, продажи точками под графиком. Наведение показывает день */
export default function DailyChart({ dates, series, crm, options, currency }: Props) {
  const [cur, setCur] = useState('all')
  const [hover, setHover] = useState<number | null>(null)
  const L = series[cur]?.leads ?? []
  const S = series[cur]?.spend ?? []
  const C = crm?.[cur] ?? null
  const n = L.length
  const W = 1180, H = 240, pl = 28, pr = 38, top = 12, ch = 170
  const step = n > 1 ? (W - pl - pr) / (n - 1) : 0
  const mx = Math.max(4, Math.ceil(Math.max(...L, 1) / 4) * 4)
  const cpl = L.map((v, i) => (v ? S[i] / v : null))
  const cm = Math.max(2, Math.ceil(Math.max(...cpl.map(c => c ?? 0), 1) / 2) * 2)
  const X = (i: number) => pl + i * step, Y = (v: number) => top + ch - (v / mx) * ch, YC = (v: number) => top + ch - (v / cm) * ch
  const smooth = (pts: [number, number][]) => pts.map((p, i) => { if (!i) return `M${p[0]} ${p[1]}`; const q = pts[i - 1], m = (q[0] + p[0]) / 2; return `C${m} ${q[1]} ${m} ${p[1]} ${p[0]} ${p[1]}` }).join(' ')
  const lp = L.map((v, i) => [X(i), Y(v)] as [number, number])
  // CPL рисуем только по дням с заявками
  const cplPts = cpl.map((c, i) => (c == null ? null : ([X(i), YC(c)] as [number, number]))).filter(Boolean) as [number, number][]
  const every = Math.max(1, Math.ceil(n / 16))

  const onMove = (e: React.MouseEvent<SVGRectElement>) => {
    const r = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect()
    const x = ((e.clientX - r.left) / r.width) * W
    setHover(Math.max(0, Math.min(n - 1, Math.round((x - pl) / (step || 1)))))
  }
  const hi = hover
  const tip = hi == null ? undefined : [
    dayLabel(dates[hi]),
    `Заявки=${nf(L[hi])}`,
    `CPL=${L[hi] ? money(S[hi] / L[hi], currency) : '—'}`,
    ...(C ? [`Квалы=${nf(C.quals[hi])}`, `Продажи=${nf(C.sales[hi])}`, `Выручка=${money(C.revenue[hi], currency, 0)}`] : []),
  ].join('|')

  return (
    <>
      <div className="ch">
        <h2>Заявки{C ? ' и продажи' : ''} по дням</h2>
        <div className="cseg">
          {[{ id: 'all', name: 'Все', color: '' }, ...options].map(o => (
            <button key={o.id} type="button" className={cur === o.id ? 'on' : ''} onClick={() => setCur(o.id)} aria-pressed={cur === o.id}>
              {o.color && <i style={{ background: o.color }} />}{o.name}
            </button>
          ))}
        </div>
      </div>
      <div className="leg">
        <span><i style={{ width: 14, height: 8, borderRadius: 3, background: 'linear-gradient(#2F6BFF,#A9C1FF)' }} />Заявки</span>
        <span><i style={{ width: 14, height: 2, background: 'var(--ink)' }} />CPL</span>
        {C && <span><i style={{ width: 9, height: 9, borderRadius: '50%', background: 'var(--mo)' }} />Продажи</span>}
      </div>
      <div id="chart">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Заявки, CPL и продажи по дням">
          <defs><linearGradient id="ga" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2F6BFF" stopOpacity=".45" /><stop offset="1" stopColor="#2F6BFF" stopOpacity=".03" /></linearGradient></defs>
          {[0, 1, 2, 3, 4].map(g => {
            const y = top + (ch * g) / 4
            return <g key={g}><line x1={pl} x2={W - pr} y1={y} y2={y} stroke="#E7EAF1" /><text x={pl - 8} y={y + 4} fontSize="10.5" fill="#878C9D" textAnchor="end">{mx - (mx * g) / 4}</text><text x={W - pr + 8} y={y + 4} fontSize="10.5" fill="#878C9D">{money(cm - (cm * g) / 4, currency, 0)}</text></g>
          })}
          {n > 1 && <><path d={`${smooth(lp)} L${X(n - 1)} ${top + ch} L${pl} ${top + ch} Z`} fill="url(#ga)" /><path d={smooth(lp)} fill="none" stroke="#2F6BFF" strokeWidth="3" /></>}
          {cplPts.length > 1 && <path d={smooth(cplPts)} fill="none" stroke="#111318" strokeWidth="1.8" />}
          {C && C.sales.map((k, i) => (k ? <circle key={i} cx={X(i)} cy={top + ch + 30} r={Math.min(12, 5 + k * 2.5)} fill="#0C9A56" opacity={hi == null || hi === i ? 0.9 : 0.3} /> : null))}
          {dates.map((d, i) => (i % every === 0 ? <text key={d} x={X(i)} y={H - 2} fontSize="10.5" fill="#878C9D" textAnchor="middle">{Number(d.slice(8))}</text> : null))}
          {hi != null && <><line x1={X(hi)} x2={X(hi)} y1={top} y2={top + ch + 40} stroke="#111318" opacity=".25" /><circle cx={X(hi)} cy={Y(L[hi])} r="6" fill="#fff" stroke="#2F6BFF" strokeWidth="3" /></>}
          <rect x={pl - step / 2} y="0" width={W - pl - pr + step} height={H} fill="transparent" style={{ cursor: 'crosshair' }} onMouseMove={onMove} onMouseLeave={() => setHover(null)} data-tip={tip} />
        </svg>
      </div>
    </>
  )
}
