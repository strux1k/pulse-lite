/** Цвета (CSS-переменные из globals.css) и форматирование чисел. */

export const C = {
  bg: 'var(--bg)',
  surface: 'var(--surface)',
  surface2: 'var(--surface2)',
  ink: 'var(--ink)',
  ink2: 'var(--ink2)',
  muted: 'var(--muted)',
  faint: 'var(--faint)',
  line: 'var(--line)',
  line2: 'var(--line2)',
  lineStrong: 'var(--line-strong)',
  accent: 'var(--accent)',
  accentSoft: 'var(--accent-soft)',
  good: 'var(--good)',
  goodBg: 'var(--good-bg)',
  bad: 'var(--bad)',
  badBg: 'var(--bad-bg)',
  warn: 'var(--warn)',
  warnBg: 'var(--warn-bg)',
}

export type Tone = 'good' | 'bad' | 'warn' | 'accent' | 'neutral'

export const TONES: Record<Tone, { fg: string; bg: string }> = {
  good: { fg: C.good, bg: C.goodBg },
  bad: { fg: C.bad, bg: C.badBg },
  warn: { fg: C.warn, bg: C.warnBg },
  accent: { fg: C.accent, bg: C.accentSoft },
  neutral: { fg: C.muted, bg: C.surface2 },
}

export const DASH = '–'
/** Неразрывный пробел: между числом и %, внутри «$2 230» */
export const NB = '\u00a0'

export function nf(v: number, d = 0): string {
  return Number(v).toLocaleString('ru-RU', { minimumFractionDigits: d, maximumFractionDigits: d })
}

const PREFIX: Record<string, string> = { USD: '$', EUR: '€', GBP: '£' }
const SUFFIX: Record<string, string> = { PLN: 'zł', UAH: '₴', KZT: '₸', CZK: 'Kč', TRY: '₺', GEL: '₾', AED: 'AED' }

/** Деньги: $1 413, $3,42. Для мелких сумм две цифры после запятой */
export function money(v: number | null | undefined, cur: string, d?: number): string {
  if (v == null || !isFinite(v)) return DASH
  const s = nf(Math.abs(v), d ?? (Math.abs(v) < 20 ? 2 : 0))
  const sign = v < 0 ? '−' : ''
  if (PREFIX[cur]) return sign + PREFIX[cur] + s
  return `${sign}${s} ${SUFFIX[cur] ?? cur}`
}

export function pc(v: number | null | undefined, d = 1): string {
  if (v == null || !isFinite(v)) return DASH
  return nf(v, d) + NB + '%'
}

export function pcAuto(v: number | null | undefined): string {
  if (v == null || !isFinite(v)) return DASH
  return pc(v, v < 2 ? 2 : v < 10 ? 1 : 0)
}

/** ROMI со знаком: +120% или −12% */
export function romiText(v: number | null): string {
  if (v == null || !isFinite(v)) return DASH
  return `${v > 0 ? '+' : v < 0 ? '−' : ''}${nf(Math.abs(v))}${NB}%`
}

export function dm(iso: string): string {
  return `${iso.slice(8, 10)}.${iso.slice(5, 7)}`
}

/** Изменение к прошлому периоду. goodUp: рост это хорошо (заявки) или плохо (CPL) */
export function change(cur: number | null, prev: number | null, goodUp: boolean | null): { text: string; tone: Tone } {
  if (cur == null || prev == null || prev === 0 || !isFinite(cur) || !isFinite(prev)) return { text: DASH, tone: 'neutral' }
  const p = (cur - prev) / Math.abs(prev) * 100
  if (Math.abs(p) < 0.5) return { text: '0' + NB + '%', tone: 'neutral' }
  const text = (p > 0 ? '↑' : '↓') + (p > 0 ? '+' : '−') + nf(Math.abs(p)) + NB + '%'
  if (goodUp === null || Math.abs(p) < 2) return { text, tone: 'neutral' }
  return { text, tone: (p > 0) === goodUp ? 'good' : 'bad' }
}

/** Статус из effective_status Meta: подпись и цвет */
export function statusInfo(s: string): { text: string; tone: Tone } {
  switch (s) {
    case 'ACTIVE': return { text: 'Работает', tone: 'good' }
    case 'PAUSED': return { text: 'Пауза', tone: 'neutral' }
    case 'CAMPAIGN_PAUSED': return { text: 'Кампания на паузе', tone: 'neutral' }
    case 'ADSET_PAUSED': return { text: 'Группа на паузе', tone: 'neutral' }
    case 'ARCHIVED': return { text: 'Архив', tone: 'neutral' }
    case 'DELETED': return { text: 'Удалена', tone: 'neutral' }
    case 'IN_PROCESS': return { text: 'Обработка', tone: 'accent' }
    case 'PENDING_REVIEW': return { text: 'На проверке', tone: 'accent' }
    case 'DISAPPROVED': return { text: 'Отклонена', tone: 'bad' }
    case 'WITH_ISSUES': return { text: 'Есть проблемы', tone: 'warn' }
    case 'PENDING_BILLING_INFO': return { text: 'Нет оплаты', tone: 'bad' }
    default: return { text: s ? s.toLowerCase() : DASH, tone: 'neutral' }
  }
}

/** Число со словом: plural(3, 'заявка', 'заявки', 'заявок') → «3 заявки» */
export function plural(n: number, one: string, few: string, many: string): string {
  const m = Math.abs(n) % 100, k = m % 10
  return nf(n) + NB + (m > 10 && m < 20 ? many : k === 1 ? one : k >= 2 && k <= 4 ? few : many)
}

const MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря']
export const MONTHS_SHORT = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек']

/** Период по-человечески: «1–23 ноября 2026», «28 октября – 3 ноября 2026» */
export function rangeLabel(from: string, to: string, year = true): string {
  const [fy, fm, fd] = from.split('-').map(Number)
  const [ty, tm, td] = to.split('-').map(Number)
  const y = year ? ' ' + ty : ''
  if (from === to) return `${td} ${MONTHS_GEN[tm - 1]}${y}`
  if (fy === ty && fm === tm) return `${fd}–${td} ${MONTHS_GEN[tm - 1]}${y}`
  if (fy === ty) return `${fd} ${MONTHS_GEN[fm - 1]} – ${td} ${MONTHS_GEN[tm - 1]}${y}`
  return `${fd} ${MONTHS_GEN[fm - 1]} ${fy} – ${td} ${MONTHS_GEN[tm - 1]} ${ty}`
}

/** День месяца словами: «23 ноября» */
export const dayLabel = (iso: string) => `${Number(iso.slice(8))} ${MONTHS_GEN[Number(iso.slice(5, 7)) - 1]}`

/** Буква для аватара: из «Студия «Ритм»» берём «Р» */
export function initial(name: string): string {
  const q = name.match(/[«"]([^»"]+)/)
  return (q ? q[1] : name).trim().charAt(0).toUpperCase()
}

/** Тон дельты как класс .dl: good, bad, flat */
export const dlClass = (t: Tone) => (t === 'good' ? 'good' : t === 'bad' ? 'bad' : 'flat')
