'use client'

import { useEffect, useState } from 'react'
import { money, nf, romiText } from '@/lib/format'

/** Цифра досчитывается от нуля за 700 мс. kind: деньги, ROMI со знаком или просто число */
export default function CountUp({ value, kind, currency = 'USD' }: { value: number; kind: 'money' | 'romi' | 'num'; currency?: string }) {
  const fmt = (v: number) => (kind === 'money' ? money(v, currency, 0) : kind === 'romi' ? romiText(v) : nf(v))
  const [v, setV] = useState(value)
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { setV(value); return }
    const t0 = performance.now()
    let raf = 0
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / 700)
      setV(value * (1 - Math.pow(1 - k, 3)))
      if (k < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [value])
  return <>{fmt(Math.round(v))}</>
}
