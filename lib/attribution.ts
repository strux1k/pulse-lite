/**
 * Привязка заявки к рекламе. Порядок:
 *  1. utm_content = ID объявления
 *  2. utm_term = ID группы
 *  3. utm_campaign = ID кампании
 *  4. по названию кампании (campaign_name или utm_campaign как текст)
 * Не нашли: заявка идёт в «Без UTM».
 */
import type { Adset, Ad, Campaign, Lead } from './types'

export interface Ref { campaignId: string; adsetId?: string; adId?: string }

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ')

export function makeAttributor(s: { campaigns: Campaign[]; adsets: Adset[]; ads: Ad[] }): (lead: Lead) => Ref | null {
  const ads = new Map(s.ads.map(a => [a.id, a]))
  const adsets = new Map(s.adsets.map(a => [a.id, a]))
  const campaigns = new Map(s.campaigns.map(c => [c.id, c]))
  const byName = new Map(s.campaigns.map(c => [norm(c.name), c]))

  return lead => {
    const ad = ads.get(lead.utmContent.trim())
    if (ad) return { campaignId: ad.campaignId, adsetId: ad.adsetId, adId: ad.id }
    const adset = adsets.get(lead.utmTerm.trim())
    if (adset) return { campaignId: adset.campaignId, adsetId: adset.id }
    const camp = campaigns.get(lead.utmCampaign.trim())
    if (camp) return { campaignId: camp.id }
    for (const name of [lead.campaignName, lead.utmCampaign]) {
      const c = name ? byName.get(norm(name)) : undefined
      if (c) return { campaignId: c.id }
    }
    return null
  }
}
