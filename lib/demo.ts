/**
 * Демо-клиент: выдуманные данные, чтобы увидеть дашборд до подключения своего кабинета.
 * Генератор детерминированный: те же даты дают те же цифры (хеш вместо Math.random).
 * Демо подставляется на уровне нормализованных данных (Dataset), Meta не вызывается.
 */
import { addDays, addMonths, daysBetween, today } from './period'
import type { Ad, Adset, Campaign, Dataset, Fact, Lead, Project } from './types'

const DAYS = 125

/** Псевдослучайное число 0..1 из строки (FNV-1a) */
function rnd(key: string): number {
  let h = 2166136261
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  h ^= h >>> 13
  h = Math.imul(h, 2246822519)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

/** Округление случайно вверх или вниз: в среднем сохраняет дробную часть */
const stoch = (v: number, key: string) => Math.floor(v) + (rnd(key) < v - Math.floor(v) ? 1 : 0)

const ADSET_NAMES: Record<string, string[]> = {
  abon: ['Женщины 25-40 · интересы фитнес', 'Широкая аудитория · Москва и область'],
  abon2: ['Посетители сайта · 30 дней', 'Подписчики Instagram'],
  trial: ['Новички · йога и пилатес', 'Новички · танцы'],
  trial2: ['Look-alike 1% · заявки', 'Look-alike 3% · заявки'],
  corp: ['HR и офис-менеджеры', 'Владельцы малого бизнеса'],
  corp2: ['Ретаргет · сайт', 'Ретаргет · видео'],
}

const AD_NAMES = ['Видео: отзыв ученицы', 'Карусель: залы и тренеры', 'Фото: акция месяца', 'Видео: тур по студии']
const AD_COLORS = ['#2F6BFF', '#0C9A56', '#E8850C', '#8B5CF6', '#E1393C', '#0891B2']

interface CampSpec {
  name: string
  dir: string
  status: string
  sets: string
  /** Расход в день на всю кампанию */
  spend: number
  /** Целевая цена заявки */
  cpl: number
  /** Сколько дней назад кампанию остановили (0: работает) */
  stoppedAgo: number
}

const SPECS: CampSpec[] = [
  { name: 'Абонементы · Холодная аудитория', dir: 'abon', status: 'ACTIVE', sets: 'abon', spend: 24, cpl: 7.6, stoppedAgo: 0 },
  { name: 'Абонементы · Ретаргет', dir: 'abon', status: 'ACTIVE', sets: 'abon2', spend: 9, cpl: 5.3, stoppedAgo: 0 },
  { name: 'Пробное занятие · Новички', dir: 'trial', status: 'ACTIVE', sets: 'trial', spend: 26, cpl: 4.2, stoppedAgo: 0 },
  { name: 'Пробное занятие · Look-alike', dir: 'trial', status: 'ACTIVE', sets: 'trial2', spend: 16, cpl: 5.7, stoppedAgo: 0 },
  { name: 'Корпоративы · B2B', dir: 'corp', status: 'ACTIVE', sets: 'corp', spend: 20, cpl: 17, stoppedAgo: 0 },
  { name: 'Корпоративы · Ретаргет', dir: 'corp', status: 'PAUSED', sets: 'corp2', spend: 8, cpl: 12, stoppedAgo: 34 },
]

const PRICE: Record<string, number> = { abon: 260, trial: 120, corp: 1200 }

/** Метки: abon, trial, corp, на экранах показываются через регэкспы ниже */
export const DEMO_PROJECT: Project = {
  id: 'demo',
  name: 'Студия «Ритм» · демо',
  adAccountIds: ['act_100000000000001'],
  currency: 'USD',
  leadAction: 'lead',
  directions: [
    { id: 'abon', name: 'Абонементы', color: '#2F6BFF', match: /абонемент/i, cplCap: 9 },
    { id: 'trial', name: 'Пробное занятие', color: '#0C9A56', match: /пробн/i, cplCap: 6 },
    { id: 'corp', name: 'Корпоративы', color: '#E8850C', match: /корпоратив/i, cplCap: 20 },
  ],
  plans: {},
  sheetUrl: '',
}

function monthPlan() {
  return {
    budget: 2900, leads: 470, quals: 190, sales: 66, revenue: 15100,
    directions: {
      abon: { budget: 1000, leads: 150, quals: 70, sales: 22, revenue: 5500 },
      trial: { budget: 1250, leads: 280, quals: 100, sales: 40, revenue: 4800 },
      corp: { budget: 650, leads: 40, quals: 20, sales: 4, revenue: 4800 },
    },
  }
}

export function demoProject(): Project {
  const now = today()
  return { ...DEMO_PROJECT, plans: { [now.slice(0, 7)]: monthPlan(), [addMonths(now, -1).slice(0, 7)]: monthPlan() } }
}

interface Generated { campaigns: Campaign[]; adsets: Adset[]; ads: Ad[]; facts: Fact[]; leads: Lead[] }
let cache: { day: string; data: Generated } | null = null

function placeholder(label: string, color: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${color}"/><stop offset="1" stop-color="#14151A"/></linearGradient></defs><rect width="400" height="400" fill="url(#g)"/><text x="200" y="210" font-family="sans-serif" font-size="30" font-weight="700" fill="#fff" text-anchor="middle">${label}</text></svg>`
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg)
}

