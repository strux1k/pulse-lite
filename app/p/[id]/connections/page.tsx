import '@/styles/connections.css'
import Checklist from '@/components/k/Checklist'
import { runChecks } from '@/lib/checks'
import { getProject } from '@/lib/data'
import { notFound } from 'next/navigation'

export const dynamic = 'force-dynamic'

export default async function Connections({ params }: { params: { id: string } }) {
  const project = getProject(params.id)
  if (!project) notFound()
  const checks = await runChecks(project)
  const checkedAt = new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
  return (
    <div className="s-connections">
      <Checklist steps={checks} checkedAt={checkedAt} />
    </div>
  )
}
