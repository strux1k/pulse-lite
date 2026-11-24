/** Общие типы Pulse Lite. Здесь нет логики, только описание данных. */

export interface Direction {
  id: string
  name: string
  color: string
  /** Регулярное выражение по названию кампании: так кампания попадает в направление */
  match: RegExp
  /** Потолок CPL: выше него ячейка на тепловой карте краснеет */
  cplCap?: number
}

export interface Plan {
  budget?: number
  leads?: number
  quals?: number
  sales?: number
  revenue?: number
}

export interface MonthPlan extends Plan {
  /** Необязательно: план отдельных направлений (по id направления) */
  directions?: Record<string, Plan>
}

export interface Project {
  id: string
  name: string
  adAccountIds: string[]
  currency: string
  leadAction: string
  directions: Direction[]
  plans: Record<string, MonthPlan>
  sheetUrl: string
}

export type LeadStatus = 'new' | 'qual' | 'won' | 'lost'

/** Заявка из Google Таблицы (без имён и телефонов) */
export interface Lead {
  id: string
  /** Дата заявки, ГГГГ-ММ-ДД */
  createdAt: string
  utmCampaign: string
  utmTerm: string
  utmContent: string
  campaignName: string
  status: LeadStatus
  amount: number
  /** Дата продажи, ГГГГ-ММ-ДД, или пустая строка */
  soldAt: string
}

export interface Campaign { id: string; name: string; status: string }
export interface Adset { id: string; name: string; status: string; campaignId: string }
export interface Creative { image?: string; title?: string; body?: string }
export interface Ad { id: string; name: string; status: string; adsetId: string; campaignId: string; creative?: Creative }

/** Один день одной сущности Meta: расход, показы, клики, просмотры посадочной, заявки */
export interface Fact {
  date: string
  campaignId: string
  adsetId: string
  adId?: string
  spend: number
  impressions: number
  clicks: number
  lpv: number
  leads: number
}

/** Все сырые данные проекта, уже приведённые к одному виду (из Meta или из демо) */
export interface Dataset {
  demo: boolean
  campaigns: Campaign[]
  adsets: Adset[]
  ads: Ad[]
  /** По дням на уровне группы: основа расчётов и тепловой карты */
  adsetFacts: Fact[]
  /** По дням на уровне объявления: только за выбранный период */
  adFacts: Fact[]
  /** null: таблица не подключена */
  leads: Lead[] | null
  metaError?: string
  sheetError?: string
}
