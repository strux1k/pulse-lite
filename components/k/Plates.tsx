import type { Dataset, Project } from '@/lib/types'
import Icon from './Icon'

/** Плашки над экраном: ошибка Meta, ошибка таблицы, таблица не подключена. Демо видно в шапке и в панели */
export default function Plates({ ds, project }: { ds: Dataset; project: Project }) {
  const conn = `/p/${project.id}/connections`
  return (
    <>
      {ds.metaError && <div className="plate err rise"><Icon name="alert" />Meta не ответила: {ds.metaError}. Чаще всего истёк токен, новый создаётся по разделу 3 README.<a href={conn}>Как исправить</a></div>}
      {ds.sheetError && <div className="plate err rise"><Icon name="alert" />Таблица с заявками не ответила: {ds.sheetError}. Квалы, продажи и выручка пока не считаются.<a href={conn}>Как исправить</a></div>}
      {!ds.demo && !ds.sheetError && ds.leads === null && <div className="plate info rise"><Icon name="plug" />Подключите таблицу, чтобы увидеть продажи и окупаемость<a href={conn}>Подключения</a></div>}
    </>
  )
}
