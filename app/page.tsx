import { redirect } from 'next/navigation'
import { allProjects } from '@/lib/data'

export const dynamic = 'force-dynamic'

export default function Home() {
  const first = allProjects()[0]
  if (!first) {
    return <main style={{ padding: 40 }}>В projects.config.ts нет ни одного клиента. Добавьте клиента и сделайте деплой.</main>
  }
  redirect(`/p/${first.id}`)
}
