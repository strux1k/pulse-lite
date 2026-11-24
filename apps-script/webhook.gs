/**
 * Pulse Lite: вебхук заявок для Google Таблицы.
 *
 * Что делает
 *  - Принимает заявку (POST) и меняет её статус позже: ищет строку по lead_id и обновляет её,
 *    дублей не создаёт. Обновляются только те поля, которые пришли.
 *  - Отдаёт строки дашборду (GET) по секретному ключу. Имён, телефонов и почты в ответе нет.
 *
 * Как поставить (подробно в README, раздел 4)
 *  1. Создайте Google Таблицу. Меню «Расширения», «Apps Script». Вставьте этот файл целиком.
 *  2. В Apps Script: «Настройки проекта», «Свойства скрипта», добавьте два свойства:
 *       WEBHOOK_SECRET  любой длинный секрет: его вписываете в адрес вебхука (?secret=...)
 *       READ_TOKEN      другой длинный секрет: его же задаёте в SHEET_TOKEN на Vercel
 *  3. «Начать развёртывание», «Новое развёртывание», тип «Веб-приложение».
 *       Выполнять от имени: Я.   У кого есть доступ: Все.
 *     Скопируйте адрес вида https://script.google.com/macros/s/.../exec
 *     Это адрес вебхука и одновременно sheetUrl в projects.config.ts.
 *     После любой правки кода нужно снова «Управление развёртываниями», «Изменить», «Новая версия».
 *  4. Лист «Заявки» и шапка создадутся при первой заявке. Можно создать заранее.
 *
 * Про ответ 302: Apps Script отвечает на POST редиректом. Это нормально: запись к этому моменту
 * уже сделана. Если сервис, который шлёт заявки, считает 302 ошибкой, включите в нём переход
 * по редиректам или игнорируйте код ответа.
 *
 * Поля заявки (всё необязательно, кроме того, что нужно вашей цели)
 *  lead_id, created_at, utm_campaign, utm_term, utm_content, campaign_name,
 *  status (новая / квал / продажа / отказ), amount, sold_at.
 *  Если в шапке таблицы есть колонки name, phone, email, они заполняются, но дашборду не отдаются.
 */

var SHEET_NAME = 'Заявки';

// Колонки, которые видит дашборд
var PUBLIC_COLUMNS = ['lead_id', 'created_at', 'utm_campaign', 'utm_term', 'utm_content', 'campaign_name', 'status', 'amount', 'sold_at'];
// Эти колонки скрипт держит в таблице, но наружу не отдаёт
var PRIVATE_COLUMNS = ['name', 'phone', 'email'];
var SYSTEM_COLUMNS = ['updated_at'];
var TEXT_COLUMNS = ['lead_id', 'name', 'phone', 'email'];

function doPost(e) {
  var props = PropertiesService.getScriptProperties();
  var secret = props.getProperty('WEBHOOK_SECRET');
  if (!secret || !e || !e.parameter || e.parameter.secret !== secret) {
    return json_({ ok: false, error: 'forbidden' });
  }

  var data = parseBody_(e);
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sheet = getSheet_();
    var header = ensureHeader_(sheet);
    formatTextColumns_(sheet, header);
    var result = upsert_(sheet, header, data);
    return json_({ ok: true, lead_id: result.id, action: result.action });
  } finally {
    lock.releaseLock();
  }
}

function doGet(e) {
  var token = PropertiesService.getScriptProperties().getProperty('READ_TOKEN');
  if (!token || !e || !e.parameter || e.parameter.token !== token) {
    return json_({ ok: false, error: 'forbidden' });
  }
  var sheet = getSheet_();
  var header = ensureHeader_(sheet);
  var last = sheet.getLastRow();
  var rows = [];
  if (last > 1) {
    var values = sheet.getRange(2, 1, last - 1, header.length).getValues();
    var tz = Session.getScriptTimeZone();
    for (var r = 0; r < values.length; r++) {
      var row = {};
      for (var c = 0; c < PUBLIC_COLUMNS.length; c++) {
        var idx = header.indexOf(PUBLIC_COLUMNS[c]);
        if (idx < 0) { row[PUBLIC_COLUMNS[c]] = ''; continue; }
        var v = values[r][idx];
        row[PUBLIC_COLUMNS[c]] = v instanceof Date ? Utilities.formatDate(v, tz, "yyyy-MM-dd'T'HH:mm:ss") : v;
      }
      if (row.lead_id !== '' || row.created_at !== '') rows.push(row);
    }
  }
  return json_({ ok: true, rows: rows });
}

