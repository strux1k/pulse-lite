/** Проверки экрана «Подключения»: что работает, что нет и что с этим делать. */
import { authEnabled } from './auth'
import { makeAttributor } from './attribution'
import { loadDataset, isDemo } from './data'
import { checkAccount, checkToken } from './meta'
import { addDays, parsePeriod, today } from './period'
import type { Project } from './types'
import { NB, nf, plural } from './format'

export interface Check {
  title: string
  status: 'ok' | 'warn' | 'bad'
  detail: string
  /** Что сделать, если не зелёное */
  fix?: string
  /** Номер раздела README с подробностями */
  section?: number
  /** Строка, которую удобно скопировать одной кнопкой */
  copy?: string
}

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e))

export async function runChecks(project: Project): Promise<Check[]> {
  const out: Check[] = []
  const demo = isDemo()

  // Вход
  if (!authEnabled()) {
    out.push({ title: 'Пароль на вход', status: 'warn', detail: 'Пароль не задан: дашборд открыт любому, у кого есть ссылка.', fix: 'В Vercel (Settings, Environment Variables) задайте AUTH_USERNAME, AUTH_PASSWORD и AUTH_SECRET, затем сделайте Redeploy.' })
  } else if (!process.env.AUTH_SECRET) {
    out.push({ title: 'Пароль на вход', status: 'warn', detail: 'Пароль задан, но AUTH_SECRET пуст: cookie подписывается самим паролем.', fix: 'Добавьте AUTH_SECRET: длинную случайную строку, например из команды openssl rand -hex 32.' })
  } else {
    out.push({ title: 'Пароль на вход', status: 'ok', detail: 'Вход по логину и паролю включён.' })
  }

  // Meta
  if (demo) {
    out.push({ title: 'Токен Meta', status: 'warn', detail: 'Демо-режим: показаны выдуманные данные, Meta не вызывается.', fix: 'Чтобы подключить реальный кабинет, задайте META_ACCESS_TOKEN, уберите DEMO и сделайте Redeploy.' })
  } else {
    try {
      const me = await checkToken()
      out.push({ title: 'Токен Meta', status: 'ok', detail: `Токен жив. Пользователь: ${me.name}.` })
    } catch (e) {
      out.push({ title: 'Токен Meta', status: 'bad', detail: msg(e), fix: 'Создайте новый токен у системного пользователя в бизнес-менеджере клиента (право ads_read) и обновите META_ACCESS_TOKEN.' })
    }
    for (const id of project.adAccountIds) {
      if (!/^act_\d+$/.test(id)) {
        out.push({ title: `Кабинет ${id}`, status: 'bad', detail: 'Это не похоже на ID кабинета.', fix: 'В projects.config.ts впишите настоящий ID в формате act_1234567890.' })
        continue
      }
      try {
        const a = await checkAccount(id)
        const okStatus = a.status === 1
        out.push({
          title: `Кабинет ${id}`,
          status: okStatus ? (a.currency && a.currency !== project.currency ? 'warn' : 'ok') : 'warn',
          detail: `${a.name}. ${okStatus ? 'Активен' : `Статус кабинета ${a.status}, не «активен»`}. Валюта кабинета: ${a.currency}.`,
          fix: a.currency && a.currency !== project.currency ? `В projects.config.ts валюта ${project.currency}, а в кабинете ${a.currency}. Поправьте currency.` : okStatus ? undefined : 'Проверьте оплату и ограничения кабинета в Ads Manager.',
        })
      } catch (e) {
        out.push({ title: `Кабинет ${id}`, status: 'bad', detail: msg(e), fix: 'В бизнес-менеджере назначьте системному пользователю доступ к этому рекламному кабинету.' })
      }
    }
  }

  // Данные за 30 дней: заявки Meta, таблица, UTM
  const period = parsePeriod({ p: '30d' })
  const ds = await loadDataset(project, period)
  if (ds.metaError && !demo) {
    out.push({ title: 'Данные рекламы', status: 'bad', detail: ds.metaError, fix: 'Смотрите проверки токена и кабинета выше.' })
  } else {
    const leads = ds.adsetFacts.filter(f => f.date >= period.from).reduce((s, f) => s + f.leads, 0)
    out.push(leads > 0
      ? { title: `Заявки в Meta (тип «${project.leadAction}»)`, status: 'ok', detail: `За 30 дней Meta отдала ${plural(leads, 'заявку', 'заявки', 'заявок')}.` }
      : { title: `Заявки в Meta (тип «${project.leadAction}»)`, status: 'warn', detail: 'За 30 дней заявок нет.', fix: 'Если реклама крутилась, проверьте leadAction в projects.config.ts: тип действия мог быть другим (подсказки в комментариях к полю).' })
  }

  if (!demo && !project.sheetUrl) {
    out.push({ title: 'Таблица с заявками', status: 'warn', detail: 'Адрес скрипта (sheetUrl) не указан: квалы, продажи и выручка не считаются.', fix: 'Разверните apps-script/webhook.gs как веб-приложение и впишите адрес в sheetUrl.' })
  } else if (!demo && !process.env.SHEET_TOKEN) {
    out.push({ title: 'Таблица с заявками', status: 'bad', detail: 'SHEET_TOKEN не задан.', fix: 'Задайте SHEET_TOKEN в Vercel: тот же текст, что в READ_TOKEN скрипта.' })
  } else if (ds.sheetError) {
    out.push({ title: 'Таблица с заявками', status: 'bad', detail: `Скрипт не отвечает: ${ds.sheetError}.`, fix: 'Проверьте sheetUrl, публикацию скрипта (доступ «Все») и совпадение SHEET_TOKEN с READ_TOKEN.' })
  } else if (ds.leads) {
    const leads = ds.leads
    out.push({ title: 'Таблица с заявками', status: leads.length ? 'ok' : 'warn', detail: leads.length ? `Скрипт отвечает. В таблице ${plural(leads.length, 'строка', 'строки', 'строк')}.` : 'Скрипт отвечает, но таблица пуста.', fix: leads.length ? undefined : 'Отправьте тестовую заявку на вебхук (пример curl в README) и обновите страницу.' })

    const last = leads.reduce((m, l) => (l.createdAt > m ? l.createdAt : m), '')
    if (last) {
      const stale = last < addDays(today(), -3)
      out.push({ title: 'Последняя заявка', status: stale ? 'warn' : 'ok', detail: `Дата последней заявки: ${last.slice(8)}.${last.slice(5, 7)}.${last.slice(0, 4)}.`, fix: stale ? 'Заявок нет больше трёх дней. Если реклама идёт, проверьте, что CRM или форма отправляют их на вебхук.' : undefined })
    }

    const recent = leads.filter(l => l.createdAt >= period.from)
    if (recent.length) {
      const attribute = makeAttributor(ds)
      const lost = recent.filter(l => !attribute(l)).length
      const share = (lost / recent.length) * 100
      out.push({
        title: 'Заявки без UTM',
        status: share >= 30 ? 'bad' : share >= 10 ? 'warn' : 'ok',
        detail: `${nf(lost)} из ${plural(recent.length, 'заявки', 'заявок', 'заявок')} за 30 дней не привязались к рекламе (${share.toFixed(0)}${NB}%).`,
        fix: share >= 10 ? 'Проверьте, что в ссылках объявлений стоят utm_campaign={{campaign.id}}, utm_term={{adset.id}}, utm_content={{ad.id}}, а форма или CRM передают их в таблицу.' : undefined,
      })
    }
  }
  // Номер раздела README и строка для копирования
  const SECTION: Array<[(t: string) => boolean, number]> = [
    [t => t === 'Пароль на вход', 2],
    [t => t === 'Токен Meta' || t.startsWith('Кабинет '), 3],
    [t => t === 'Таблица с заявками', 4],
    [t => t.startsWith('Заявки в Meta') || t === 'Последняя заявка', 5],
    [t => t === 'Заявки без UTM', 6],
  ]
  for (const c of out) {
    if (!c.fix) continue
    const hit = SECTION.find(([m]) => m(c.title))
    if (hit) c.section = hit[1]
    if (c.title === 'Заявки без UTM') c.copy = 'utm_campaign={{campaign.id}}&utm_term={{adset.id}}&utm_content={{ad.id}}'
  }
  return out
}
