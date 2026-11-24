/** Общая подготовка страницы клиента: проект, период, данные, свод периода и прошлого периода. */
import { notFound } from 'next/navigation'
import { getProject, loadDataset } from './data'
import { buildModel } from './metrics'
import { parsePeriod, prevRange } from './period'

type Params = Record<string, string | string[] | undefined>

export async function loadPage(id: string, sp: Params) {
  const project = getProject(id)
  if (!project) notFound()
  const period = parsePeriod(sp)
  const ds = await loadDataset(project, period)
  const model = buildModel(ds, project, period)
  const prev = buildModel(ds, project, prevRange(period))
  return { project, period, ds, model, prev }
}
