'use strict';
const {describe, it} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const readme = fs.readFileSync(path.join(root, 'README.txt'), 'utf8');

const googleOnly = [
  'createDayStore',
  'createIdbBackend',
  'googleStatus',
  'syncWithGoogle',
  'connectGoogle',
  'disconnectGoogle',
  'queueSync',
  'syncLabel',
  'SCHEMA_VERSION',
  'daysToCsv',
  'dayStore'
];

describe('main local storage', () => {
  it('opens days-journal itself instead of calling missing Google helpers', () => {
    assert.match(app, /indexedDB\.open\(\s*['"]days-journal['"]/);
    for (const name of googleOnly) {
      assert.equal(app.includes(name), false, name + ' must not be on main');
    }
  });

  it('loads only the local scripts that exist on main', () => {
    assert.match(html, /<script src="route\.js"><\/script>/);
    assert.match(html, /<script src="app\.js"><\/script>/);
    for (const file of ['config.js', 'sheet.js', 'storage.js', 'google.js']) {
      assert.equal(html.includes(file), false, file + ' must not be loaded on main');
      assert.equal(fs.existsSync(path.join(root, file)), false, file + ' must not be on main');
    }
  });

  it('documents local IndexedDB storage without Google sync', () => {
    assert.match(readme, /IndexedDB/);
    assert.equal(/Google Таблиц/.test(readme), false);
    assert.equal(/config\.js/.test(readme), false);
  });
});
