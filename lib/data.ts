/** Загрузка данных проекта: из Meta и таблицы, а в демо-режиме из встроенного генератора. */
import { projects as configured } from '../projects.config'
import { demoDataset, demoProject } from './demo'
import { fetchCreatives, fetchFacts, fetchStructure } from './meta'
import { fetchLeads } from './sheet'
import { addMonths, monthStart, prevRange, type Period } from './period'
import type { Ad, Adset, Campaign, Dataset, Fact, Project } from './types'

/** Демо включается переменной DEMO=1 или отсутствием токена Meta */
export const isDemo = () => process.env.DEMO === '1' || !process.env.META_ACCESS_TOKEN

export function allProjects(): Project[] {
  return isDemo() ? [demoProject()] : configured
}

export function getProject(id: string): Project | undefined {
  return allProjects().find(p => p.id === id)
}

const min = (...d: string[]) => d.reduce((a, b) => (a < b ? a : b))

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e))

/**
 * Данные под выбранный период. Группы по дням берём с запасом (прошлый период и 6 месяцев
 * для тепловой карты), объявления только за период.
 */
export async function loadDataset(project: Project, period: Period): Promise<Dataset> {
  const prev = prevRange(period)
  const adsetFrom = min(period.from, prev.from, addMonths(monthStart(period.to), -5))

  if (isDemo()) return demoDataset(adsetFrom, period.from, period.to)

  const ds: Dataset = { demo: false, campaigns: [], adsets: [], ads: [], adsetFacts: [], adFacts: [], leads: null }

  try {
    const perAccount = await Promise.all(
      project.adAccountIds.map(async id => {
        const [structure, adsetFacts, adFacts] = await Promise.all([
          fetchStructure(id),
          fetchFacts(id, 'adset', adsetFrom, period.to, project.leadAction),
          fetchFacts(id, 'ad', period.from, period.to, project.leadAction),
        ])
        return { structure, adsetFacts, adFacts }
      }),
    )
    for (const a of perAccount) {
      ds.campaigns.push(...a.structure.campaigns)
      ds.adsets.push(...a.structure.adsets)
      ds.ads.push(...a.structure.ads)
      ds.adsetFacts.push(...a.adsetFacts)
      ds.adFacts.push(...a.adFacts)
    }
    addMissingEntities(ds)
    await attachCreatives(ds)
  } catch (e) {
    ds.metaError = msg(e)
  }

  if (project.sheetUrl) {
    try {
      ds.leads = await fetchLeads(project.sheetUrl)
    } catch (e) {
      ds.sheetError = msg(e)
    }
  }
  return ds
}

/** В цифрах могут быть кампании и объявления, которых нет в списках (например, удалённые): добавляем заглушки */
function addMissingEntities(ds: Dataset) {
  const camps = new Set(ds.campaigns.map(c => c.id))
  const sets = new Set(ds.adsets.map(s => s.id))
  const ads = new Set(ds.ads.map(a => a.id))
  for (const f of [...ds.adsetFacts, ...ds.adFacts]) {
    if (!camps.has(f.campaignId)) { camps.add(f.campaignId); ds.campaigns.push(stub<Campaign>(f.campaignId, 'Кампания')) }
    if (!sets.has(f.adsetId)) { sets.add(f.adsetId); ds.adsets.push({ ...stub<Adset>(f.adsetId, 'Группа'), campaignId: f.campaignId }) }
    if (f.adId && !ads.has(f.adId)) { ads.add(f.adId); ds.ads.push({ ...stub<Ad>(f.adId, 'Объявление'), adsetId: f.adsetId, campaignId: f.campaignId }) }
  }
}

function stub<T extends { id: string; name: string; status: string }>(id: string, kind: string): T {
  return { id, name: `${kind} ${id} (удалена)`, status: 'DELETED' } as T
}

async function attachCreatives(ds: Dataset) {
  const used = new Set(ds.adFacts.map((f: Fact) => f.adId))
  const wanted = ds.ads.filter(a => used.has(a.id)) as (Ad & { creativeId?: string })[]
  const ids = Array.from(new Set(wanted.map(a => a.creativeId).filter((x): x is string => !!x)))
  const creatives = await fetchCreatives(ids)
  for (const a of wanted) if (a.creativeId) a.creative = creatives[a.creativeId]
}