// Тело запроса: JSON или обычные параметры формы. Параметры адреса (?secret=) в данные не попадают.
function parseBody_(e) {
  var data = {};
  var body = e.postData && e.postData.contents;
  var type = (e.postData && e.postData.type) || '';
  if (body && (type.indexOf('json') >= 0 || /^\s*[\{\[]/.test(body))) {
    try { data = JSON.parse(body); } catch (err) { data = {}; }
  }
  var p = e.parameter || {};
  for (var k in p) {
    if (k !== 'secret' && !(k in data)) data[k] = p[k];
  }
  return data;
}

function getSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  return ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
}

// Шапка: добавляет недостающие служебные колонки справа, чужие колонки не трогает
function ensureHeader_(sheet) {
  var wanted = PUBLIC_COLUMNS.concat(SYSTEM_COLUMNS);
  var width = Math.max(sheet.getLastColumn(), 1);
  var header = sheet.getRange(1, 1, 1, width).getValues()[0].map(function (h) { return String(h).trim(); });
  if (header.every(function (h) { return h === ''; })) header = [];
  wanted.forEach(function (name) {
    if (header.indexOf(name) < 0) header.push(name);
  });
  sheet.getRange(1, 1, 1, header.length).setValues([header]).setFontWeight('bold');
  sheet.setFrozenRows(1);
  return header;
}

// Идентификаторы и телефоны храним как текст, чтобы Таблица не превращала их в числа и формулы
function formatTextColumns_(sheet, header) {
  header.forEach(function (name, i) {
    if (TEXT_COLUMNS.indexOf(name) >= 0) sheet.getRange(2, i + 1, Math.max(sheet.getMaxRows() - 1, 1), 1).setNumberFormat('@');
  });
}

function upsert_(sheet, header, data) {
  var idCol = header.indexOf('lead_id');
  var id = String(data.lead_id || '').trim();
  var isNew = true;
  var rowNo = -1;

  if (id === '') {
    id = 'L-' + Utilities.formatDate(new Date(), 'UTC', 'yyyyMMddHHmmss') + '-' + Math.floor(Math.random() * 1000);
  } else if (sheet.getLastRow() > 1) {
    var ids = sheet.getRange(2, idCol + 1, sheet.getLastRow() - 1, 1).getValues();
    for (var i = 0; i < ids.length; i++) {
      if (String(ids[i][0]).trim() === id) { rowNo = i + 2; isNew = false; break; }
    }
  }

  var allowed = PUBLIC_COLUMNS.concat(PRIVATE_COLUMNS);
  var now = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd'T'HH:mm:ss");
  var values;
  if (isNew) {
    rowNo = sheet.getLastRow() + 1;
    values = header.map(function () { return ''; });
    values[idCol] = id;
    if (!data.created_at) data.created_at = now;
  } else {
    values = sheet.getRange(rowNo, 1, 1, header.length).getValues()[0];
  }

  allowed.forEach(function (name) {
    var idx = header.indexOf(name);
    if (idx < 0 || name === 'lead_id') return;
    if (data[name] === undefined || data[name] === null || data[name] === '') return;
    values[idx] = data[name];
  });
  var upd = header.indexOf('updated_at');
  if (upd >= 0) values[upd] = now;

  sheet.getRange(rowNo, 1, 1, header.length).setValues([values]);
  return { id: id, action: isNew ? 'created' : 'updated' };
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
