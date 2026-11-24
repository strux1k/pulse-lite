'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import Icon from '@/components/k/Icon'

export interface Step { title: string; status: 'ok' | 'warn' | 'bad'; detail: string; fix?: string; section?: number; copy?: string }

const MARK = {
  ok: <svg viewBox="0 0 24 24"><path d="m5 12 5 5 9-10" /></svg>,
  warn: <>!</>,
  bad: <svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" /></svg>,
}
const LAB = { ok: 'Готово', warn: 'Внимание', bad: 'Не работает' }

function Copy({ text }: { text: string }) {
  const [done, setDone] = useState(false)
  return (
    <button className={`copy${done ? ' done' : ''}`} type="button" onClick={() => {
      try { void navigator.clipboard?.writeText(text) } catch { /* буфер недоступен */ }
      setDone(true)
      setTimeout(() => setDone(false), 1600)
    }}>{done ? 'Скопировано' : 'Скопировать'}</button>
  )
}

export default function Checklist({ steps, checkedAt }: { steps: Step[]; checkedAt: string }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const ok = steps.filter(s => s.status === 'ok').length
  const bad = steps.some(s => s.status === 'bad')
  const all = ok === steps.length

  return (
    <div className="cw">
      {all ? (
        <div className="allok rise">
          <span className="ck"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 5 5 9-10" /></svg></span>
          Всё работает, цифры свежие
          <span>последняя проверка {checkedAt}</span>
        </div>
      ) : (
        <section className="card hero rise" aria-label="Готовность">
          <div className="n">{ok}<small>/{steps.length}</small></div>
          <div>
            <h1>Готово {ok} из {steps.length}</h1>
            <p>{bad ? 'Есть ошибки: цифры могут быть неполными. Начните с красных шагов.' : 'Цифры уже считаются. Шаги ниже стоит доделать, чтобы им можно было верить до цента.'}</p>
            <div className="segs" style={{ gridTemplateColumns: `repeat(${steps.length},1fr)` }}>
              {steps.map((s, i) => <i key={i} className={s.status} style={{ animationDelay: `${i * 60}ms` }} title={s.title} />)}
            </div>
          </div>
          <div className="re">
            <button className="btn" type="button" onClick={() => start(() => router.refresh())} disabled={pending}><Icon name="refresh" />{pending ? 'Проверяем…' : 'Проверить снова'}</button>
            <span>последняя проверка {checkedAt}</span>
          </div>
        </section>
      )}
      <div className="list">
        {steps.map((s, i) => (
          <article key={i} className={`stp ${s.status} rise`}>
            <span className="dot" aria-label={LAB[s.status]}>{MARK[s.status]}</span>
            <div className="t"><em>Шаг {i + 1}</em><b>{s.title}</b></div>
            <span className="lab">{LAB[s.status]}</span>
            <div className="d">{s.detail}</div>
            {s.status !== 'ok' && s.fix && (
              <div className="fix">
                <h3>Что сделать{s.section != null && <a href="#">README, раздел {s.section}</a>}</h3>
                <p>{s.fix}</p>
                {s.copy && <div className="code"><code>{s.copy}</code><Copy text={s.copy} /></div>}
              </div>
            )}
          </article>
        ))}
      </div>
    </div>
  )
}
