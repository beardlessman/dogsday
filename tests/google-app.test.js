'use strict';
const {describe, it} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const google = fs.readFileSync(path.join(root, 'google.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const readme = fs.readFileSync(path.join(root, 'README.txt'), 'utf8');

describe('google branch app wiring', () => {
  it('opens storage through the Google day store helpers', () => {
    assert.match(app, /createDayStore\(createIdbBackend\(\)\)/);
    assert.match(app, /dayStore\.saveDay/);
    assert.match(app, /queueSync/);
    assert.equal(app.includes("indexedDB.open('days-journal')"), false);
  });

  it('loads Google sync scripts before app.js', () => {
    for (const file of ['config.js', 'sheet.js', 'import.js', 'storage.js', 'google.js', 'route.js', 'app.js']) {
      assert.match(html, new RegExp('<script src="' + file + '"></script>'));
      assert.equal(fs.existsSync(path.join(root, file)), true, file);
    }
  });

  it('keeps CSV export, Google settings, and newest-first Markdown', () => {
    assert.match(app, /daysToCsv\(entries,config\(\)\)/);
    assert.match(app, /daysToJson\(entries,config\(\)\)/);
    assert.match(app, /Подключить Google Таблицу/);
    assert.match(app, /b\.date\.localeCompare\(a\.date\)/);
    assert.match(app, /Формат экспорта/);
    assert.match(app, /Экспорт дневника/);
    assert.equal(app.includes('Экспорт CSV'), false);
    assert.match(app, /'Markdown'/);
    assert.equal(app.includes("'Текст'"), false);
    assert.match(app, /Дневник экспортирован\./);
    assert.match(readme, /Google Таблиц/);
    assert.match(readme, /Экспорт дневника/);
    assert.match(readme, /Markdown/);
    assert.match(readme, /CSV/);
    assert.match(readme, /JSON/);
    assert.equal(readme.includes('Текст, CSV или JSON'), false);
    assert.equal(readme.includes('кнопки «Экспорт CSV»'), false);
    assert.equal(readme.includes('CSV и JSON повторяют лист days и тоже идут от новых к старым: date, note, флаги q_ и updated_at.'), true);
    assert.equal(readme.includes('Лист days после синхронизации идёт от самой новой даты к самой старой.'), true);
    assert.equal(readme.includes('На уже упорядоченном листе новый день вставляется на место по дате, без перезаписи всех строк.'), true);
  });

  it('offers diary import from settings and documents accepted formats', () => {
    assert.match(app, /Импорт дневника/);
    assert.match(app, /parseDiaryImport/);
    assert.match(app, /mergeImportedDays/);
    assert.match(html, /<script src="import.js"><\/script>/);
    assert.match(readme, /Импорт дневника/);
    assert.match(readme, /\.daylio/);
    const exportSpec = fs.readFileSync(path.join(root, 'docs/superpowers/specs/2026-12-27-diary-export-formats-design.md'), 'utf8');
    assert.equal(exportSpec.includes('Импорта файлов обратно в приложение нет'), false);
  });

  it('uses the baked-in Google Client ID from config.js', () => {
    const config = fs.readFileSync(path.join(root, 'config.js'), 'utf8');
    assert.match(config, /googleClientId/);
    assert.equal(app.includes('Google Client ID'), false);
    assert.equal(app.includes('saveClientId'), false);
    assert.equal(app.includes('savedClientId'), false);
    assert.equal(app.includes('Укажите Google Client ID в настройках'), false);
    assert.match(readme, /config\.js/);
    assert.match(readme, /Подключить Google Таблицу/);
    assert.equal(readme.includes('В настройках вставьте публичный Client ID'), false);
  });

  it('does not shadow native window.open', () => {
    assert.equal(/\basync function open\s*\(/.test(app), false);
    assert.equal(/\bfunction open\s*\(/.test(app), false);
    assert.match(app, /async function openJournal\s*\(/);
    assert.match(app, /await openJournal\(\)/);
    assert.match(app, /window\.open\(status\.spreadsheetUrl/);
  });

  it('preloads Google Identity Services before the connect click', () => {
    assert.match(html, /accounts\.google\.com\/gsi\/client/);
    assert.match(google, /error_callback/);
    assert.match(google, /popup_failed_to_open/);
    assert.match(google, /Не удалось открыть окно входа Google/);
    assert.match(google, /initCodeClient/);
    assert.match(google, /\/api\/google\/code/);
    assert.match(google, /\/api\/google\/token/);
    assert.equal(google.includes('initTokenClient'), false);
  });

  it('keeps the Google client secret on the server', () => {
    const config = fs.readFileSync(path.join(root, 'config.js'), 'utf8');
    assert.equal(config.includes('GOOGLE_CLIENT_SECRET'), false);
    assert.equal(google.includes('GOOGLE_CLIENT_SECRET'), false);
    assert.equal(fs.existsSync(path.join(root, 'api/google/code.js')), true);
    assert.equal(fs.existsSync(path.join(root, 'api/google/token.js')), true);
    assert.equal(fs.existsSync(path.join(root, 'api/google/disconnect.js')), true);
    assert.match(readme, /GOOGLE_CLIENT_SECRET/);
    assert.match(readme, /Authorized redirect URIs/);
    assert.match(readme, /vercel dev/);
  });

  it('syncs question edits from settings and from the Google sheet', () => {
    assert.match(app, /dog-days:questions-dirty/);
    assert.match(app, /questionsDirty/);
    assert.match(app, /result\.questions/);
    assert.match(google, /parseQuestionsSheet/);
    assert.match(readme, /листе questions/);
  });
});
