import { notFound } from 'next/navigation'
import Shell from '@/components/Shell'
import { allProjects } from '@/lib/data'

export const dynamic = 'force-dynamic'

export default function ProjectLayout({ children, params }: { children: React.ReactNode; params: { id: string } }) {
  const projects = allProjects()
  if (!projects.some(p => p.id === params.id)) notFound()
  return <Shell projects={projects.map(p => ({ id: p.id, name: p.name }))} projectId={params.id}>{children}</Shell>
}