function generate(): Generated {
  const now = today()
  if (cache?.day === now) return cache.data
  const g: Generated = { campaigns: [], adsets: [], ads: [], facts: [], leads: [] }
  const start = addDays(now, -(DAYS - 1))
  let leadNo = 1000

  SPECS.forEach((spec, ci) => {
    const campaign: Campaign = { id: `1202100000${ci + 1}00`, name: spec.name, status: spec.status }
    g.campaigns.push(campaign)
    ADSET_NAMES[spec.sets].forEach((setName, si) => {
      const adset: Adset = { id: `1202110000${ci + 1}${si + 1}0`, name: setName, status: spec.status, campaignId: campaign.id }
      g.adsets.push(adset)
      for (let ai = 0; ai < 2; ai++) {
        const adName = AD_NAMES[(ci + si * 2 + ai) % AD_NAMES.length]
        const color = AD_COLORS[(ci + si + ai) % AD_COLORS.length]
        const adId = `1202120000${ci + 1}${si + 1}${ai + 1}`
        const paused = spec.status === 'PAUSED' || (ci === 0 && si === 1 && ai === 1)
        g.ads.push({
          id: adId, name: adName, status: paused ? 'PAUSED' : 'ACTIVE', adsetId: adset.id, campaignId: campaign.id,
          creative: {
            image: placeholder(adName.split(':')[0], color),
            title: adName.split(': ')[1] ?? adName,
            body: 'Первое занятие по специальной цене. Запишитесь на сайте, подберём время и тренера.',
          },
        })
        const share = 0.5 * (0.7 + 0.6 * rnd(adId + 'share'))
        const quality = 0.7 + 0.7 * rnd(adId + 'quality')
        const qualRate = 0.22 + 0.33 * rnd(adId + 'qual')
        const saleRate = 0.25 + 0.2 * rnd(campaign.id + 'sale')

        for (let n = 0; n < DAYS; n++) {
          const date = addDays(start, n)
          const age = daysBetween(date, now)
          if (spec.stoppedAgo && age < spec.stoppedAgo) continue
          const weekday = new Date(date + 'T00:00:00Z').getUTCDay()
          const trend = 0.85 + 0.25 * (n / DAYS)
          const spend = Math.round(
            (spec.spend / 4) * share * 2 * (weekday === 0 || weekday === 6 ? 0.82 : 1) * trend * (0.8 + 0.4 * rnd(adId + date)) * 100,
          ) / 100
          if (spend <= 0) continue
          const clicks = Math.round(spend / (0.4 + 0.3 * rnd(adId + 'cpc')))
          const lpv = Math.round(clicks * (0.74 + 0.12 * rnd(adId + date + 'l')))
          const impressions = Math.round(clicks / (0.012 + 0.008 * rnd(adId + 'ctr')))
          const expected = spend / (spec.cpl * quality) * (0.7 + 0.6 * rnd(adId + date + 'n'))
          const leads = Math.min(lpv, stoch(expected, adId + date + 'r'))
          g.facts.push({ date, campaignId: campaign.id, adsetId: adset.id, adId, spend, impressions, clicks, lpv, leads })

          // Строки таблицы: часть заявок до таблицы не доходит
          const rows = stoch(leads * 0.93, adId + date + 'rows')
          for (let k = 0; k < rows; k++) {
            const id = `L-${++leadNo}`
            const u = rnd(id + 'utm')
            const lead: Lead = {
              id, createdAt: date,
              utmCampaign: campaign.id, utmTerm: adset.id, utmContent: adId,
              campaignName: '', status: 'new', amount: 0, soldAt: '',
            }
            if (u >= 0.82 && u < 0.88) lead.utmContent = ''
            else if (u >= 0.88 && u < 0.93) { lead.utmContent = ''; lead.utmTerm = '' }
            else if (u >= 0.93 && u < 0.96) { lead.utmContent = ''; lead.utmTerm = ''; lead.utmCampaign = ''; lead.campaignName = campaign.name }
            else if (u >= 0.96) { lead.utmContent = ''; lead.utmTerm = ''; lead.utmCampaign = '' }

            const young = age < 3
            if (rnd(id + 'q') < qualRate * (young ? 0.5 : 1)) {
              lead.status = 'qual'
              const after = 1 + Math.floor(rnd(id + 'd') * 12)
              const soldAt = addDays(date, after)
              if (rnd(id + 's') < saleRate && soldAt <= now) {
                lead.status = 'won'
                lead.amount = Math.round(PRICE[spec.dir] * (0.8 + 0.5 * rnd(id + 'a')))
                lead.soldAt = soldAt
              }
            } else if (age > 10 ? rnd(id + 'x') < 0.7 : rnd(id + 'x') < 0.2) {
              lead.status = 'lost'
            }
            g.leads.push(lead)
          }
        }
      }
    })
  })
  cache = { day: now, data: g }
  return g
}

export function demoDataset(adsetFrom: string, adFrom: string, to: string): Dataset {
  const g = generate()
  const asetAgg = new Map<string, Fact>()
  for (const f of g.facts) {
    if (f.date < adsetFrom || f.date > to) continue
    const key = `${f.date}|${f.adsetId}`
    const cur = asetAgg.get(key)
    if (!cur) asetAgg.set(key, { ...f, adId: undefined })
    else {
      cur.spend += f.spend; cur.impressions += f.impressions; cur.clicks += f.clicks; cur.lpv += f.lpv; cur.leads += f.leads
    }
  }
  return {
    demo: true,
    campaigns: g.campaigns,
    adsets: g.adsets,
    ads: g.ads,
    adsetFacts: [...asetAgg.values()],
    adFacts: g.facts.filter(f => f.date >= adFrom && f.date <= to),
    leads: g.leads,
  }
}
