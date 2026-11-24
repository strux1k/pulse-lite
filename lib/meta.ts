/**
 * Чтение данных Meta Marketing API (Graph API v21.0). Только чтение, токену хватает права ads_read.
 *
 * Правила, чтобы цифры совпадали с Ads Manager:
 *  - окно атрибуции 7d_click (в запросах с breakdowns его не ставим, здесь breakdowns нет);
 *  - заявки считаем только по одному типу действия (project.leadAction), иначе получится двойной счёт;
 *  - статус берём из effective_status, а не из status.
 */
import type { Ad, Adset, Campaign, Creative, Fact } from './types'

// META_GRAPH_URL нужен только для тестов с подставным сервером, в обычной работе не задаётся
const BASE = process.env.META_GRAPH_URL ?? 'https://graph.facebook.com/v21.0'
const REVALIDATE = 300

type Json = Record<string, unknown>

function token(): string {
  const t = process.env.META_ACCESS_TOKEN
  if (!t) throw new Error('META_ACCESS_TOKEN не задан')
  return t
}

async function request(url: string): Promise<Json> {
  let json: Json
  try {
    const res = await fetch(url, { next: { revalidate: REVALIDATE } })
    json = (await res.json()) as Json
  } catch {
    throw new Error('не удалось связаться с Meta (нет сети или ответ не JSON)')
  }
  if (json.error) throw new Error(String((json.error as { message?: string }).message ?? 'ошибка Meta'))
  return json
}

export function graph(path: string, params: Record<string, string> = {}): Promise<Json> {
  const url = new URL(`${BASE}/${path.replace(/^\/+/, '')}`)
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v)
  url.searchParams.set('access_token', token())
  return request(url.toString())
}

/** Все страницы списка: идём по paging.next, пока он есть */
export async function graphAll(path: string, params: Record<string, string>, maxPages = 40): Promise<Json[]> {
  const out: Json[] = []
  let page = await graph(path, { limit: '500', ...params })
  for (let i = 0; i < maxPages; i++) {
    out.push(...((page.data as Json[]) ?? []))
    const next = (page.paging as { next?: string } | undefined)?.next
    if (!next) break
    page = await request(next)
  }
  return out
}

const num = (v: unknown) => (v == null || v === '' ? 0 : Number(v))
const str = (v: unknown) => (v == null ? '' : String(v))

// ─── Проверки токена и кабинета (экран «Подключения») ────────────────────────

export async function checkToken(): Promise<{ name: string }> {
  const me = await graph('me', { fields: 'id,name' })
  return { name: str(me.name) }
}

export async function checkAccount(id: string): Promise<{ name: string; status: number; currency: string }> {
  const a = await graph(id, { fields: 'name,account_status,currency' })
  return { name: str(a.name), status: num(a.account_status), currency: str(a.currency) }
}

// ─── Структура: кампании, группы, объявления ─────────────────────────────────

const CAMPAIGN_STATUSES = '["ACTIVE","PAUSED","ARCHIVED","IN_PROCESS","WITH_ISSUES"]'
const ENTITY_STATUSES =
  '["ACTIVE","PAUSED","ARCHIVED","CAMPAIGN_PAUSED","ADSET_PAUSED","IN_PROCESS","WITH_ISSUES","DISAPPROVED","PENDING_REVIEW"]'

export async function fetchStructure(accountId: string): Promise<{ campaigns: Campaign[]; adsets: Adset[]; ads: (Ad & { creativeId?: string })[] }> {
  const [c, s, a] = await Promise.all([
    graphAll(`${accountId}/campaigns`, { fields: 'id,name,effective_status', effective_status: CAMPAIGN_STATUSES }),
    graphAll(`${accountId}/adsets`, { fields: 'id,name,effective_status,campaign_id', effective_status: ENTITY_STATUSES }),
    graphAll(`${accountId}/ads`, { fields: 'id,name,effective_status,adset_id,campaign_id,creative{id}', effective_status: ENTITY_STATUSES }),
  ])
  return {
    campaigns: c.map(r => ({ id: str(r.id), name: str(r.name), status: str(r.effective_status) })),
    adsets: s.map(r => ({ id: str(r.id), name: str(r.name), status: str(r.effective_status), campaignId: str(r.campaign_id) })),
    ads: a.map(r => ({
      id: str(r.id),
      name: str(r.name),
      status: str(r.effective_status),
      adsetId: str(r.adset_id),
      campaignId: str(r.campaign_id),
      creativeId: str((r.creative as Json | undefined)?.id) || undefined,
    })),
  }
}

/** Превью и тексты креативов пачками по 50 через ?ids= */
export async function fetchCreatives(ids: string[]): Promise<Record<string, Creative>> {
  const out: Record<string, Creative> = {}
  for (let i = 0; i < ids.length; i += 50) {
    const chunk = ids.slice(i, i + 50)
    try {
      const j = await graph('', { ids: chunk.join(','), fields: 'thumbnail_url,image_url,title,body' })
      for (const id of chunk) {
        const r = j[id] as Json | undefined
        if (r) out[id] = { image: str(r.image_url) || str(r.thumbnail_url) || undefined, title: str(r.title) || undefined, body: str(r.body) || undefined }
      }
    } catch {
      // Превью не критичны: без них карточка просто будет без картинки
    }
  }
  return out
}

// ─── Цифры по дням ───────────────────────────────────────────────────────────

interface Action { action_type: string; value?: string; '7d_click'?: string }

function actionValue(actions: unknown, type: string): number {
  const a = (Array.isArray(actions) ? (actions as Action[]) : []).find(x => x.action_type === type)
  return a ? num(a['7d_click'] ?? a.value) : 0
}

export async function fetchFacts(accountId: string, level: 'adset' | 'ad', from: string, to: string, leadAction: string): Promise<Fact[]> {
  const rows = await graphAll(`${accountId}/insights`, {
    level,
    time_increment: '1',
    time_range: JSON.stringify({ since: from, until: to }),
    fields: 'campaign_id,adset_id,ad_id,spend,impressions,inline_link_clicks,actions',
    action_attribution_windows: '["7d_click"]',
  })
  return rows.map(r => ({
    date: str(r.date_start),
    campaignId: str(r.campaign_id),
    adsetId: str(r.adset_id),
    adId: level === 'ad' ? str(r.ad_id) : undefined,
    spend: num(r.spend),
    impressions: num(r.impressions),
    clicks: num(r.inline_link_clicks),
    lpv: actionValue(r.actions, 'landing_page_view'),
    leads: actionValue(r.actions, leadAction),
  }))
}
