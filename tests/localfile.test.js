'use strict';
const {describe, it} = require('node:test');
const assert = require('node:assert/strict');
const {canUseFilePicker, canShareFiles, backupFileName, saveBackupCopy, readBackupFile, writeHandle} = require('../localfile.js');

function jsonFile(text, name = 'dnevnik.json') {
  return {
    name,
    async text() { return text; }
  };
}

describe('local file capabilities', () => {
  it('detects File System Access pickers only when both exist', () => {
    assert.equal(canUseFilePicker({}), false);
    assert.equal(canUseFilePicker({showSaveFilePicker() {}, showOpenFilePicker() {}}), true);
  });

  it('detects file sharing through navigator.canShare', () => {
    const file = {name: 'dnevnik.json'};
    assert.equal(canShareFiles({}, file), false);
    assert.equal(canShareFiles({navigator: {canShare: data => Array.isArray(data.files), share: async () => {}}}, file), true);
  });

  it('builds a dated backup filename', () => {
    assert.equal(backupFileName('2026-12-24'), 'dnevnik-2026-12-24.json');
  });
});

describe('saving a journal copy', () => {
  it('writes through showSaveFilePicker when the browser supports it', async () => {
    const writes = [];
    const root = {
      async showSaveFilePicker() {
        return {
          name: 'picked.json',
          async createWritable() {
            return {
              async write(value) { writes.push(value); },
              async close() {}
            };
          }
        };
      },
      showOpenFilePicker() {}
    };
    const result = await saveBackupCopy({
      text: '{"ok":true}',
      filename: 'dnevnik-2026-12-24.json',
      root,
      download() { throw new Error('download should not run'); }
    });
    assert.equal(result.method, 'picker');
    assert.equal(result.name, 'picked.json');
    assert.deepEqual(writes, ['{"ok":true}']);
  });

  it('shares the file on browsers without pickers when file share is available', async () => {
    const shared = [];
    const root = {
      navigator: {
        canShare: data => Array.isArray(data?.files),
        async share(data) { shared.push(data.files[0].name); }
      },
      File: class FakeFile {
        constructor(parts, name, opts) {
          this.parts = parts;
          this.name = name;
          this.type = opts?.type;
        }
      }
    };
    const result = await saveBackupCopy({
      text: '{"ok":true}',
      filename: 'dnevnik-2026-12-24.json',
      root,
      download() { throw new Error('download should not run'); }
    });
    assert.equal(result.method, 'share');
    assert.deepEqual(shared, ['dnevnik-2026-12-24.json']);
  });

  it('downloads the file when pickers and sharing are unavailable', async () => {
    const downloads = [];
    const result = await saveBackupCopy({
      text: '{"ok":true}',
      filename: 'dnevnik-2026-12-24.json',
      root: {},
      download(name, content, type) { downloads.push({name, content, type}); }
    });
    assert.equal(result.method, 'download');
    assert.equal(downloads[0].name, 'dnevnik-2026-12-24.json');
    assert.equal(downloads[0].content, '{"ok":true}');
  });

  it('falls back to download when the user cancels the share sheet', async () => {
    const downloads = [];
    const abort = new Error('cancelled');
    abort.name = 'AbortError';
    const root = {
      navigator: {
        canShare: () => true,
        async share() { throw abort; }
      },
      File: class FakeFile {
        constructor(parts, name) { this.parts = parts; this.name = name; }
      }
    };
    const result = await saveBackupCopy({
      text: '{"ok":true}',
      filename: 'dnevnik.json',
      root,
      download(name) { downloads.push(name); }
    });
    assert.equal(result.method, 'download');
    assert.deepEqual(downloads, ['dnevnik.json']);
  });
});

describe('reading and writing a journal file', () => {
  it('reads text from a picked File', async () => {
    assert.equal(await readBackupFile(jsonFile('{"format":"dog-days-journal"}')), '{"format":"dog-days-journal"}');
  });

  it('writes text into a file handle', async () => {
    const writes = [];
    await writeHandle({
      async createWritable() {
        return {
          async write(value) { writes.push(value); },
          async close() {}
        };
      }
    }, '{"saved":true}');
    assert.deepEqual(writes, ['{"saved":true}']);
  });
});
