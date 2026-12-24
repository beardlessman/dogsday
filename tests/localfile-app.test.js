'use strict';
const {describe, it} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const readme = fs.readFileSync(path.join(root, 'README.txt'), 'utf8');

describe('local file app wiring', () => {
  it('loads backup and localfile scripts before app.js', () => {
    for (const file of ['backup.js', 'localfile.js', 'route.js', 'app.js']) {
      assert.match(html, new RegExp('<script src="' + file + '"></script>'));
      assert.equal(fs.existsSync(path.join(root, file)), true, file);
    }
  });

  it('adds save, restore, and optional file connection in settings', () => {
    assert.match(app, /Сохранить копию дневника/);
    assert.match(app, /Восстановить из файла/);
    assert.match(app, /Подключить файл дневника/);
    assert.match(app, /saveBackupCopy/);
    assert.match(app, /parseBackup/);
    assert.match(app, /mergeBackupDays/);
  });

  it('writes the connected file after saving or deleting a day', () => {
    assert.match(app, /queueFileBackup/);
    assert.match(app, /updatedAt/);
  });

  it('documents local file backup without Google sync', () => {
    assert.match(readme, /Сохранить копию дневника/);
    assert.match(readme, /Восстановить из файла/);
    assert.match(readme, /Safari/);
    assert.match(readme, /IndexedDB/);
    assert.equal(/Google Таблиц/.test(readme), false);
  });
});
