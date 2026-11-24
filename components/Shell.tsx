import { Suspense } from 'react'
import { authEnabled } from '@/lib/auth'
import { isDemo } from '@/lib/data'
import Header from './k/Header'
import Rail from './k/Rail'
import TipLayer from './k/TipLayer'

/** Оболочка экранов клиента: панель слева, шапка сверху, подсказки */
export default function Shell({ projects, projectId, children }: { projects: { id: string; name: string }[]; projectId: string; children: React.ReactNode }) {
  const demo = isDemo()
  return (
    <>
      <Suspense fallback={null}><Rail projectId={projectId} demo={demo} auth={authEnabled()} /></Suspense>
      <div className="wrap">
        <Suspense fallback={null}><Header projects={projects} projectId={projectId} demo={demo} /></Suspense>
        {children}
      </div>
      <Suspense fallback={null}><TipLayer /></Suspense>
    </>
  )
}
