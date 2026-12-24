'use strict';
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else Object.assign(root, api);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  const HANDLE_KEY = 'backup-handle';
  const PICKER_TYPES = [{
    description: 'Дневник',
    accept: {'application/json': ['.json']}
  }];

  function canUseFilePicker(env) {
    const scope = env || root;
    return typeof scope?.showSaveFilePicker === 'function' && typeof scope?.showOpenFilePicker === 'function';
  }

  function canShareFiles(env, file) {
    const nav = (env || root)?.navigator;
    if (!file || typeof nav?.canShare !== 'function' || typeof nav?.share !== 'function') return false;
    try {
      return !!nav.canShare({files: [file]});
    } catch {
      return false;
    }
  }

  function backupFileName(date) {
    return 'dnevnik-' + String(date || '') + '.json';
  }

  function makeFile(env, text, filename) {
    const FileCtor = (env || root).File;
    if (typeof FileCtor !== 'function') return null;
    return new FileCtor([text], filename, {type: 'application/json'});
  }

  function isAbort(err) {
    return err && (err.name === 'AbortError' || err.name === 'NotAllowedError');
  }

  async function writeHandle(handle, text) {
    const writable = await handle.createWritable();
    await writable.write(text);
    await writable.close();
  }

  async function ensureWritePermission(handle, interactive) {
    if (!handle) return false;
    const opts = {mode: 'readwrite'};
    if (typeof handle.queryPermission === 'function') {
      const current = await handle.queryPermission(opts);
      if (current === 'granted') return true;
      if (!interactive || typeof handle.requestPermission !== 'function') return false;
      return (await handle.requestPermission(opts)) === 'granted';
    }
    return true;
  }

  async function saveBackupCopy({text, filename, root: env, download} = {}) {
    const scope = env || root;
    if (canUseFilePicker(scope)) {
      try {
        const handle = await scope.showSaveFilePicker({
          suggestedName: filename,
          types: PICKER_TYPES
        });
        await writeHandle(handle, text);
        return {method: 'picker', name: handle.name || filename, handle};
      } catch (err) {
        if (isAbort(err)) return {method: 'cancelled'};
        throw err;
      }
    }
    const file = makeFile(scope, text, filename);
    if (file && canShareFiles(scope, file)) {
      try {
        await scope.navigator.share({files: [file], title: filename});
        return {method: 'share', name: filename};
      } catch (err) {
        if (!isAbort(err)) throw err;
      }
    }
    if (typeof download !== 'function') throw new Error('Не удалось сохранить файл дневника.');
    download(filename, text, 'application/json;charset=utf-8');
    return {method: 'download', name: filename};
  }

  async function readBackupFile(file) {
    if (!file || typeof file.text !== 'function') throw new Error('Не удалось прочитать файл дневника.');
    return file.text();
  }

  async function pickOpenBackup(env) {
    const scope = env || root;
    if (!canUseFilePicker(scope)) return null;
    const [handle] = await scope.showOpenFilePicker({
      multiple: false,
      types: PICKER_TYPES
    });
    const file = await handle.getFile();
    return {handle, text: await readBackupFile(file), name: handle.name || file.name};
  }

  async function pickSaveBackup(env, filename) {
    const scope = env || root;
    if (!canUseFilePicker(scope)) return null;
    return scope.showSaveFilePicker({
      suggestedName: filename,
      types: PICKER_TYPES
    });
  }

  function metaTx(db, mode, act) {
    return new Promise((ok, fail) => {
      const tx = db.transaction('meta', mode);
      const req = act(tx.objectStore('meta'));
      tx.oncomplete = () => ok(req && 'result' in req ? req.result : undefined);
      tx.onerror = tx.onabort = () => fail(tx.error || req?.error);
    });
  }

  async function storeFileHandle(db, handle) {
    await metaTx(db, 'readwrite', store => store.put({key: HANDLE_KEY, value: handle || null}));
  }

  async function loadFileHandle(db) {
    if (!db?.objectStoreNames?.contains('meta')) return null;
    const row = await metaTx(db, 'readonly', store => store.get(HANDLE_KEY));
    return row?.value || null;
  }

  async function clearFileHandle(db) {
    if (!db?.objectStoreNames?.contains('meta')) return;
    await metaTx(db, 'readwrite', store => store.delete(HANDLE_KEY));
  }

  return {
    HANDLE_KEY,
    canUseFilePicker,
    canShareFiles,
    backupFileName,
    saveBackupCopy,
    readBackupFile,
    writeHandle,
    ensureWritePermission,
    pickOpenBackup,
    pickSaveBackup,
    storeFileHandle,
    loadFileHandle,
    clearFileHandle
  };
});
