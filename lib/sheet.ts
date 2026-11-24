/**
 * Заявки из Google Таблицы. Таблицу отдаёт скрипт apps-script/webhook.gs:
 * GET {sheetUrl}?token={SHEET_TOKEN} возвращает строки без имён и телефонов.
 */
import type { Lead, LeadStatus } from './types'

export function normalizeStatus(raw: unknown): LeadStatus {
  const s = String(raw ?? '').trim().toLowerCase()
  if (!s) return 'new'
  if (/^не\s?квал|unqual|отказ|lost|reject|отклон|нецелев|закрыт/.test(s)) return 'lost'
  if (/прода|оплач|won|sold|sale|paid/.test(s)) return 'won'
  if (/квал|qual/.test(s)) return 'qual'
  return 'new'
}

/** Принимает 2026-11-03, 2026-11-03T10:00:00, 03.11.2026, объект даты. Возвращает ГГГГ-ММ-ДД или '' */
export function parseDate(raw: unknown): string {
  const s = String(raw ?? '').trim()
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`
  const ru = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})/)
  if (ru) return `${ru[3]}-${ru[2].padStart(2, '0')}-${ru[1].padStart(2, '0')}`
  return ''
}

export function parseAmount(raw: unknown): number {
  if (typeof raw === 'number') return isFinite(raw) ? raw : 0
  const s = String(raw ?? '').replace(/\s/g, '').replace(',', '.').replace(/[^0-9.\-]/g, '')
  const n = parseFloat(s)
  return isFinite(n) ? n : 0
}

type Row = Record<string, unknown>

function toLead(r: Row, i: number): Lead | null {
  const get = (k: string) => String(r[k] ?? '').trim()
  const createdAt = parseDate(r.created_at)
  if (!createdAt) return null
  return {
    id: get('lead_id') || `row-${i}`,
    createdAt,
    utmCampaign: get('utm_campaign'),
    utmTerm: get('utm_term'),
    utmContent: get('utm_content'),
    campaignName: get('campaign_name'),
    status: normalizeStatus(r.status),
    amount: parseAmount(r.amount),
    soldAt: parseDate(r.sold_at),
  }
}

export async function fetchLeads(sheetUrl: string): Promise<Lead[]> {
  const key = process.env.SHEET_TOKEN
  if (!key) throw new Error('SHEET_TOKEN не задан')
  const url = new URL(sheetUrl)
  url.searchParams.set('token', key)
  let text: string
  try {
    text = await (await fetch(url.toString(), { next: { revalidate: 60 } })).text()
  } catch {
    throw new Error('не удалось связаться со скриптом таблицы (проверьте sheetUrl)')
  }
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    throw new Error('скрипт ответил не JSON: проверьте адрес и доступ «Все» при публикации')
  }
  const body = json as { ok?: boolean; error?: string; rows?: Row[] }
  if (!Array.isArray(json) && body.ok === false) throw new Error(body.error === 'forbidden' ? 'ключ SHEET_TOKEN не совпал с READ_TOKEN в скрипте' : String(body.error))
  const rows = Array.isArray(json) ? (json as Row[]) : body.rows ?? []
  return rows.map(toLead).filter((l): l is Lead => l !== null)
}
